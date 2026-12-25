import { deleteApp, initializeApp } from 'firebase/app';
import { Auth, connectAuthEmulator, getAuth, inMemoryPersistence, setPersistence } from 'firebase/auth';
import { connectFirestoreEmulator, initializeFirestore } from 'firebase/firestore';
import { environment } from '../../environments/environment';

const app = initializeApp(environment.firebase);

export const auth = getAuth(app);
export const db = initializeFirestore(app, { ignoreUndefinedProperties: true });

if (environment.usarEmuladores) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
}

/** Cria contas para outras pessoas sem derrubar o login de quem está usando o site. */
export async function comAuthSeparado<T>(fn: (a: Auth) => Promise<T>): Promise<T> {
  const outro = initializeApp(environment.firebase, `cadastro-${Date.now()}`);
  try {
    const a = getAuth(outro);
    if (environment.usarEmuladores) connectAuthEmulator(a, 'http://127.0.0.1:9099', { disableWarnings: true });
    await setPersistence(a, inMemoryPersistence);
    return await fn(a);
  } finally {
    await deleteApp(outro);
  }
}

/** Sem internet, o Firestore fica esperando em vez de falhar. Aqui a falha aparece na hora. */
export function exigirConexao(): void {
  if (!navigator.onLine) throw Object.assign(new Error('Sem conexão'), { code: 'auth/network-request-failed' });
}
