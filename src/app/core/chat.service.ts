import { Injectable, computed, inject, signal } from '@angular/core';
import { Timestamp, collection, doc, limit, onSnapshot, orderBy, query, serverTimestamp, setDoc, updateDoc, where, writeBatch } from 'firebase/firestore';
import { VAGAS } from '../data/regioes';
import { ArquivosService, ehImagem } from './arquivos.service';
import { AuthService } from './auth.service';
import { Eu } from './escopo';
import { db, exigirConexao } from './firebase';
import { entrada, formulario, lerDoc, lerLista } from './esquemas/base';
import { canal, canalEntrada, comFichas, conversa as esquemaConversa, conversaEntrada, fala, falaEntrada, leituras } from './esquemas/dados';
import { falaForm } from './esquemas/formularios';
import { Arquivo } from './models';

/** Conversa direta entre duas pessoas. O id junta os dois uids em ordem, então cada par só tem uma. */
export interface Chat {
  id: string;
  pessoas: string[];
  ultima: string;
  ultimaDe: string;
  ultimaEm: Timestamp;
  /** Até quando cada pessoa já leu */
  lidoEm: Record<string, Timestamp>;
}
/** Canais são fixos: um do campo, um por região e um por distrito. Ninguém precisa criar nem convidar. */
export interface Canal { id: string; nome: string; descricao: string }
export interface Fala { id: string; de: string; texto: string; anexos?: Arquivo[]; criadoEm: Timestamp; enviando: boolean }
export interface Destino { tipo: 'canal' | 'pessoa'; id: string }

const ESTIMATIVA = { serverTimestamps: 'estimate' } as const;
/** Dentro de onSnapshot, um erro solto pararia a escuta. */
function tentar<T>(ler: () => T, falhou: (e: unknown) => void): T | null {
  try { return ler(); } catch (e) { falhou(e); return null; }
}

export const MAX_FALA = 2000;
export const idDoChat = (a: string, b: string) => [a, b].sort().join('_');

/** A mesma lista está em noCanal(), no firestore.rules. */
export function canaisDe(eu: Pick<Eu, 'cargo' | 'regiao' | 'distritoId'>): Canal[] {
  const meus = VAGAS.filter((v) => {
    if (eu.cargo === 'geral') return v.tipo === 'regional';
    if (v.id === eu.regiao || v.id === eu.distritoId) return true;
    return eu.cargo === 'regional' && `regiao-${v.regiao}` === eu.regiao;
  });
  return [{ id: 'geral', nome: 'geral', descricao: 'Todos do campo' },
    ...meus.map((v) => ({ id: v.id, nome: v.rotulo.toLowerCase().replace(/\s+/g, '-'), descricao: `Coordenação e clubes · ${v.nome}` }))];
}

/** Chat em tempo real (onSnapshot): canais e mensagens diretas. */
@Injectable({ providedIn: 'root' })
export class ChatService {
  private auth = inject(AuthService);
  private arquivos = inject(ArquivosService);
  readonly chats = signal<Chat[]>([]);
  readonly canais = signal<Canal[]>([]);
  private movimento = signal<Record<string, { ultimaDe: string; ultimaEm: Timestamp }>>({});
  private leituras = signal<Record<string, Timestamp> | null>(null);
  readonly erro = signal<unknown>(null);
  /** Conversas e canais com mensagem nova, para o menu */
  readonly naoLidos = computed(() => this.chats().filter((c) => this.novo(c)).length + this.canais().filter((c) => this.canalNovo(c.id)).length);
  private parar: (() => void)[] = [];

  /** Fica ligado enquanto a pessoa está no site, para o aviso no menu aparecer em qualquer página. */
  iniciar(): void {
    this.encerrar();
    const eu = this.auth.eu()!;
    const falhou = (e: unknown) => this.erro.set(e);
    this.canais.set(canaisDe(eu));
    this.parar = [
      onSnapshot(query(collection(db, 'chats'), where('pessoas', 'array-contains', eu.uid)), (r) => {
        this.erro.set(null);
        this.chats.set(lerLista(r, esquemaConversa, ESTIMATIVA)
          .sort((a, b) => b.ultimaEm.toMillis() - a.ultimaEm.toMillis()));
      }, falhou),
      onSnapshot(doc(db, 'leituras', eu.uid), (d) => this.leituras.set(tentar(() => lerDoc<Record<string, Timestamp>>(d, leituras, ESTIMATIVA), falhou) ?? {}), falhou),
      ...this.canais().map((c) => onSnapshot(doc(db, 'canais', c.id), (d) => {
        const m = tentar(() => lerDoc(d, canal, ESTIMATIVA), falhou);
        if (m) this.movimento.update((x) => ({ ...x, [c.id]: m }));
      }, falhou)),
    ];
  }
  encerrar(): void {
    this.parar.forEach((p) => p());
    this.parar = [];
    this.chats.set([]);
    this.canais.set([]);
    this.movimento.set({});
    this.leituras.set(null);
    this.erro.set(null);
  }

