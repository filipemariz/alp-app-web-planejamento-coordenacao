import { Injectable, computed, signal } from '@angular/core';
import {
  EmailAuthProvider,
  User,
  createUserWithEmailAndPassword,
  deleteUser,
  onAuthStateChanged,
  reauthenticateWithCredential,
  signInWithEmailAndPassword,
  signOut,
  updatePassword,
  updateProfile,
} from 'firebase/auth';
import { collection, doc, getDoc, getDocs, runTransaction, setDoc, updateDoc } from 'firebase/firestore';
import { object } from 'yup';
import { environment } from '../../environments/environment';
import { auth, db } from './firebase';
import { contatoDoPerfil, estaAtivo } from './contatos.service';
import { Eu, escopoDaVaga, euDe } from './escopo';
import { Aviso } from './erros';
import { entrada, formulario, lerDoc } from './esquemas/base';
import { contatoEntrada, perfil, perfilEntrada, permissoes, vagaEntrada } from './esquemas/dados';
import { normalizarUsuario, senhaNova, usuario } from './esquemas/formularios';
import { Perfil } from './models';
import { Vaga } from '../data/regioes';
import { Permissao, Permissoes } from '../regras/permissoes';

export const REGRA_SENHA = 'Use pelo menos 8 caracteres, com letras. Não use seu nome de usuário nem senhas comuns.';

export interface Cadastro {
  username: string;
  senha: string;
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
  private permissoes = signal<Permissoes['itens']>({});
  /** A coordenação geral pode tudo; os demais, o que foi liberado. Conferido de novo no firestore.rules. */
  pode(p: Permissao): boolean { return this.isGeral() || !!this.permissoes()[p]; }

  private readonly ready: Promise<void>;

