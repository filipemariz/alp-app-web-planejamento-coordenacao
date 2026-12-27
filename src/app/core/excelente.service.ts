import { Injectable, inject } from '@angular/core';
import { Bytes, QueryConstraint, addDoc, arrayRemove, arrayUnion, collection, doc, getDoc, getDocs, increment, limit, orderBy, query, runTransaction, updateDoc, where, writeBatch } from 'firebase/firestore';
import { CardSummary, Requirement, Values, Visto, mergeRecord, pointsGain, requirementById, summarize } from '../regras/excelente';
import { REGIOES } from '../data/regioes';
import { reduzirFoto } from './anexos.service';
import { AuthService } from './auth.service';
import { ContatosService } from './contatos.service';
import { Aviso } from './erros';
import { nomeRegiao } from './escopo';
import { db, exigirConexao } from './firebase';
import { entrada, formulario, lerDoc, lerLista } from './esquemas/base';
import { comentario, comentarioEntrada, parte, parteEntrada, postagem, postagemEntrada, progresso, progressoEntrada } from './esquemas/dados';
import { cartaoForm, comentarioForm, notaForm, numero, postarForm } from './esquemas/formularios';
import { MensagensService } from './mensagens.service';

export const MAX_FOTOS = 5;
export type FiltroPostagem = 'todas' | 'minha' | 'pendentes' | 'validadas';

/** Agenda ou relato de visita a um clube, publicado na Comunidade. */
export interface Visita {
  momento: 'agenda' | 'relato';
  clube: string;
  data: string; // AAAA-MM-DD
  hora: string;
  local: string;
}

/** Uma postagem é do Cartão Excelente (com requisito e visto) ou de visita (com o campo visita, sem pontos). */
export interface Postagem {
  id: string;
  /** 0 nas postagens de visita */
  reqId: number;
  uid: string;
  nome: string;
  regiao: string | null;
  /** Distrito, região ou associação de quem postou a visita */
  lugar?: string;
  visita?: Visita;
  legenda: string;
  fotos: string[];
  valores: Values;
  /** 'publicada' só nas visitas, que não passam por visto */
  status: 'pendente' | 'validada' | 'ajustes' | 'publicada';
  /** Previstos enquanto pendente; os que entraram no cartão depois do visto */
  pontos: number;
  curtidas: string[];
  comentarios: number;
  nota: string | null;
  validadoPor: string | null;
  validadoEm: string | null;
  criadoEm: string;
}
export interface Comentario { id: string; postId: string; uid: string; nome: string; texto: string; criadoEm: string }
/** Situações do Cartão Excelente. Filtrar por elas deixa as visitas de fora. */
export const STATUS_EXCELENTE = ['pendente', 'validada', 'ajustes'];
/** Do que trata a postagem, para títulos e avisos */
export const assunto = (p: Postagem) => (p.visita ? `Visita: ${p.visita.clube}` : requirementById(p.reqId)?.name ?? 'Postagem');
export interface Progresso { uid: string; nome: string; regiao: string; registros: Record<string, Values>; vistos: Record<string, Visto> }
export interface Cartao extends CardSummary { registros: Record<string, Values>; clubes: number; aguardando: number }

@Injectable({ providedIn: 'root' })
export class ExcelenteService {
  private auth = inject(AuthService);
  private contatos = inject(ContatosService);
  private msgs = inject(MensagensService);

  /** O meu cartão (só regionais têm, por enquanto) */
  async cartao(): Promise<Cartao | null> {
    const eu = this.auth.eu()!;
    if (eu.cargo !== 'regional') return null;
    const [p, clubes, pend] = await Promise.all([
      getDoc(doc(db, 'progresso', eu.uid)),
      this.contatos.clubes(),
      getDocs(query(collection(db, 'postagens'), where('uid', '==', eu.uid), where('status', '==', 'pendente'))),
    ]);
    const d = lerDoc(p, progresso, { preparar: comCartao });
    const registros = d?.registros ?? {};
    return { ...summarize(registros, d?.vistos ?? {}), registros, clubes: clubes.filter((c) => c.regiao === eu.regiao).length, aguardando: pend.docs.length };
  }

