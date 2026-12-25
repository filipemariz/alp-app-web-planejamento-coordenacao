import { Injectable, inject } from '@angular/core';
import { QueryConstraint, collection, doc, getDoc, getDocs, query, setDoc, updateDoc, where } from 'firebase/firestore';
import { AuthService } from './auth.service';
import { ContatosService } from './contatos.service';
import { Aviso } from './erros';
import { escopoDe, superiores } from './escopo';
import { db, exigirConexao } from './firebase';
import { MensagensService } from './mensagens.service';
import { Objetivo, PlanoAnual } from './models';

export type DadosObjetivo = Pick<Objetivo, 'titulo' | 'meta' | 'indicador' | 'prazo' | 'alvo' | 'atual' | 'alinhadoA'> & { id?: string };

/** Missão, visão e objetivos do ano, com aprovação do superior. */
@Injectable({ providedIn: 'root' })
export class ObjetivosService {
  private auth = inject(AuthService);
  private contatos = inject(ContatosService);
  private msgs = inject(MensagensService);

  async meuPlano(): Promise<PlanoAnual | null> {
    const d = await getDoc(doc(db, 'planosAnuais', this.auth.eu()!.uid));
    return d.exists() ? (d.data() as PlanoAnual) : null;
  }

  /** Editar um plano aprovado devolve para rascunho. */
  async salvarPlano(missao: string, visao: string, atual: PlanoAnual | null): Promise<void> {
    exigirConexao();
    const eu = this.auth.eu()!;
    const status = !atual || (atual.status === 'aprovado' && eu.cargo !== 'geral') ? 'rascunho' : atual.status;
    await setDoc(doc(db, 'planosAnuais', eu.uid), { uid: eu.uid, nome: eu.nome, ...escopoDe(eu), missao: missao.trim(), visao: visao.trim(), status, nota: atual?.nota ?? null });
  }

  async enviarPlano(p: PlanoAnual): Promise<void> {
    if (!p.missao || !p.visao) throw new Aviso('Preencha e salve a missão e a visão antes de enviar.');
    exigirConexao();
    const eu = this.auth.eu()!;
    await updateDoc(doc(db, 'planosAnuais', eu.uid), { status: eu.cargo === 'geral' ? 'aprovado' : 'enviado', nota: null });
    const chefes = superiores(eu, await this.contatos.listar()).map((c) => c.uid);
    await this.msgs.avisar(chefes, 'Planejamento 2027 enviado', `${eu.nome} enviou o planejamento 2027 para sua aprovação.`, 'aprovacao');
  }

  async decidirPlano(p: PlanoAnual, status: 'aprovado' | 'ajustes', nota: string): Promise<void> {
    exigirConexao();
    await updateDoc(doc(db, 'planosAnuais', p.uid), { status, nota: nota.trim() || null });
    const eu = this.auth.eu()!;
    await this.msgs.avisar([p.uid], `Planejamento 2027 ${status === 'aprovado' ? 'aprovado' : 'devolvido para ajustes'}`, `${eu.nome} ${status === 'aprovado' ? 'aprovou' : 'pediu ajustes no'} seu planejamento 2027.${nota.trim() ? ` Comentário: ${nota.trim()}` : ''}`, 'decisao');
  }

  async planosDosLiderados(): Promise<PlanoAnual[]> {
    const uid = this.auth.eu()!.uid;
    return (await this.buscar<PlanoAnual>('planosAnuais', this.abaixo())).filter((p) => p.uid !== uid).sort((a, b) => a.nome.localeCompare(b.nome));
  }

  async objetivos(quais: 'meus' | 'superiores' | 'liderados'): Promise<Objetivo[]> {
    const eu = this.auth.eu()!;
    const f = quais === 'meus' ? [[where('uid', '==', eu.uid)]] : quais === 'superiores' ? this.acima() : this.abaixo();
    return (await this.buscar<Objetivo>('objetivos', f))
      .filter((o) => o.status === 'ativo' && (quais === 'meus') === (o.uid === eu.uid))
      .sort((a, b) => a.titulo.localeCompare(b.titulo));
  }

  /** Objetivos da região, dos distritos e dos clubes dela que eu posso ver (as regras do firestore.rules). null = nenhum acesso. */
  async daRegiao(regiao: string): Promise<Objetivo[] | null> {
    const eu = this.auth.eu()!;
    if (eu.cargo !== 'geral' && eu.regiao !== regiao) return null;
    const todos = [where('regiao', '==', regiao)];
    const daRegiao = [where('nivel', '==', 'regiao'), where('regiao', '==', regiao)];
    const f = eu.cargo === 'geral' || eu.cargo === 'regional' ? [todos]
      : eu.cargo === 'distrital' ? [daRegiao, [where('distritoId', '==', eu.distritoId)]]
      : [daRegiao, [where('nivel', '==', 'distrito'), where('distritoId', '==', eu.distritoId)], [where('clubeId', '==', eu.clubeId)]];
    return (await this.buscar<Objetivo>('objetivos', f)).filter((o) => o.status === 'ativo');
  }

  async salvarObjetivo(d: DadosObjetivo): Promise<void> {
    if (!d.titulo.trim()) throw new Aviso('Escreva o objetivo.');
    if (!(d.alvo >= 0) || !(d.atual >= 0)) throw new Aviso('Alvo e realizado precisam ser números a partir de zero.');
    exigirConexao();
    const eu = this.auth.eu()!;
    const { id, ...campos } = d;
    const ref = id ? doc(db, 'objetivos', id) : doc(collection(db, 'objetivos'));
    await setDoc(ref, { ...campos, titulo: d.titulo.trim(), uid: eu.uid, nome: eu.nome, ...escopoDe(eu), status: 'ativo' });
  }

  async excluirObjetivo(id: string): Promise<void> {
    exigirConexao();
    await updateDoc(doc(db, 'objetivos', id), { status: 'excluido' });
  }

  private acima(): QueryConstraint[][] {
    const eu = this.auth.eu()!;
    if (eu.cargo === 'geral') return [];
    const f: QueryConstraint[][] = [[where('nivel', '==', 'campo')]];
    if (eu.cargo !== 'regional') f.push([where('nivel', '==', 'regiao'), where('regiao', '==', eu.regiao)]);
    if (eu.cargo === 'diretor') f.push([where('nivel', '==', 'distrito'), where('distritoId', '==', eu.distritoId)]);
    return f;
  }

  private abaixo(): QueryConstraint[][] {
    const eu = this.auth.eu()!;
    if (eu.cargo === 'geral') return [[]];
    if (eu.cargo === 'regional') return ['distrito', 'clube'].map((n) => [where('nivel', '==', n), where('regiao', '==', eu.regiao)]);
    if (eu.cargo === 'distrital') return [[where('nivel', '==', 'clube'), where('distritoId', '==', eu.distritoId)]];
    return [];
  }

  private async buscar<T>(col: string, filtros: QueryConstraint[][]): Promise<T[]> {
    const rs = await Promise.all(filtros.map((f) => getDocs(query(collection(db, col), ...f))));
    const m = new Map<string, T>();
    rs.forEach((r) => r.docs.forEach((d) => m.set(d.id, { ...(d.data() as T), id: d.id })));
    return [...m.values()];
  }
}
