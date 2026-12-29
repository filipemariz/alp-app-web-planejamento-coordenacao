/**
 * Cria o acesso de administrador (coordenação geral).
 *   node scripts/criar-admin.mjs <usuario> <senha> "<Nome>"
 * A senha precisa de 8 caracteres ou mais. Se a conta ainda usa o ano de nascimento, informe o ano.
 * O e-mail interno do usuário precisa ser o autorizado em emailAdmin(), no firestore.rules.
 * Pode ser executado de novo sem problema: se a conta já existe, só completa o que falta.
 * Requer Node.js 22.18+ (lê o environment.ts diretamente).
 */
import { initializeApp } from 'firebase/app';
import { connectAuthEmulator, createUserWithEmailAndPassword, getAuth, signInWithEmailAndPassword } from 'firebase/auth';
import { connectFirestoreEmulator, doc, getDoc, getFirestore, setDoc } from 'firebase/firestore';
import { environment } from '../src/environments/environment.ts';

const [username, senha, nome] = process.argv.slice(2);
if (!username || !/^(\d{4}|.{8,})$/.test(senha ?? '') || !nome) {
  console.error('Uso: node scripts/criar-admin.mjs <usuario> <senha> "<Nome>"');
  process.exit(1);
}

const app = initializeApp(environment.firebase);
const auth = getAuth(app);
const db = getFirestore(app);
if (environment.usarEmuladores || process.env.EMULADORES) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
}

try {
  const email = `${username}@${environment.emailDomain}`;
  const antiga = /^\d{4}$/.test(senha);
  const segredo = antiga ? `dbv-${senha}` : senha; // mesma regra de AuthService.segredo()
  const { user } = await createUserWithEmailAndPassword(auth, email, segredo).catch((e) => {
    if (e.code === 'auth/email-already-in-use') return signInWithEmailAndPassword(auth, email, segredo);
    throw e;
  });
  console.log('Conta de acesso pronta.');

  const ref = doc(db, 'users', user.uid);
  const atual = await getDoc(ref);
  if (!atual.exists()) {
    await setDoc(ref, { username, nome, distrito: 'Coordenação geral', papel: 'geral', senhaPropria: !antiga });
  } else if (atual.data().papel !== 'geral') {
    throw new Error('Esse usuário já existe como coordenador. Mude o papel para "geral" no console do Firebase.');
  }
  console.log(`Administrador ${username} pronto.`);
  process.exit(0);
} catch (e) {
  console.error('Falhou:', e.code ?? e.message);
  if (e.code === 'permission-denied') console.error('Publique as regras (firebase deploy --only firestore:rules) e rode de novo.');
  process.exit(1);
}
