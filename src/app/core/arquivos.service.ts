import { Injectable, inject, signal } from '@angular/core';
import { Bytes, collection, deleteDoc, doc, getDoc, getDocs, query, setDoc, where } from 'firebase/firestore';
import { DOCUMENTOS, ErroAnexo, IMAGENS, LIMITE_ARQUIVO, TAMANHO_PARTE, reduzirFoto, tamanhoLegivel } from './anexos.service';
import { AuthService } from './auth.service';
import { db, exigirConexao } from './firebase';
import { Arquivo } from './models';

/** Imagens, PDF, Word e Excel. Vídeo e áudio ficam de fora: o plano gratuito tem 1 GiB para o site inteiro. */
const ACEITOS = [...IMAGENS, 'pdf', 'doc', 'docx', 'xls', 'xlsx'];
export const ACEITA_ARQUIVO = ACEITOS.map((e) => '.' + e).join(',');
export const MAX_ARQUIVOS = 5;
/** Tudo o que uma pessoa já enviou no chat e no e-mail. Apagar um arquivo enviado libera espaço. */
export const LIMITE_POR_PESSOA = 15 * 1024 * 1024;

/** Quem pode abrir: as pessoas de "para" ou quem está no canal. Quem enviou sempre pode. */
export interface Acesso { para: string[]; canal: string | null }

const extensao = (nome: string) => (nome.includes('.') ? nome.split('.').pop()!.toLowerCase() : '');
export const ehImagem = (a: { nome: string }) => IMAGENS.includes(extensao(a.nome));

/** As regras não conferem cada ficha dentro da mensagem: a malformada é ignorada, para não quebrar a tela. */
export const fichasCertas = (l: unknown): Arquivo[] => (Array.isArray(l) ? l : []).filter((a) =>
  typeof a?.id === 'string' && !!a.id && !a.id.includes('/') && typeof a.nome === 'string' && Number.isInteger(a.partes) && a.partes >= 1 && a.partes <= 8);

/** Confere antes de juntar à mensagem. As fotos são reduzidas no envio, então podem passar do limite aqui. */
export function conferirArquivos(novos: File[], jaTem: number): void {
  if (jaTem + novos.length > MAX_ARQUIVOS) throw new ErroAnexo(`Envie até ${MAX_ARQUIVOS} arquivos por vez.`);
  for (const f of novos) {
    if (!ACEITOS.includes(extensao(f.name))) throw new ErroAnexo(`“${f.name}”: envie imagem, PDF, Word ou Excel.`);
    if (!f.size) throw new ErroAnexo(`“${f.name}” está vazio.`);
    if (!ehImagem({ nome: f.name }) && f.size > LIMITE_ARQUIVO) throw new ErroAnexo(`“${f.name}” passa do limite de ${tamanhoLegivel(LIMITE_ARQUIVO)}.`);
  }
}

/** Arquivos do chat e do e-mail, guardados em partes no Firestore (ver anexos.service.ts). */
@Injectable({ providedIn: 'root' })
export class ArquivosService {
  private auth = inject(AuthService);
  /** Descobertos nesta visita, para a tela trocar o arquivo por um aviso */
  readonly apagados = signal<ReadonlySet<string>>(new Set());
  private abertos = new Map<string, Promise<string>>();

  /** Grava os arquivos e devolve as fichas, que vão dentro da mensagem. Se um falhar, apaga os que já foram. */
  async enviar(itens: (File | Arquivo)[], acesso: Acesso): Promise<Arquivo[]> {
    if (!itens.length) return [];
    exigirConexao();
    if (itens.length > MAX_ARQUIVOS) throw new ErroAnexo(`Envie até ${MAX_ARQUIVOS} arquivos por vez.`);
    const prontos = await Promise.all(itens.map((i) => this.preparar(i)));
    const usado = await this.usado();
    if (usado + prontos.reduce((s, p) => s + p.blob.size, 0) > LIMITE_POR_PESSOA) {
      throw new ErroAnexo(`Seu espaço de ${tamanhoLegivel(LIMITE_POR_PESSOA)} para arquivos acabou. Apague algum arquivo que você já enviou.`);
    }
    const feitos: Arquivo[] = [];
    try { for (const p of prontos) feitos.push(await this.gravar(p, acesso)); } catch (e) { await this.descartar(feitos); throw e; }
    return feitos;
  }

  /** Endereço temporário do conteúdo. Fica guardado até a pessoa sair, para não gastar outra leitura. */
  url(a: Arquivo): Promise<string> {
    let p = this.abertos.get(a.id);
    if (!p) {
      p = this.baixar(a).then((b) => URL.createObjectURL(b));
      this.abertos.set(a.id, p);
      p.catch(() => this.abertos.delete(a.id));
    }
    return p;
  }

