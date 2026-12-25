import { Injectable, inject } from '@angular/core';
import { addDoc, collection, deleteDoc, doc, getDoc, getDocs, limit, orderBy, query, startAfter, where } from 'firebase/firestore';
import { dayKey } from '../regras/datas';
import { AuthService } from './auth.service';
import { CampoService } from './campo.service';
import { ContatosService } from './contatos.service';
import { Aviso } from './erros';
import { MAX_FOTOS, Postagem, Visita } from './excelente.service';
import { db, exigirConexao } from './firebase';
import { Clube, Evento } from './models';
import { PlanoService } from './plano.service';

/** Postagens por vez: poucas, porque cada foto conta na cota gratuita de leituras. */
export const PAGINA_FEED = 10;

/** Feed único: Coordenador Excelente e visitas ficam na mesma coleção. Curtir e comentar estão no ExcelenteService. */
@Injectable({ providedIn: 'root' })
export class ComunidadeService {
  private auth = inject(AuthService);
  private contatos = inject(ContatosService);
  private planos = inject(PlanoService);
  private campo = inject(CampoService);

  /** Da mais nova para a mais antiga. "antesDe" (criadoEm) busca a página seguinte. */
  async feed(antesDe?: string): Promise<Postagem[]> {
    const r = await getDocs(query(collection(db, 'postagens'), orderBy('criadoEm', 'desc'), ...(antesDe ? [startAfter(antesDe)] : []), limit(PAGINA_FEED)));
    return r.docs.map((d) => ({ ...(d.data() as Omit<Postagem, 'id'>), id: d.id }));
  }

  async abrir(id: string): Promise<Postagem | null> {
    const d = await getDoc(doc(db, 'postagens', id));
    return d.exists() ? { ...(d.data() as Omit<Postagem, 'id'>), id } : null;
  }

  /** Visitas agendadas de hoje em diante, da mais próxima para a mais distante. */
  async proximas(): Promise<Postagem[]> {
    const r = await getDocs(query(collection(db, 'postagens'), where('visita.data', '>=', dayKey(new Date())), orderBy('visita.data'), limit(20)));
    return r.docs.map((d) => ({ ...(d.data() as Omit<Postagem, 'id'>), id: d.id })).filter((p) => p.visita?.momento === 'agenda');
  }

  /** Clubes sugeridos no formulário: os da minha região ou do meu distrito. */
  async meusClubes(): Promise<Clube[]> {
    const eu = this.auth.eu()!;
    const l = await this.contatos.clubes();
    return eu.cargo === 'geral' ? l : l.filter((c) => (eu.cargo === 'regional' ? c.regiao === eu.regiao : c.distritoId === eu.distritoId));
  }

  /** Reuniões e visitas do meu calendário, para aproveitar os dados na postagem. */
  async minhasVisitas(): Promise<Evento[]> {
    return (await this.planos.listarEventos(this.auth.eu()!.uid)).filter((e) => e.categoria === 'reuniao' && e.status !== 'cancelado' && e.status !== 'recusado');
  }

  async publicarVisita(v: Visita, fotos: string[], legenda: string): Promise<void> {
    const eu = this.auth.eu()!;
    conferirVisita(v);
    exigirConexao();
    await addDoc(collection(db, 'postagens'), {
      reqId: 0, uid: eu.uid, nome: eu.nome, regiao: eu.regiao, lugar: this.auth.perfil()!.distrito,
      visita: { momento: v.momento, clube: v.clube.trim(), data: v.data, hora: v.hora, local: v.local.trim() },
      legenda: legenda.trim(), fotos: fotos.slice(0, MAX_FOTOS), valores: {}, status: 'publicada', pontos: 0,
      curtidas: [], comentarios: 0, nota: null, validadoPor: null, validadoEm: null, criadoEm: new Date().toISOString(),
    } satisfies Omit<Postagem, 'id'>);
    this.campo.esquecer();
  }

  async apagar(p: Postagem): Promise<void> {
    exigirConexao();
    await deleteDoc(doc(db, 'postagens', p.id));
    this.campo.esquecer();
    // Cada um só apaga as próprias fotos. Se falhar, sobra um arquivo sem uso, que não aparece em lugar nenhum.
    if (p.uid === this.auth.eu()!.uid) await this.descartarFotos(p.fotos);
  }

  async descartarFotos(ids: string[]): Promise<void> {
    await Promise.all(ids.map((id) => deleteDoc(doc(db, 'fotos', id)))).catch((e) => console.error('Foto não apagada.', e));
  }
}

export function conferirVisita(v: Visita, hoje = dayKey(new Date())): void {
  if (v.clube.trim().length < 2) throw new Aviso('Informe o clube.');
  if (!/^20\d{2}-\d{2}-\d{2}$/.test(v.data)) throw new Aviso('Escolha a data da visita.');
  if (v.momento === 'agenda' && v.data < hoje) throw new Aviso('Essa data já passou. Marque “Já visitei” ou escolha outra data.');
  if (v.momento === 'relato' && v.data > hoje) throw new Aviso('Essa data ainda não chegou. Marque “Vou visitar” ou escolha outra data.');
}