  async placar(): Promise<{ regiao: string; nome: string; pontos: number }[]> {
    const r = await getDocs(collection(db, 'progresso'));
    const pontos = new Map<string, number>();
    lerLista(r, progresso, { preparar: comCartao }).forEach((p) => pontos.set(p.regiao, (pontos.get(p.regiao) ?? 0) + summarize(p.registros).total));
    return REGIOES.map(({ numero }) => ({ regiao: `regiao-${numero}`, nome: `Região ${numero}`, pontos: pontos.get(`regiao-${numero}`) ?? 0 }))
      .sort((a, b) => b.pontos - a.pontos || a.nome.localeCompare(b.nome));
  }

  async postagens(filtro: FiltroPostagem, reqId: number | null): Promise<Postagem[]> {
    const f: QueryConstraint[] = [];
    if (filtro === 'minha') f.push(where('regiao', '==', this.auth.eu()!.regiao));
    if (filtro === 'pendentes') f.push(where('status', '==', 'pendente'));
    if (filtro === 'validadas') f.push(where('status', '==', 'validada'));
    if (reqId) f.push(where('reqId', '==', reqId));
    else if (filtro === 'todas' || filtro === 'minha') f.push(where('status', 'in', STATUS_EXCELENTE));
    const r = await getDocs(query(collection(db, 'postagens'), ...f, orderBy('criadoEm', 'desc'), limit(30)));
    return lerLista(r, postagem);
  }

  async enviarFoto(f: File): Promise<string> {
    exigirConexao();
    let blob = await reduzirFoto(f, 1280, 0.75);
    if (blob.size > 500 * 1024) blob = await reduzirFoto(f, 1024, 0.6);
    if (blob.size > 700 * 1024) throw new Aviso('Não foi possível reduzir esta foto. Tente outra.');
    const dados = Bytes.fromUint8Array(new Uint8Array(await blob.arrayBuffer()));
    return (await addDoc(collection(db, 'fotos'), entrada(parteEntrada, { uid: this.auth.eu()!.uid, dados }))).id;
  }

  /** URLs temporárias: quem chama precisa liberar com URL.revokeObjectURL. */
  async fotos(ids: string[]): Promise<string[]> {
    const ds = await Promise.all(ids.map((id) => getDoc(doc(db, 'fotos', id))));
    return ds.filter((d) => d.exists()).map((d) => URL.createObjectURL(new Blob([lerDoc(d, parte)!.dados.toUint8Array()], { type: 'image/jpeg' })));
  }

  async publicar(r: Requirement, form: Record<string, string>, fotos: string[], legenda: string): Promise<number> {
    const eu = this.auth.eu()!;
    const valores = lerValores(r, form);
    formulario(postarForm, { fotos, legenda });
    exigirConexao();
    const p = await getDoc(doc(db, 'progresso', eu.uid));
    const pontos = pointsGain(r, lerDoc(p, progresso, { preparar: comCartao })?.registros[r.id], valores);
    await addDoc(collection(db, 'postagens'), entrada(postagemEntrada, {
      reqId: r.id, uid: eu.uid, nome: eu.nome, regiao: eu.regiao, legenda: legenda.trim(), fotos, valores, status: 'pendente', pontos,
      curtidas: [], comentarios: 0, nota: null, validadoPor: null, validadoEm: null, criadoEm: new Date().toISOString(),
    }));
    const gerais = (await this.contatos.listar()).filter((c) => c.cargo === 'geral' && c.ativo).map((c) => c.uid);
    await this.msgs.avisar(gerais, `Visto: ${r.name}`, `${eu.nome} (${nomeRegiao(eu.regiao)}) postou ${r.code} · ${r.name} e aguarda o visto.`, 'aprovacao');
    return pontos;
  }