  novo(c: Chat): boolean {
    const uid = this.auth.eu()?.uid;
    return !!uid && c.ultimaDe !== uid && c.ultimaEm.toMillis() > (c.lidoEm[uid]?.toMillis() ?? 0);
  }
  canalNovo(id: string): boolean {
    const m = this.movimento()[id], l = this.leituras();
    return !!m && !!l && m.ultimaDe !== this.auth.eu()?.uid && m.ultimaEm.toMillis() > (l[id]?.toMillis() ?? 0);
  }
  /** Muda a cada mensagem nova: marca de leitura de um canal ou conversa ainda não lida; vazio = tudo lido. */
  porLer(d: Destino): string {
    if (d.tipo === 'canal') return this.canalNovo(d.id) ? `${d.id}|${this.movimento()[d.id].ultimaEm.toMillis()}` : '';
    const c = this.conversa(d.id);
    return c && this.novo(c) ? `${c.id}|${c.ultimaEm.toMillis()}` : '';
  }
  conversa(com: string): Chat | undefined { return this.chats().find((c) => c.id === idDoChat(this.auth.eu()?.uid ?? '', com)); }

  private lugar(d: Destino): [string, string] { return d.tipo === 'canal' ? ['canais', d.id] : ['chats', idDoChat(this.auth.eu()!.uid, d.id)]; }

  /** Acompanha as últimas mensagens, da mais antiga para a mais nova. Devolve a função que para de ouvir. */
  ouvir(d: Destino, quantas: number, mudou: (l: Fala[]) => void, falhou: (e: unknown) => void): () => void {
    return onSnapshot(query(collection(db, ...this.lugar(d), 'falas'), orderBy('criadoEm', 'desc'), limit(quantas)), (r) => {
      const aCaminho = new Set(r.docs.filter((x) => x.metadata.hasPendingWrites).map((x) => x.id));
      mudou(lerLista(r, fala, { ...ESTIMATIVA, preparar: comFichas }).map((x) => ({ ...x, enviando: aCaminho.has(x.id) })).reverse());
    }, falhou);
  }

  async enviar(d: Destino, texto: string, arquivos: File[] = []): Promise<void> {
    formulario(falaForm, { texto, arquivos: arquivos.length });
    exigirConexao();
    const uid = this.auth.eu()!.uid;
    const t = texto.trim();
    const anexos = await this.arquivos.enviar(arquivos, d.tipo === 'canal' ? { para: [], canal: d.id } : { para: [d.id], canal: null });
    const lote = writeBatch(db);
    const conversa = doc(db, ...this.lugar(d));
    if (d.tipo === 'canal') lote.set(conversa, entrada(canalEntrada, { ultimaDe: uid, ultimaEm: serverTimestamp() }));
    else {
      const ultima = t || (ehImagem(anexos[0]) ? 'Imagem' : anexos[0].nome);
      lote.set(conversa, entrada(conversaEntrada, { pessoas: conversa.id.split('_'), ultima: ultima.slice(0, 120), ultimaDe: uid, ultimaEm: serverTimestamp(), lidoEm: { [uid]: serverTimestamp() } }), { merge: true });
    }
    lote.set(doc(collection(conversa, 'falas')), entrada(falaEntrada, { de: uid, texto: t, criadoEm: serverTimestamp(), ...(anexos.length ? { anexos } : {}) }));
    try { await lote.commit(); } catch (e) { await this.arquivos.descartar(anexos); throw e; }
  }

  async marcarLido(d: Destino): Promise<void> {
    const uid = this.auth.eu()!.uid;
    if (d.tipo === 'canal') await setDoc(doc(db, 'leituras', uid), { [d.id]: serverTimestamp() }, { merge: true });
    else await updateDoc(doc(db, ...this.lugar(d)), { [`lidoEm.${uid}`]: serverTimestamp() });
  }
}