  constructor() {
    this.ready = (async () => {
      await auth.authStateReady();
      const u = auth.currentUser;
      if (u) {
        try {
          await this.carregarPerfil(u);
          const p = this.perfil();
          if (p && estaAtivo(p)) this.user.set(u);
          else if (p) { await signOut(auth); this.limpar(); }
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

  /** Ids das regiões e distritos que já têm coordenador. Funciona sem login. */
  async vagasOcupadas(): Promise<Set<string>> {
    const r = await getDocs(collection(db, 'vagas'));
    return new Set(r.docs.map((d) => d.id));
  }

  async entrar(username: string, senha: string): Promise<void> {
    try {
      const { user } = await signInWithEmailAndPassword(auth, this.email(username), this.segredo(senha));
      await this.carregarPerfil(user);
      if (!this.perfil()) {
        await signOut(auth);
        throw { code: 'app/sem-perfil' };
      }
      const { status } = this.perfil()!;
      if (!estaAtivo(this.perfil()!)) {
        await signOut(auth);
        this.limpar();
        throw { code: status === 'pendente' ? 'app/pendente' : 'app/inativo' };
      }
      this.user.set(user);
    } catch (e) {
      throw this.traduzir(e);
    }
  }

  /** O cadastro fica pendente: a pessoa só entra depois que a coordenação geral aprova. */
  async cadastrar(dados: Cadastro): Promise<void> {
    formulario(object({ username: usuario, senha: senhaNova }), { username: dados.username, senha: dados.senha });
    try {
      const { user } = await createUserWithEmailAndPassword(auth, this.email(dados.username), dados.senha);
      const novo = {
        username: normalizarUsuario(dados.username),
        nome: dados.nome.trim(),
        distrito: dados.vaga.nome,
        tipo: dados.vaga.tipo,
        vaga: dados.vaga.id,
        ...escopoDaVaga(dados.vaga.id),
        papel: 'coordenador' as const,
        status: 'pendente' as const,
        senhaPropria: true,
      };
      try {
        // Perfil e vaga são gravados juntos: se duas pessoas escolherem a mesma, só a primeira consegue.
        const vagaRef = doc(db, 'vagas', dados.vaga.id);
        await runTransaction(db, async (t) => {
          if ((await t.get(vagaRef)).exists()) throw { code: 'app/vaga-ocupada' };
          t.set(vagaRef, entrada(vagaEntrada, { uid: user.uid }));
          t.set(doc(db, 'users', user.uid), entrada(perfilEntrada, novo));
        });
      } catch (e) {
        // Sem o perfil a conta não serve: desfaz para o nome de usuário continuar livre.
        await deleteUser(user).catch(() => signOut(auth));
        throw e;
      }
      await updateProfile(user, { displayName: novo.nome }).catch(() => undefined);
      await this.sair();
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
    this.permissoes.set({});
    this.user.set(null);
  }

  /** O Firebase exige e-mail: o nome de usuário vira um e-mail interno. */
  email(username: string): string {
    return `${normalizarUsuario(username)}@${environment.emailDomain}`;
  }

  /** Contas antigas usam o ano de nascimento até a troca obrigatória. Uma senha nova nunca tem 4 dígitos. */
  private segredo(senha: string): string {
    return /^\d{4}$/.test(senha.trim()) ? `dbv-${senha.trim()}` : senha;
  }

  async trocarSenha(nova: string, atual = ''): Promise<void> {
    const u = auth.currentUser!;
    formulario(object({ senha: senhaNova }), { username: this.perfil()?.username, senha: nova });
    try {
      if (atual) await reauthenticateWithCredential(u, EmailAuthProvider.credential(u.email!, this.segredo(atual)));
      await updatePassword(u, nova);
      await updateDoc(doc(db, 'users', u.uid), entrada(perfilEntrada.pick(['senhaPropria']), { senhaPropria: true }));
      this.perfil.update((p) => p && { ...p, senhaPropria: true });
    } catch (e) {
      const code = (e as { code?: string }).code;
      const errada = code === 'auth/invalid-credential' || code === 'auth/wrong-password';
      throw Object.assign(errada ? new Error('A senha atual está incorreta.') : this.traduzir(e), { code });
    }
  }

  private async carregarPerfil(u: User): Promise<void> {
    const d = await getDoc(doc(db, 'users', u.uid));
    const p = lerDoc(d, perfil);
    this.perfil.set(p && { ...p, uid: u.uid });
    this.permissoes.set({});
    if (!this.perfil() || !estaAtivo(this.perfil()!)) return;
    // Sem as permissões a pessoa entra do mesmo jeito, só com o acesso comum.
    const [meu] = await Promise.all([
      this.isGeral() ? null : getDoc(doc(db, 'permissoes', u.uid)).then((x) => lerDoc(x, permissoes)).catch((e) => { console.error('Permissões não carregadas.', e); return null; }),
      this.completarPerfil().catch((e) => console.error('Perfil não atualizado.', e)),
    ]);
    this.permissoes.set(meu?.itens ?? {});
  }

  /** Perfis criados antes da hierarquia: grava região, distrito e o contato no primeiro login. */
  private async completarPerfil(): Promise<void> {
    const p = this.perfil()!;
    if (p.papel === 'coordenador' && p.vaga && !p.regiao) {
      const lugar = escopoDaVaga(p.vaga);
      await updateDoc(doc(db, 'users', p.uid), entrada(perfilEntrada.pick(['regiao', 'distritoId']), lugar));
      this.perfil.set({ ...p, ...lugar });
    }
    const ref = doc(db, 'contatos', p.uid);
    if (!(await getDoc(ref)).exists()) await setDoc(ref, entrada(contatoEntrada, contatoDoPerfil(this.perfil()!)));
  }

  private traduzir(e: unknown): Error {
    if (e instanceof Aviso) return e;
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
        return 'Usuário ou senha incorretos.';
      case 'auth/email-already-in-use':
        return 'Esse nome de usuário já está em uso. Escolha outro.';
      case 'auth/too-many-requests':
        return 'Muitas tentativas seguidas. Aguarde alguns minutos e tente de novo.';
      case 'auth/network-request-failed':
        return 'Sem conexão com a internet. Verifique e tente de novo.';
      case 'auth/operation-not-allowed':
      case 'auth/configuration-not-found':
        return 'O login por e-mail/senha ainda não foi ativado no Firebase.';
      case 'auth/requires-recent-login':
        return 'Por segurança, informe também a senha atual.';
      case 'auth/weak-password':
      case 'auth/password-does-not-meet-requirements':
        return 'Essa senha é fraca. Escolha outra.';
      case 'app/pendente':
        return 'Seu cadastro ainda espera a aprovação da coordenação geral.';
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
