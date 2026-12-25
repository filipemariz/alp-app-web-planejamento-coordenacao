/**
 * Alguém esqueceu a senha: cria uma provisória. A pessoa escolhe outra no próximo acesso.
 *   node scripts/nova-senha.mjs <usuario> <chave.json>
 * A chave vem do console do Firebase: Configurações do projeto > Contas de serviço > Gerar nova chave privada.
 * Ela dá acesso total ao projeto: guarde fora desta pasta e nunca envie a ninguém.
 * Requer Node.js 22.18+. Para testar nos emuladores: EMULADORES=1 node scripts/nova-senha.mjs <usuario>
 */
import { createSign, randomInt } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { environment } from '../src/environments/environment.ts';

const [usuario, arquivo] = process.argv.slice(2);
const teste = !!process.env.EMULADORES;
if (!usuario || (!arquivo && !teste)) {
  console.error('Uso: node scripts/nova-senha.mjs <usuario> <chave.json>');
  process.exit(1);
}

const projeto = environment.firebase.projectId;
const AUTH = `${teste ? 'http://127.0.0.1:9099/' : 'https://'}identitytoolkit.googleapis.com/v1/projects/${projeto}/accounts`;
const BANCO = `${teste ? 'http://127.0.0.1:8080' : 'https://firestore.googleapis.com'}/v1/projects/${projeto}/databases/(default)/documents`;

async function pedir(url, dados, token, method = 'POST') {
  const r = await fetch(url, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(dados) });
  const j = await r.json();
  if (!r.ok) throw new Error(j.error?.message ?? j.error_description ?? `Erro ${r.status}`);
  return j;
}

async function entrar() {
  if (teste) return 'owner';
  const chave = JSON.parse(readFileSync(arquivo, 'utf8'));
  if (chave.project_id !== projeto) throw new Error('Esta chave é de outro projeto.');
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const agora = Math.floor(Date.now() / 1000);
  const url = 'https://oauth2.googleapis.com/token';
  const corpo = `${b64({ alg: 'RS256', typ: 'JWT' })}.${b64({ iss: chave.client_email, scope: 'https://www.googleapis.com/auth/cloud-platform', aud: url, iat: agora, exp: agora + 600 })}`;
  const assertion = `${corpo}.${createSign('RSA-SHA256').update(corpo).sign(chave.private_key, 'base64url')}`;
  return (await pedir(url, { grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion })).access_token;
}

try {
  const token = await entrar();
  const { users } = await pedir(`${AUTH}:lookup`, { email: [`${usuario}@${environment.emailDomain}`] }, token);
  if (!users?.length) throw new Error(`Não existe o usuário "${usuario}".`);
  const uid = users[0].localId;
  const letras = 'abcdefghjkmnpqrstuvwxyz23456789';
  const senha = Array.from({ length: 10 }, () => letras[randomInt(letras.length)]).join('');
  // A marca vem antes: se parar no meio, no máximo a pessoa troca uma senha que ainda funciona.
  await pedir(`${BANCO}/users/${uid}?updateMask.fieldPaths=senhaPropria&currentDocument.exists=true`, { fields: { senhaPropria: { booleanValue: false } } }, token, 'PATCH');
  await pedir(`${AUTH}:update`, { localId: uid, password: senha, validSince: String(Math.floor(Date.now() / 1000)) }, token);
  console.log(`Senha provisória de ${usuario}: ${senha}`);
} catch (e) {
  console.error('Falhou:', e.message);
  process.exit(1);
}
