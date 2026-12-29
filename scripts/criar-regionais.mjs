/**
 * Cadastra os coordenadores regionais de uma vez, com senha provisória de 8 números.
 *   node --no-warnings scripts/criar-regionais.mjs <lista.txt>
 * A lista tem uma linha por pessoa: <número da região>. <nome completo>
 * O usuário fica primeironome.segundonome-rd<região>. Pede o login da coordenação geral, que não fica guardado.
 * Região que já tem coordenador é pulada, então pode rodar de novo. As senhas só aparecem uma vez.
 * Requer Node.js 22.18+. Para testar nos emuladores: EMULADORES=1 node --no-warnings scripts/criar-regionais.mjs <lista.txt>
 */
import { randomInt } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { Writable } from 'node:stream';
import { initializeApp } from 'firebase/app';
import { connectAuthEmulator, createUserWithEmailAndPassword, deleteUser, getAuth, inMemoryPersistence, setPersistence, signInWithEmailAndPassword } from 'firebase/auth';
import { connectFirestoreEmulator, doc, getDoc, getFirestore, runTransaction } from 'firebase/firestore';
import { environment } from '../src/environments/environment.ts';

const sair = (m) => { console.error(m); process.exit(1); };
const arquivo = process.argv[2];
if (!arquivo) sair('Uso: node --no-warnings scripts/criar-regionais.mjs <lista.txt>');

const LIGACAO = ['da', 'de', 'do', 'das', 'dos', 'e'];
const pessoas = readFileSync(arquivo, 'utf8').split('\n').filter((l) => l.trim()).map((l) => {
  const m = /^\s*([1-9])\s*[.)-]\s*(.+?)\s*$/.exec(l);
  if (!m) sair(`Linha fora do formato: ${l}`);
  const partes = m[2].toLowerCase().split(/\s+/);
  const nomes = partes.filter((p) => !LIGACAO.includes(p)).map((p) => p.normalize('NFD').replace(/[^a-z0-9]/g, ''));
  if (nomes.length < 2) sair(`Falta o segundo nome: ${l}`);
  return { regiao: m[1], nome: partes.map((p) => (LIGACAO.includes(p) ? p : p[0].toUpperCase() + p.slice(1))).join(' '), username: `${nomes[0]}.${nomes[1]}-rd${m[1]}` };
});
if (new Set(pessoas.map((p) => p.regiao)).size !== pessoas.length) sair('Há uma região repetida na lista.');

const teste = environment.usarEmuladores || !!process.env.EMULADORES;
const abrir = (nome) => {
  const app = initializeApp(environment.firebase, nome), auth = getAuth(app);
  if (teste) connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  return { app, auth };
};
// Criar uma conta troca quem está logado: por isso as contas novas usam uma conexão separada.
const geral = abrir('geral'), novas = abrir('novas');
const db = getFirestore(geral.app);
if (teste) connectFirestoreEmulator(db, '127.0.0.1', 8080);
await setPersistence(geral.auth, inMemoryPersistence);

let mudo = false;
const tela = new Writable({ write(t, _, ok) { if (!mudo) process.stdout.write(t); ok(); } });
const rl = createInterface({ input: process.stdin, output: tela, terminal: process.stdin.isTTY });
const linhas = rl[Symbol.asyncIterator]();
const perguntar = async (texto, escondido = false) => {
  process.stdout.write(texto);
  mudo = escondido;
  const { value } = await linhas.next();
  mudo = false;
  if (escondido) process.stdout.write('\n');
  return value ?? '';
};

const senhaNova = () => {
  for (;;) {
    const s = Array.from({ length: 8 }, () => randomInt(10)).join('');
    if (new Set(s).size >= 4) return s;
  }
};

console.log(`\n${teste ? 'EMULADORES' : `Projeto ${environment.firebase.projectId}`}. Serão cadastrados:\n`);
pessoas.forEach((p) => console.log(`  Região ${p.regiao}  ${p.username.padEnd(24)} ${p.nome}`));
console.log('\nEntre com o login da coordenação geral (Ctrl+C cancela).');

const usuario = (await perguntar('Usuário: ')).trim().toLowerCase();
const senha = await perguntar('Senha (não aparece): ', true);
try {
  // Mesma regra de AuthService.segredo()
  const { user } = await signInWithEmailAndPassword(geral.auth, `${usuario}@${environment.emailDomain}`, /^\d{4}$/.test(senha.trim()) ? `dbv-${senha.trim()}` : senha);
  const eu = await getDoc(doc(db, 'users', user.uid));
  if (eu.data()?.papel !== 'geral') sair('Este login não é da coordenação geral.');
} catch (e) {
  sair(`Não entrou: ${e.code ?? e.message}`);
}

console.log('\nAnote as senhas: elas não aparecem de novo.\n');
let falhas = 0;
for (const p of pessoas) {
  const vaga = `regiao-${p.regiao}`, rotulo = `Região ${p.regiao}  ${p.username.padEnd(24)}`;
  let conta;
  try {
    if ((await getDoc(doc(db, 'vagas', vaga))).exists()) throw { code: 'a região já tem coordenador; mude ou desative em Usuários' };
    const s = senhaNova();
    conta = (await createUserWithEmailAndPassword(novas.auth, `${p.username}@${environment.emailDomain}`, s)).user;
    // Perfil, contato e vaga juntos, como em UsuariosService.criar()
    await runTransaction(db, async (t) => {
      if ((await t.get(doc(db, 'vagas', vaga))).exists()) throw { code: 'a região acabou de ser ocupada' };
      t.set(doc(db, 'vagas', vaga), { uid: conta.uid });
      t.set(doc(db, 'users', conta.uid), {
        username: p.username, nome: p.nome, status: 'ativo', papel: 'coordenador', tipo: 'regional', vaga,
        distrito: `Região ${p.regiao}`, regiao: vaga, distritoId: null, clubeId: null, senhaPropria: false,
      });
      t.set(doc(db, 'contatos', conta.uid), { nome: p.nome, cargo: 'regional', regiao: vaga, distritoId: null, clubeId: null, ativo: true });
    });
    console.log(`  ${rotulo} senha ${s}`);
  } catch (e) {
    falhas++;
    let sobra = '';
    if (conta) await deleteUser(conta).catch(() => { sobra = ' (a conta de login ficou criada sem perfil: apague em Authentication, no console do Firebase)'; });
    const motivo = e.code === 'auth/email-already-in-use' ? 'esse nome de usuário já existe' : e.code ?? e.message;
    console.log(`  ${rotulo} NÃO CRIADO: ${motivo}${sobra}`);
  }
}
console.log(`\n${pessoas.length - falhas} de ${pessoas.length} cadastrados. No primeiro acesso cada um cria a própria senha.`);
process.exit(falhas ? 1 : 0);
