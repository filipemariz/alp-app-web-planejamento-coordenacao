import { Injectable, computed, signal } from '@angular/core';
import {
  User,
  createUserWithEmailAndPassword,
  deleteUser,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
} from 'firebase/auth';
import { collection, doc, getDoc, getDocs, runTransaction, setDoc, updateDoc } from 'firebase/firestore';
import { environment } from '../../environments/environment';
import { auth, db } from './firebase';
import { contatoDoPerfil } from './contatos.service';
import { Eu, escopoDaVaga, euDe } from './escopo';
import { Perfil } from './models';
import { Vaga } from '../data/regioes';

export interface Cadastro {
  username: string;
  ano: string;
  nome: string;
  vaga: Vaga;
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  readonly user = signal<User | null>(null);
  readonly perfil = signal<Perfil | null>(null);
  /** Quem sou eu na hierarquia */
  readonly eu = computed<Eu | null>(() => (this.perfil() ? euDe(this.perfil()!) : null));
  readonly isGeral = computed(() => this.perfil()?.papel === 'geral');

  private readonly ready: Promise<void>;

  constructor() {
    this.ready = (async () => {
      await auth.authStateReady();
      const u = auth.currentUser;
      if (u) {
        try {
          await this.carregarPerfil(u);
          if (this.perfil()?.status === 'inativo') await signOut(auth);
          else if (this.perfil()) this.user.set(u);
        } catch (e) {
          console.error('Não foi possível carregar o perfil.', e);
        }
      }
      // Saída feita em outra aba ou acesso revogado
      onAuthStateChanged(auth, (atual) => {
        if (!atual) this.limpar();
      });
    })();
  }

  aguardar(): Promise<void> {
    return this.ready;
  }

