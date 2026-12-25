import { Injectable, computed, inject, signal } from '@angular/core';
import { createUserWithEmailAndPassword, deleteUser } from 'firebase/auth';
import { collection, doc, getDocs, onSnapshot, query, runTransaction, setDoc, where } from 'firebase/firestore';
import { VAGAS } from '../data/regioes';
import { AuthService } from './auth.service';
import { ContatosService, contatoDoPerfil } from './contatos.service';
import { Aviso } from './erros';
import { escopoDaVaga } from './escopo';
import { comAuthSeparado, db, exigirConexao } from './firebase';
import { Cargo, Clube, Perfil } from './models';

export interface DadosUsuario { nome: string; username: string; cargo: Cargo; vaga: string; clubeId: string }

/** Cadastro de pessoas e clubes, só para a coordenação geral. */
@Injectable({ providedIn: 'root' })
export class UsuariosService {
  private auth = inject(AuthService);
  private contatos = inject(ContatosService);
  /** Cadastros feitos em "Primeiro acesso" que esperam aprovação, em tempo real */
  readonly pendentes = signal<Perfil[]>([]);
  readonly quantos = computed(() => this.pendentes().length);
  private parar?: () => void;

  iniciar(): void {
    this.encerrar();
    if (!this.auth.isGeral()) return;
    this.parar = onSnapshot(query(collection(db, 'users'), where('status', '==', 'pendente')),
      (r) => this.pendentes.set(r.docs.map((d) => ({ ...(d.data() as Omit<Perfil, 'uid'>), uid: d.id }))),
      (e) => console.error('Cadastros pendentes não carregados.', e));
  }
  encerrar(): void {
    this.parar?.();
    this.parar = undefined;
    this.pendentes.set([]);
  }

  async listar(): Promise<Perfil[]> {
    const r = await getDocs(collection(db, 'users'));
    return r.docs.map((d) => ({ ...(d.data() as Omit<Perfil, 'uid'>), uid: d.id })).sort((a, b) => a.nome.localeCompare(b.nome));
  }

  /** Devolve também a senha provisória, que só existe neste momento. */
  async criar(d: DadosUsuario): Promise<{ perfil: Perfil; senha: string }> {
    const erro = AuthService.validarUsuario(d.username);
    if (erro) throw new Aviso(erro);
    const campos = await this.campos(d);
    exigirConexao();
    const senha = provisoria();
    return comAuthSeparado(async (a) => {
      let user;
      try {
        ({ user } = await createUserWithEmailAndPassword(a, this.auth.email(d.username), senha));
      } catch (e) {
        throw new Aviso(this.auth.mensagem((e as { code?: string }).code));
      }
      const perfil: Perfil = { uid: user.uid, username: AuthService.normalizar(d.username), ...campos, senhaPropria: false };
      try {
        await this.gravar(perfil, null);
      } catch (e) {
        await deleteUser(user).catch(() => undefined);
        throw e;
      }
      return { perfil, senha };
    });
  }

  async editar(antes: Perfil, d: DadosUsuario): Promise<Perfil> {
    exigirConexao();
    const perfil: Perfil = { uid: antes.uid, username: antes.username, ...(await this.campos(d)), senhaPropria: antes.senhaPropria };
    await this.gravar(perfil, antes);
    return perfil;
  }

  /** A pessoa perde o acesso na hora e a vaga é liberada. Os dados ficam e dá para restaurar. */
  async desativar(p: Perfil): Promise<void> {
    exigirConexao();
    await this.gravar({ ...p, status: 'inativo' }, p);
  }

  /** Libera um cadastro pendente ou devolve o acesso de quem foi desativado. */
  async restaurar(p: Perfil): Promise<void> {
    exigirConexao();
    await this.gravar({ ...p, status: 'ativo' }, p);
  }

  async salvarClube(nome: string, distritoId: string, id?: string): Promise<void> {
    if (nome.trim().length < 2) throw new Aviso('Escreva o nome do clube.');
    const { regiao } = escopoDaVaga(distritoId);
    if (!regiao) throw new Aviso('Escolha o distrito.');
    exigirConexao();
    await setDoc(id ? doc(db, 'clubes', id) : doc(collection(db, 'clubes')), { nome: nome.trim(), distritoId, regiao } satisfies Omit<Clube, 'id'>);
    this.contatos.esquecer();
  }

  private async campos(d: DadosUsuario): Promise<Omit<Perfil, 'uid' | 'username'>> {
    if (d.nome.trim().length < 3) throw new Aviso('Informe o nome.');
    const base = { nome: d.nome.trim(), status: 'ativo' as const, clubeId: null };
    if (d.cargo === 'geral') return { ...base, papel: 'geral', distrito: 'Associação', regiao: null, distritoId: null };
    if (d.cargo === 'diretor') {
      const c = (await this.contatos.clubes()).find((x) => x.id === d.clubeId);
      if (!c) throw new Aviso('Escolha o clube.');
      return { ...base, papel: 'diretor', distrito: c.nome, regiao: c.regiao, distritoId: c.distritoId, clubeId: c.id };
    }
    const v = VAGAS.find((x) => x.id === d.vaga && x.tipo === d.cargo);
    if (!v) throw new Aviso(d.cargo === 'regional' ? 'Escolha a região.' : 'Escolha o distrito.');
    return { ...base, papel: 'coordenador', tipo: v.tipo, vaga: v.id, distrito: v.nome, ...escopoDaVaga(v.id) };
  }

  /** Perfil, contato e vaga mudam juntos. */
  private async gravar(p: Perfil, antes: Perfil | null): Promise<void> {
    const { uid, ...dados } = p;
    const vagaAntes = antes && antes.status !== 'inativo' ? antes.vaga : undefined;
    const vagaNova = p.status !== 'inativo' ? p.vaga : undefined;
    await runTransaction(db, async (t) => {
      if (vagaNova && vagaNova !== vagaAntes && (await t.get(doc(db, 'vagas', vagaNova))).exists()) {
        throw new Aviso(`${p.distrito} já tem coordenador(a). Mude ou desative essa pessoa antes.`);
      }
      if (vagaAntes && vagaAntes !== vagaNova) t.delete(doc(db, 'vagas', vagaAntes));
      if (vagaNova && vagaNova !== vagaAntes) t.set(doc(db, 'vagas', vagaNova), { uid });
      t.set(doc(db, 'users', uid), dados);
      t.set(doc(db, 'contatos', uid), contatoDoPerfil(p));
    });
    this.contatos.esquecer();
  }
}

/** 10 caracteres sem os que se confundem (0/o, 1/l/i) */
function provisoria(): string {
  const letras = 'abcdefghjkmnpqrstuvwxyz23456789';
  const sorteio = crypto.getRandomValues(new Uint32Array(10));
  return Array.from(sorteio, (n) => letras[n % letras.length]).join('');
}
