import { Injectable, inject } from '@angular/core';
import { addDoc, collection, deleteDoc, doc, getDocs, orderBy, query, where } from 'firebase/firestore';
import { dayKey } from '../regras/datas';
import { AuthService } from './auth.service';
import { ComunidadeService } from './comunidade.service';
import { Aviso } from './erros';
import { ExcelenteService } from './excelente.service';
import { db, exigirConexao } from './firebase';

/** Notícia de um próximo evento, no banner da Comunidade. Sai sozinha depois do último dia. */
export interface Noticia {
  id: string;
  titulo: string;
  data: string; // AAAA-MM-DD
  dataFim: string;
  local: string;
  texto: string;
  /** Id em fotos/, ou null quando não há poster */
  foto: string | null;
  uid: string;
  criadoEm: string;
  /** Poster que já vem com o site (pasta public) */
  arquivo?: string;
}

/** Notícias que já vêm com o site. O período é o do calendário do campo (edição Ômega). */
const FIXAS: Noticia[] = [{
  id: 'campori-dsa-2027', titulo: 'Campori DSA 2027 – Sempre Desbravador', data: '2027-01-12', dataFim: '2027-01-17',
  local: 'Parque do Peão, Barretos (SP)', texto: 'VI Campori Sul-Americano de Desbravadores, edição Ômega.',
  foto: null, uid: '', criadoEm: '', arquivo: 'noticias/campori-dsa-2027.jpg',
}];

@Injectable({ providedIn: 'root' })
export class NoticiasService {
  private auth = inject(AuthService);
  private fotos = inject(ExcelenteService);
  private comunidade = inject(ComunidadeService);

  readonly fixas = () => FIXAS.filter((n) => n.dataFim >= dayKey(new Date()));

  /** Do evento mais próximo para o mais distante. */
  async listar(): Promise<Noticia[]> {
    const r = await getDocs(query(collection(db, 'noticias'), where('dataFim', '>=', dayKey(new Date())), orderBy('dataFim')));
    return [...this.fixas(), ...r.docs.map((d) => ({ ...(d.data() as Omit<Noticia, 'id'>), id: d.id }))].sort((a, b) => a.data.localeCompare(b.data));
  }

  async publicar(n: Pick<Noticia, 'titulo' | 'data' | 'dataFim' | 'local' | 'texto'>, poster: File | null): Promise<void> {
    const fim = n.dataFim || n.data;
    if (!n.titulo.trim()) throw new Aviso('Escreva o nome do evento.');
    if (!/^20\d{2}-\d{2}-\d{2}$/.test(n.data)) throw new Aviso('Escolha a data do evento.');
    if (fim < n.data) throw new Aviso('O último dia precisa ser depois do primeiro.');
    if (fim < dayKey(new Date())) throw new Aviso('Esse evento já passou.');
    exigirConexao();
    const foto = poster ? await this.fotos.enviarFoto(poster) : null;
    try {
      await addDoc(collection(db, 'noticias'), {
        titulo: n.titulo.trim(), data: n.data, dataFim: fim, local: n.local.trim(), texto: n.texto.trim(), foto, uid: this.auth.eu()!.uid, criadoEm: new Date().toISOString(),
      } satisfies Omit<Noticia, 'id'>);
    } catch (e) {
      if (foto) await this.comunidade.descartarFotos([foto]);
      throw e;
    }
  }

  async apagar(n: Noticia): Promise<void> {
    exigirConexao();
    await deleteDoc(doc(db, 'noticias', n.id));
    if (n.foto && n.uid === this.auth.eu()!.uid) await this.comunidade.descartarFotos([n.foto]);
  }
}
