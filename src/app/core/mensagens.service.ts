import { Injectable, inject, signal } from '@angular/core';
import { addDoc, arrayRemove, arrayUnion, collection, deleteDoc, doc, getDocs, limit, orderBy, query, setDoc, startAfter, where, writeBatch } from 'firebase/firestore';
import { ArquivosService } from './arquivos.service';
import { AuthService } from './auth.service';
import { ContatosService } from './contatos.service';
import { Aviso } from './erros';
import { mesmaLinha } from './escopo';
import { db, exigirConexao } from './firebase';
import { entrada, formulario, lerLista } from './esquemas/base';
import { comFichas, mensagem, mensagemEntrada, rascunho, rascunhoEntrada } from './esquemas/dados';
import { emailForm } from './esquemas/formularios';
import { Arquivo, Mensagem, Rascunho, TipoMensagem } from './models';
import { Marca, naEntrada, naoLida } from '../regras/conversas';

/** Mensagens trazidas por vez */
export const PAGINA = 50;

@Injectable({ providedIn: 'root' })
export class MensagensService {
  private auth = inject(AuthService);
  private contatos = inject(ContatosService);
  private arquivos = inject(ArquivosService);
  /** Mostrado no menu */
  readonly naoLidas = signal(0);
  readonly rascunhos = signal<Rascunho[]>([]);

  /** Da mais nova para a mais antiga. "antesDe" (criadoEm) busca a página seguinte. */
  async listar(caixa: 'entrada' | 'enviadas', antesDe?: string): Promise<Mensagem[]> {
    const uid = this.auth.eu()!.uid;
    const filtro = caixa === 'entrada' ? where('para', 'array-contains', uid) : where('de', '==', uid);
    const r = await getDocs(query(collection(db, 'mensagens'), filtro, orderBy('criadoEm', 'desc'), ...(antesDe ? [startAfter(antesDe)] : []), limit(PAGINA)));
    const lista = lerLista(r, mensagem, { preparar: comFichas });
    if (caixa === 'entrada' && !antesDe) this.contar(lista);
    return lista;
  }

  /** Atualiza o número do menu */
  contar(lista: Mensagem[]): void {
    const uid = this.auth.eu()!.uid;
    this.naoLidas.set(lista.filter((m) => naEntrada(m, uid) && naoLida(m, uid)).length);
  }

  /** "novos": arquivos do aparelho. "anexos": os do e-mail encaminhado, copiados para quem vai receber poder abrir. */
  async escrever({ para, assunto, corpo, conversa, respondeA, anexos = [] }: Pick<Rascunho, 'para' | 'assunto' | 'corpo' | 'conversa' | 'respondeA' | 'anexos'>, novos: File[] = []): Promise<void> {
    const eu = this.auth.eu()!;
    formulario(emailForm, { para, assunto, corpo, arquivos: novos.length + anexos.length });
    const pessoas = await this.contatos.listar();
    if (!para.every((u) => pessoas.some((c) => c.uid === u && c.ativo && (u === respondeA || mesmaLinha(eu, c))))) {
      throw new Aviso('Você só pode escrever para a sua linha de coordenação.');
    }
    exigirConexao();
    const enviados = await this.arquivos.enviar([...anexos, ...novos], { para, canal: null });
    try {
      await this.gravar(para, assunto.trim(), corpo.trim(), eu.cargo === 'geral' && !conversa ? 'aviso' : 'mensagem', conversa, enviados);
    } catch (e) { await this.arquivos.descartar(enviados); throw e; }
  }

  /** Aviso automático. Se falhar, não desfaz a ação que o gerou. */
  async avisar(para: (string | null | undefined)[], assunto: string, corpo: string, tipo: TipoMensagem): Promise<void> {
    const eu = this.auth.eu()!;
    const uids = [...new Set(para.filter((u): u is string => !!u && u !== eu.uid))];
    if (!uids.length) return;
    // Só a coordenação geral manda "aviso" (conferido no firestore.rules).
    const t = tipo === 'aviso' && eu.cargo !== 'geral' ? 'mensagem' : tipo;
    await this.gravar(uids, assunto.slice(0, 250), corpo.slice(0, 6000), t).catch((e) => console.error('Aviso não enviado.', e));
  }

  /** Põe ou tira a minha marca (lida, estrela, arquivada, lixeira) de várias mensagens. */
  async marcar(ids: string[], marca: Marca, por: boolean): Promise<void> {
    exigirConexao();
    const uid = this.auth.eu()!.uid;
    for (let i = 0; i < ids.length; i += 100) {
      const lote = writeBatch(db);
      for (const id of ids.slice(i, i + 100)) lote.update(doc(db, 'mensagens', id), { [marca]: por ? arrayUnion(uid) : arrayRemove(uid) });
      await lote.commit();
    }
  }

  async carregarRascunhos(): Promise<void> {
    this.rascunhos.set([]);
    const r = await getDocs(query(collection(db, 'rascunhos'), where('uid', '==', this.auth.eu()!.uid)));
    this.rascunhos.set(lerLista(r, rascunho, { preparar: comFichas }).sort((a, b) => b.atualizadoEm.localeCompare(a.atualizadoEm)));
  }
  /** Devolve o id, para as próximas gravações irem no mesmo documento. */
  async salvarRascunho(r: Rascunho): Promise<string> {
    exigirConexao();
    const ref = r.id ? doc(db, 'rascunhos', r.id) : doc(collection(db, 'rascunhos'));
    const { id: _, ...dados } = { ...r, uid: this.auth.eu()!.uid, atualizadoEm: new Date().toISOString() };
    await setDoc(ref, entrada(rascunhoEntrada, dados));
    this.rascunhos.update((l) => [{ ...dados, id: ref.id }, ...l.filter((x) => x.id !== ref.id)]);
    return ref.id;
  }
  async apagarRascunho(id: string): Promise<void> {
    await deleteDoc(doc(db, 'rascunhos', id));
    this.rascunhos.update((l) => l.filter((x) => x.id !== id));
  }

  private async gravar(para: string[], assunto: string, corpo: string, tipo: TipoMensagem, conversa: string | null = null, anexos: Arquivo[] = []): Promise<void> {
    const eu = this.auth.eu()!;
    await addDoc(collection(db, 'mensagens'), entrada(mensagemEntrada, { de: eu.uid, deNome: eu.nome, para, assunto, corpo, tipo, lidoPor: [], criadoEm: new Date().toISOString(), ...(conversa ? { conversa } : {}), ...(anexos.length ? { anexos } : {}) }));
  }
}