  /** Visto da coordenação geral: os números entram no cartão do regional. */
  async avaliar(id: string, decisao: 'validada' | 'ajustes', nota: string): Promise<void> {
    formulario(notaForm, nota);
    exigirConexao();
    const eu = this.auth.eu()!;
    const em = new Date().toISOString();
    const post = await runTransaction(db, async (t) => {
      const ref = doc(db, 'postagens', id);
      const p = lerDoc(await t.get(ref), postagem);
      if (!p) throw new Aviso('Esta postagem foi apagada.');
      if (p.status !== 'pendente') throw new Aviso('Esta postagem já foi avaliada.');
      const carimbo = { nota: nota.trim() || null, validadoPor: eu.nome, validadoEm: em };
      if (decisao === 'ajustes') {
        t.update(ref, entrada(visto, { status: 'ajustes', pontos: 0, ...carimbo }));
        return { ...p, pontos: 0 };
      }
      const r = requirementById(p.reqId)!;
      const progRef = doc(db, 'progresso', p.uid);
      const prog = lerDoc(await t.get(progRef), progresso, { preparar: comCartao });
      const antes = prog?.registros[r.id];
      const pontos = pointsGain(r, antes, p.valores);
      t.set(progRef, entrada(progressoEntrada, {
        uid: p.uid, nome: p.nome, regiao: p.regiao ?? '',
        registros: { ...prog?.registros, [r.id]: mergeRecord(r, antes, p.valores) },
        vistos: { ...prog?.vistos, [r.id]: { by: eu.nome, at: em } },
      }));
      t.update(ref, entrada(visto, { status: 'validada', pontos, ...carimbo }));
      return { ...p, pontos };
    });
    const nome = requirementById(post.reqId)!.name;
    const corpo = decisao === 'validada' ? `Sua postagem de ${nome} recebeu o visto: ${comSinal(post.pontos)} pts.` : `Sua postagem de ${nome} voltou para ajustes.`;
    await this.msgs.avisar([post.uid], `${nome}: ${decisao === 'validada' ? 'visto dado' : 'ajustes'}`, nota.trim() ? `${corpo} Comentário: ${nota.trim()}` : corpo, 'decisao');
  }

  async curtir(p: Postagem): Promise<void> {
    const uid = this.auth.eu()!.uid;
    const tem = p.curtidas.includes(uid);
    await updateDoc(doc(db, 'postagens', p.id), { curtidas: tem ? arrayRemove(uid) : arrayUnion(uid) });
    p.curtidas = tem ? p.curtidas.filter((u) => u !== uid) : [...p.curtidas, uid];
  }

  async comentariosDe(postId: string): Promise<Comentario[]> {
    const r = await getDocs(query(collection(db, 'comentarios'), where('postId', '==', postId)));
    return lerLista(r, comentario).sort((a, b) => a.criadoEm.localeCompare(b.criadoEm));
  }

  async comentar(p: Postagem, texto: string): Promise<void> {
    formulario(comentarioForm, texto);
    exigirConexao();
    const eu = this.auth.eu()!;
    const lote = writeBatch(db);
    lote.set(doc(collection(db, 'comentarios')), entrada(comentarioEntrada, { postId: p.id, uid: eu.uid, nome: eu.nome, texto: texto.trim(), criadoEm: new Date().toISOString() }));
    lote.update(doc(db, 'postagens', p.id), { comentarios: increment(1) });
    await lote.commit();
    p.comentarios++;
    await this.msgs.avisar([p.uid], `Comentário em ${assunto(p)}`, `${eu.nome} comentou: ${texto.trim()}`, 'aviso');
  }

  async apagarComentario(p: Postagem, c: Comentario): Promise<void> {
    exigirConexao();
    const lote = writeBatch(db);
    lote.delete(doc(db, 'comentarios', c.id));
    lote.update(doc(db, 'postagens', p.id), { comentarios: increment(-1) });
    await lote.commit();
    p.comentarios--;
  }
}

const visto = postagemEntrada.pick(['status', 'pontos', 'nota', 'validadoPor', 'validadoEm']);
/** Cartões antigos podem não ter as listas */
const comCartao = (d: object) => ({ registros: {}, vistos: {}, ...d });

export const comSinal = (n: number) => `${n >= 0 ? '+' : ''}${n}`;

/** Confere e converte os números do cartão. */
export function lerValores(r: Requirement, form: Record<string, string>): Values {
  formulario(cartaoForm(r), form);
  const out: Values = {};
  for (const f of r.fields) {
    const v = String(form[f.key] ?? '').trim();
    if (v) out[f.key] = f.kind === 'text' || f.kind === 'choice' ? v.slice(0, 120) : numero(v);
  }
  return out;
}
