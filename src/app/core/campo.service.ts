import { Injectable } from '@angular/core';
import { collection, getCountFromServer, getDocs, query, where } from 'firebase/firestore';
import { environment } from '../../environments/environment';
import { summarize } from '../regras/excelente';
import type { Postagem } from './excelente.service';
import { db } from './firebase';
import { lerLista } from './esquemas/base';
import { postagem, progresso } from './esquemas/dados';
import { Contato } from './models';

/** Números de quem coordena uma região */
export interface ResumoRegional {
  /** Visitas do ano: o maior entre a Comunidade ("Já visitei") e o Cartão Excelente com visto. Somar contaria a mesma visita duas vezes. */
  feitas: number;
  comunidade: number;
  cartao: number;
  pontos: number;
  nivel: string;
}
export type Relato = Pick<Postagem, 'uid' | 'nome' | 'visita'>;

const INICIO = `${environment.ano}-01-01`, FIM = `${environment.ano}-12-31`;
const relatos = () => [where('visita.momento', '==', 'relato'), where('visita.data', '>=', INICIO), where('visita.data', '<=', FIM)];
const VALE = 300_000;

/** Visitas e pontos para o mapa do campo. Guardados por alguns minutos para economizar leituras da cota gratuita. */
@Injectable({ providedIn: 'root' })
export class CampoService {
  private cache = new Map<string, { quando: number; dados: Promise<unknown> }>();

  /** Por uid do regional. Contar no servidor custa uma leitura por pessoa, e não uma por visita. */
  resumo(regionais: Contato[]): Promise<Record<string, ResumoRegional>> {
    return this.guardar(`resumo|${regionais.map((c) => c.uid).join()}`, async () => {
      const [prog, ...contas] = await Promise.all([
        getDocs(collection(db, 'progresso')),
        ...regionais.map((c) => getCountFromServer(query(collection(db, 'postagens'), where('uid', '==', c.uid), ...relatos()))),
      ]);
      const cartoes = new Map(lerLista(prog, progresso, { preparar: (d) => ({ registros: {}, vistos: {}, ...d }) }).map((p) => [p.id, p.registros]));
      return Object.fromEntries(regionais.map((c, i) => {
        const reg = cartoes.get(c.uid) ?? {};
        const s = summarize(reg);
        const comunidade = contas[i].data().count;
        const cartao = (Number(reg['2']?.['rodada1']) || 0) + (Number(reg['2']?.['rodada2']) || 0);
        return [c.uid, { feitas: Math.max(comunidade, cartao), comunidade, cartao, pontos: s.total, nivel: s.levelName }];
      }));
    });
  }

  /** Visitas já feitas na região no ano, por qualquer coordenador dela */
  visitas(regiao: string): Promise<Relato[]> {
    return this.guardar(`visitas|${regiao}`, async () =>
      lerLista(await getDocs(query(collection(db, 'postagens'), where('regiao', '==', regiao), ...relatos())), postagem));
  }

  esquecer(): void { this.cache.clear(); }

  private guardar<T>(chave: string, buscar: () => Promise<T>): Promise<T> {
    const g = this.cache.get(chave);
    if (g && Date.now() - g.quando < VALE) return g.dados as Promise<T>;
    const dados = buscar();
    this.cache.set(chave, { quando: Date.now(), dados });
    dados.catch(() => this.cache.delete(chave));
    return dados;
  }
}
