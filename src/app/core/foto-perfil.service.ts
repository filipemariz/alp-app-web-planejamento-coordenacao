import { Injectable, inject, signal } from '@angular/core';
import { Bytes, deleteDoc, doc, getDoc, setDoc } from 'firebase/firestore';
import { AuthService } from './auth.service';
import { Aviso } from './erros';
import { entrada, lerDoc } from './esquemas/base';
import { fotoPerfilEntrada, parte } from './esquemas/dados';
import { db, exigirConexao } from './firebase';

/** Lado da foto guardada, em pixels. Pequena de propósito: aparece em todo o site e conta na cota gratuita. */
const LADO = 256;

/** Fotos de perfil. Cada uma é lida uma vez por visita ao site. */
@Injectable({ providedIn: 'root' })
export class FotoPerfilService {
  private auth = inject(AuthService);
  /** Endereço temporário da foto de cada pessoa já carregada */
  private urls = signal<Record<string, string>>({});
  private pedidas = new Set<string>();
  /** Muda ao sair, para uma leitura atrasada não entrar na visita seguinte */
  private visita = 0;

  url(uid: string): string | undefined { return this.urls()[uid]; }

  async pedir(uid: string): Promise<void> {
    if (!uid || this.pedidas.has(uid)) return;
    this.pedidas.add(uid);
    const v = this.visita;
    try {
      const d = await getDoc(doc(db, 'fotosPerfil', uid));
      // Se a pessoa trocou a foto durante a leitura, vale a nova.
      if (d.exists() && v === this.visita && !this.url(uid)) this.por(uid, new Blob([lerDoc(d, parte)!.dados.toUint8Array()], { type: 'image/jpeg' }));
    } catch (e) {
      // Sem a foto, fica a inicial do nome.
      console.error('Foto de perfil não carregada.', e);
      if (v === this.visita) this.pedidas.delete(uid);
    }
  }

  async salvar(f: File): Promise<void> {
    exigirConexao();
    const uid = this.auth.eu()!.uid;
    const blob = await recortar(f);
    await setDoc(doc(db, 'fotosPerfil', uid), entrada(fotoPerfilEntrada, { dados: Bytes.fromUint8Array(new Uint8Array(await blob.arrayBuffer())), em: new Date().toISOString() }));
    this.pedidas.add(uid);
    this.por(uid, blob);
  }

  /** A própria pessoa ou o administrador */
  async remover(uid: string): Promise<void> {
    exigirConexao();
    await deleteDoc(doc(db, 'fotosPerfil', uid));
    this.por(uid, null);
  }

  esquecer(): void {
    this.visita++;
    this.pedidas.clear();
    Object.values(this.urls()).forEach((u) => URL.revokeObjectURL(u));
    this.urls.set({});
  }

  private por(uid: string, blob: Blob | null): void {
    const velha = this.url(uid);
    this.urls.update(({ [uid]: _, ...resto }) => (blob ? { ...resto, [uid]: URL.createObjectURL(blob) } : resto));
    if (velha) URL.revokeObjectURL(velha);
  }
}

/** Corta o quadrado do meio e reduz. Também remove a localização gravada pelo celular. */
async function recortar(f: File): Promise<Blob> {
  let img: ImageBitmap;
  try {
    img = await createImageBitmap(f, { imageOrientation: 'from-image' });
  } catch {
    throw new Aviso('Não foi possível abrir esta foto. Tente em formato JPG ou PNG.');
  }
  const lado = Math.min(img.width, img.height);
  const tela = document.createElement('canvas');
  tela.width = tela.height = LADO;
  const ctx = tela.getContext('2d')!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, LADO, LADO);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, (img.width - lado) / 2, (img.height - lado) / 2, lado, lado, 0, 0, LADO, LADO);
  img.close();
  const blob = await new Promise<Blob | null>((ok) => tela.toBlob(ok, 'image/jpeg', 0.85));
  if (!blob) throw new Aviso('Não foi possível preparar esta foto. Tente outra.');
  return blob;
}
