/**
 * Configuração do Firebase.
 * Console do Firebase → Configurações do projeto → Seus apps → Web → firebaseConfig.
 * Esses valores são públicos (vão no site); quem protege os dados é o firestore.rules.
 */
export const environment = {
  firebase: {
    apiKey: 'AIzaSyBwVlXL5pA-XUQ3NQCdRQuxxk-nGG7Xl58',
    authDomain: 'planejamento-desbravador-79441.firebaseapp.com',
    projectId: 'planejamento-desbravador-79441',
    storageBucket: 'planejamento-desbravador-79441.firebasestorage.app',
    messagingSenderId: '567820070753',
    appId: '1:567820070753:web:65017e6b1ba1eb68ac1f20',
  },
  /** true = usa os emuladores locais (npm run emuladores) em vez do projeto real. Publique sempre com false. */
  usarEmuladores: false,
  /** Não mude depois que houver usuários cadastrados: faz parte do login deles. */
  emailDomain: 'planejamento-alpe.app',
  ano: 2027,
};
