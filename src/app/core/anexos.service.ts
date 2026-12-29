import { Injectable } from '@angular/core';
import { Bytes, collection, deleteDoc, doc, getDoc, getDocs, query, setDoc, where } from 'firebase/firestore';
import { db, exigirConexao } from './firebase';
import { Aviso } from './erros';
import { entrada, lerDoc, lerLista } from './esquemas/base';
import { anexo, anexoEntrada, parte, parteEntrada } from './esquemas/dados';
import { Anexo } from './models';

/**
 * Anexos gratuitos: o arquivo é dividido em partes e guardado no próprio Firestore,
 * porque o Cloud Storage do Firebase exige um plano com cobrança ativada.
 * O plano gratuito tem 1 GiB para o banco inteiro; por isso existem os limites abaixo.
 */
export const LIMITE_ARQUIVO = 5 * 1024 * 1024;
export const LIMITE_POR_COORDENADOR = 15 * 1024 * 1024;
export const TAMANHO_PARTE = 700 * 1024; // um documento do Firestore aceita no máximo 1 MiB
const LADO_MAXIMO = 1600;

/** Extensão → tipo. Só o que está aqui pode ser enviado (o tipo informado pelo navegador é ignorado). */
export const DOCUMENTOS: Record<string, string> = {
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
};
export const IMAGENS = ['jpg', 'jpeg', 'png', 'webp', 'heic', 'heif'];
export const ACEITA = [...IMAGENS, ...Object.keys(DOCUMENTOS)].map((e) => '.' + e).join(',');

/** Erro com mensagem pronta para mostrar na tela */
export class ErroAnexo extends Aviso {}

export function tamanhoLegivel(b: number): string {
  return b < 1024 * 1024 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1024 / 1024).toFixed(1).replace('.', ',')} MB`;
}

@Injectable({ providedIn: 'root' })
export class AnexosService {
  /** Sem `ref`, traz todos os anexos do coordenador. */
  async listar(uid: string, ref?: string): Promise<Anexo[]> {
    const filtros = [where('uid', '==', uid), ...(ref ? [where('ref', '==', ref)] : [])];
    const r = await getDocs(query(collection(db, 'anexos'), ...filtros));
    return lerLista(r, anexo)
      .sort((a, b) => b.criadoEm.localeCompare(a.criadoEm));
  }

  async enviar(arquivo: File, uid: string, ref: string, origem: string): Promise<void> {
    exigirConexao();
    const { blob, nome, tipo } = await this.preparar(arquivo);
    if (!blob.size) throw new ErroAnexo(`“${arquivo.name}” está vazio.`);
    if (blob.size > LIMITE_ARQUIVO) throw new ErroAnexo(`“${arquivo.name}” passa do limite de ${tamanhoLegivel(LIMITE_ARQUIVO)}.`);
    const usado = (await this.listar(uid)).reduce((s, a) => s + a.tamanho, 0);
    if (usado + blob.size > LIMITE_POR_COORDENADOR) {
      throw new ErroAnexo(`Seu espaço de ${tamanhoLegivel(LIMITE_POR_COORDENADOR)} acabou. Exclua algum arquivo antes de enviar outro.`);
    }

    const dados = new Uint8Array(await blob.arrayBuffer());
    const partes = Math.ceil(dados.length / TAMANHO_PARTE);
    const id = doc(collection(db, 'anexos')).id;
    let gravadas = 0;
    try {
      for (; gravadas < partes; gravadas++) {
        const inicio = gravadas * TAMANHO_PARTE;
        await setDoc(this.parte(id, gravadas), entrada(parteEntrada, { uid, dados: Bytes.fromUint8Array(dados.slice(inicio, inicio + TAMANHO_PARTE)) }));
      }
      // A ficha vem por último: envio interrompido nunca aparece na lista.
      const ficha: Omit<Anexo, 'id'> = { uid, ref, origem: origem.slice(0, 200), nome, tipo, tamanho: blob.size, partes, criadoEm: new Date().toISOString() };
      await setDoc(doc(db, 'anexos', id), entrada(anexoEntrada, ficha));
    } catch (e) {
      await this.apagarPartes(id, gravadas).catch(() => undefined);
      throw e;
    }
  }

  async baixar(a: Anexo): Promise<Blob> {
    const docs = await Promise.all(Array.from({ length: a.partes }, (_, n) => getDoc(this.parte(a.id, n))));
    const partes = docs.map((d) => lerDoc(d, parte));
    if (partes.some((p) => !p)) throw new ErroAnexo('Este arquivo está incompleto. Envie-o de novo.');
    return new Blob(partes.map((p) => p!.dados.toUint8Array()), { type: a.tipo });
  }

  async excluir(a: Anexo): Promise<void> {
    exigirConexao();
    // Partes primeiro: se falhar no meio, a ficha continua na lista e dá para tentar de novo.
    await this.apagarPartes(a.id, a.partes);
    await deleteDoc(doc(db, 'anexos', a.id));
  }

  async excluirDe(uid: string, ref: string): Promise<void> {
    for (const a of await this.listar(uid, ref)) await this.excluir(a);
  }

  private parte(id: string, n: number) {
    return doc(db, 'anexos', id, 'partes', String(n));
  }

  private async apagarPartes(id: string, total: number): Promise<void> {
    await Promise.all(Array.from({ length: total }, (_, n) => deleteDoc(this.parte(id, n))));
  }

  private async preparar(f: File): Promise<{ blob: Blob; nome: string; tipo: string }> {
    const ext = f.name.split('.').pop()?.toLowerCase() ?? '';
    const nome = f.name.slice(-150);
    if (DOCUMENTOS[ext]) return { blob: f, nome, tipo: DOCUMENTOS[ext] };
    if (!IMAGENS.includes(ext)) throw new ErroAnexo(`“${f.name}”: envie foto, PDF, Word, Excel ou PowerPoint.`);
    return { blob: await reduzirFoto(f), nome: nome.replace(/\.[^.]+$/, '') + '.jpg', tipo: 'image/jpeg' };
  }
}

/** Reduz a foto para caber no plano gratuito. Também remove a localização gravada pelo celular. */
export async function reduzirFoto(f: File, lado = LADO_MAXIMO, qualidade = 0.8): Promise<Blob> {
  let img: ImageBitmap;
  try {
    img = await createImageBitmap(f, { imageOrientation: 'from-image' });
  } catch {
    throw new ErroAnexo(`Não foi possível abrir a foto “${f.name}”. Tente em formato JPG ou PNG.`);
  }
  const escala = Math.min(1, lado / Math.max(img.width, img.height));
  const tela = document.createElement('canvas');
  tela.width = Math.max(1, Math.round(img.width * escala));
  tela.height = Math.max(1, Math.round(img.height * escala));
  const ctx = tela.getContext('2d')!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, tela.width, tela.height);
  ctx.drawImage(img, 0, 0, tela.width, tela.height);
  img.close();
  const blob = await new Promise<Blob | null>((ok) => tela.toBlob(ok, 'image/jpeg', qualidade));
  if (!blob) throw new ErroAnexo(`Não foi possível preparar a foto “${f.name}”.`);
  return blob;
}