  async salvar(a: Arquivo): Promise<void> {
    const link = document.createElement('a');
    link.href = await this.url(a);
    link.download = a.nome;
    link.click();
  }

  async apagar(a: Arquivo): Promise<void> {
    exigirConexao();
    await this.apagarPartes(a.id, a.partes);
    await deleteDoc(doc(db, 'arquivos', a.id));
    this.abertos.get(a.id)?.then((u) => URL.revokeObjectURL(u)).catch(() => undefined);
    this.abertos.delete(a.id);
    this.sumiu(a.id);
  }
  /** Mensagem que não saiu: os arquivos dela não servem para nada. */
  async descartar(l: Arquivo[]): Promise<void> {
    await Promise.all(l.map((a) => this.apagar(a))).catch((e) => console.error('Arquivo não apagado.', e));
  }

  esquecer(): void {
    this.abertos.forEach((p) => p.then((u) => URL.revokeObjectURL(u)).catch(() => undefined));
    this.abertos.clear();
  }

  private async usado(): Promise<number> {
    const r = await getDocs(query(collection(db, 'arquivos'), where('uid', '==', this.auth.eu()!.uid)));
    return r.docs.reduce((s, d) => s + (d.data()['tamanho'] as number), 0);
  }

  private async preparar(i: File | Arquivo): Promise<{ blob: Blob; nome: string; tipo: string }> {
    if (!(i instanceof File)) return { blob: await this.baixar(i), nome: i.nome, tipo: tipoDe(i.nome) };
    conferirArquivos([i], 0);
    const nome = i.name.slice(-150);
    if (ehImagem({ nome })) {
      const blob = await reduzirFoto(i);
      return { blob, nome: nome.replace(/\.[^.]+$/, '') + '.jpg', tipo: 'image/jpeg' };
    }
    // Um vídeo com o nome trocado para .pdf não passa.
    const c = new Uint8Array(await i.slice(0, 1024).arrayBuffer());
    const comeca = (...b: number[]) => b.every((x, n) => c[n] === x);
    const pdf = String.fromCharCode(...c).includes('%PDF-');
    const certo = extensao(nome) === 'pdf' ? pdf : comeca(0x50, 0x4b) || comeca(0xd0, 0xcf, 0x11, 0xe0);
    if (!certo) throw new ErroAnexo(`“${i.name}” não parece ser um arquivo ${extensao(nome) === 'pdf' ? 'PDF' : 'do Word ou do Excel'}.`);
    return { blob: i, nome, tipo: tipoDe(nome) };
  }

  private async gravar({ blob, nome, tipo }: { blob: Blob; nome: string; tipo: string }, acesso: Acesso): Promise<Arquivo> {
    if (blob.size > LIMITE_ARQUIVO) throw new ErroAnexo(`“${nome}” passa do limite de ${tamanhoLegivel(LIMITE_ARQUIVO)}.`);
    const uid = this.auth.eu()!.uid;
    const dados = new Uint8Array(await blob.arrayBuffer());
    const a: Arquivo = { id: doc(collection(db, 'arquivos')).id, nome, tipo, tamanho: blob.size, partes: Math.ceil(dados.length / TAMANHO_PARTE) };
    try {
      for (let n = 0; n < a.partes; n++) {
        await setDoc(this.parte(a.id, n), { uid, ...acesso, dados: Bytes.fromUint8Array(dados.slice(n * TAMANHO_PARTE, (n + 1) * TAMANHO_PARTE)) });
      }
      const { id, ...ficha } = a;
      await setDoc(doc(db, 'arquivos', id), { ...ficha, uid, ...acesso, criadoEm: new Date().toISOString() });
      return a;
    } catch (e) {
      await this.apagarPartes(a.id, a.partes).catch(() => undefined);
      throw e;
    }
  }

  private async baixar(a: Arquivo): Promise<Blob> {
    const ds = await Promise.all(Array.from({ length: a.partes }, (_, n) => getDoc(this.parte(a.id, n))));
    if (ds.some((d) => !d.exists())) {
      this.sumiu(a.id);
      throw new ErroAnexo(`“${a.nome}” foi apagado por quem enviou.`);
    }
    // O tipo vem da extensão, nunca do que está gravado: um arquivo não abre como página do site.
    return new Blob(ds.map((d) => (d.data()!['dados'] as Bytes).toUint8Array()), { type: tipoDe(a.nome) });
  }
  private sumiu(id: string) { this.apagados.update((s) => new Set([...s, id])); }
  private parte(id: string, n: number) { return doc(db, 'arquivos', id, 'partes', String(n)); }
  private async apagarPartes(id: string, total: number) { await Promise.all(Array.from({ length: total }, (_, n) => deleteDoc(this.parte(id, n)))); }
}

const tipoDe = (nome: string) => (ehImagem({ nome }) ? 'image/jpeg' : DOCUMENTOS[extensao(nome)] ?? 'application/octet-stream');