  /** Normaliza o nome de usuário: minúsculas, sem acentos e sem espaços */
  static normalizar(username: string): string {
    return username
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/\s+/g, '.');
  }

  static validarUsuario(username: string): string | null {
    const u = AuthService.normalizar(username);
    if (!/^[a-z0-9_-]+(\.[a-z0-9_-]+)*$/.test(u) || u.length < 3 || u.length > 30) {
      return 'No nome de usuário, use de 3 a 30 caracteres: letras, números, ponto, hífen ou sublinhado.';
    }
    return null;
  }

  static validarAno(ano: string): string | null {
    const n = Number(ano);
    const atual = new Date().getFullYear();
    if (!/^\d{4}$/.test(ano) || n < 1930 || n > atual - 10) {
      return 'Informe o ano de nascimento com 4 dígitos (ex.: 1985).';
    }
    return null;
  }

  /** Ids das regiões e distritos que já têm coordenador. Funciona sem login. */
  async vagasOcupadas(): Promise<Set<string>> {
    const r = await getDocs(collection(db, 'vagas'));
    return new Set(r.docs.map((d) => d.id));
  }

  async entrar(username: string, ano: string): Promise<void> {
    try {
      const { user } = await signInWithEmailAndPassword(auth, this.email(username), this.senha(ano));
      await this.carregarPerfil(user);
      if (!this.perfil()) {
        await signOut(auth);
        throw { code: 'app/sem-perfil' };
      }
      if (this.perfil()?.status === 'inativo') {
        await signOut(auth);
        this.limpar();
        throw { code: 'app/inativo' };
      }
      this.user.set(user);
    } catch (e) {
      throw this.traduzir(e);
    }
  }

  async cadastrar(dados: Cadastro): Promise<void> {
    try {
      const { user } = await createUserWithEmailAndPassword(auth, this.email(dados.username), this.senha(dados.ano));
      const perfil = {
        username: AuthService.normalizar(dados.username),
        nome: dados.nome.trim(),
        distrito: dados.vaga.nome,
        tipo: dados.vaga.tipo,
        vaga: dados.vaga.id,
        ...escopoDaVaga(dados.vaga.id),
        papel: 'coordenador' as const,
      };
      try {
        // Perfil e vaga são gravados juntos: se duas pessoas escolherem a mesma, só a primeira consegue.
        const vagaRef = doc(db, 'vagas', dados.vaga.id);
        await runTransaction(db, async (t) => {
          if ((await t.get(vagaRef)).exists()) throw { code: 'app/vaga-ocupada' };
          t.set(vagaRef, { uid: user.uid });
          t.set(doc(db, 'users', user.uid), perfil);
          t.set(doc(db, 'contatos', user.uid), contatoDoPerfil({ uid: user.uid, ...perfil }));
        });
      } catch (e) {
        // Sem o perfil a conta não serve: desfaz para o nome de usuário continuar livre.
        await deleteUser(user).catch(() => signOut(auth));
        throw e;
      }
      await updateProfile(user, { displayName: perfil.nome }).catch(() => undefined);
      this.perfil.set({ uid: user.uid, ...perfil });
      this.user.set(user);
    } catch (e) {
      throw this.traduzir(e);
    }
  }

  async sair(): Promise<void> {
    await signOut(auth);
    this.limpar();
  }

  private limpar(): void {
    this.perfil.set(null);
    this.user.set(null);
  }

  /** O Firebase exige e-mail: o nome de usuário vira um e-mail interno. */
  email(username: string): string {
    return `${AuthService.normalizar(username)}@${environment.emailDomain}`;
  }

  /** O Firebase exige 6+ caracteres. Não mude esta regra depois que houver usuários cadastrados. */
  senha(ano: string): string {
    return `dbv-${ano.trim()}`;
  }

  private async carregarPerfil(u: User): Promise<void> {
    const d = await getDoc(doc(db, 'users', u.uid));
    this.perfil.set(d.exists() ? { ...(d.data() as Omit<Perfil, 'uid'>), uid: u.uid } : null);
    if (this.perfil() && this.perfil()!.status !== 'inativo') await this.completarPerfil().catch((e) => console.error('Perfil não atualizado.', e));
  }

  /** Perfis criados antes da hierarquia: grava região, distrito e o contato no primeiro login. */
  private async completarPerfil(): Promise<void> {
    const p = this.perfil()!;
    if (p.papel === 'coordenador' && p.vaga && !p.regiao) {
      const lugar = escopoDaVaga(p.vaga);
      await updateDoc(doc(db, 'users', p.uid), lugar);
      this.perfil.set({ ...p, ...lugar });
    }
    const ref = doc(db, 'contatos', p.uid);
    if (!(await getDoc(ref)).exists()) await setDoc(ref, contatoDoPerfil(this.perfil()!));
  }

  private traduzir(e: unknown): Error {
    const code = (e as { code?: string })?.code;
    console.error('Falha no acesso:', code ?? e);
    return new Error(this.mensagem(code));
  }

  mensagem(code?: string): string {
    if (code?.startsWith('auth/api-key-not-valid')) return 'O Firebase ainda não foi configurado (veja environment.ts).';
    switch (code) {
      case 'auth/invalid-credential':
      case 'auth/wrong-password':
      case 'auth/user-not-found':
      case 'auth/invalid-email':
        return 'Usuário ou ano de nascimento incorretos.';
      case 'auth/email-already-in-use':
        return 'Esse nome de usuário já está em uso. Escolha outro.';
      case 'auth/too-many-requests':
        return 'Muitas tentativas seguidas. Aguarde alguns minutos e tente de novo.';
      case 'auth/network-request-failed':
        return 'Sem conexão com a internet. Verifique e tente de novo.';
      case 'auth/operation-not-allowed':
      case 'auth/configuration-not-found':
        return 'O login por e-mail/senha ainda não foi ativado no Firebase.';
      case 'app/inativo':
        return 'Este acesso foi desativado. Fale com a coordenação geral.';
      case 'app/sem-perfil':
        return 'Este acesso está sem perfil. Fale com a coordenação geral.';
      case 'app/vaga-ocupada':
        return 'Outra pessoa acabou de escolher esse distrito/região. Escolha outro.';
      case 'permission-denied':
        return 'Acesso negado pelo banco de dados. Verifique se as regras do Firestore foram publicadas.';
      case 'unavailable':
        return 'Sem conexão com o servidor. Verifique a internet e tente de novo.';
      default:
        return 'Não foi possível concluir agora. Tente novamente.';
    }
  }
}
