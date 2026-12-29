import { Injectable } from '@angular/core';
import { collection, getDocs } from 'firebase/firestore';
import { db } from './firebase';
import { cargoDe, euDe } from './escopo';
import { lerLista } from './esquemas/base';
import { clube, contato } from './esquemas/dados';
import { Clube, Contato, Perfil } from './models';

export const estaAtivo = (p: Perfil) => (p.status ?? 'ativo') === 'ativo';

/** O documento de contatos/{uid}: tem que bater com o perfil (conferido no firestore.rules). */
export function contatoDoPerfil(p: Perfil): Omit<Contato, 'uid'> {
  const { regiao, distritoId, clubeId } = euDe(p);
  return { nome: p.nome, cargo: cargoDe(p), regiao, distritoId, clubeId, ativo: estaAtivo(p) };
}

/** Pessoas e clubes do campo. Guardados por alguns minutos para economizar leituras da cota gratuita. */
@Injectable({ providedIn: 'root' })
export class ContatosService {
  private pessoas?: { quando: number; dados: Promise<Contato[]> };
  private lista?: { quando: number; dados: Promise<Clube[]> };

  listar(): Promise<Contato[]> {
    if (!this.pessoas || Date.now() - this.pessoas.quando > 300_000) {
      const dados = getDocs(collection(db, 'contatos')).then((r) =>
        lerLista(r, contato).map(({ id, ...c }) => ({ ...c, uid: id })).sort((a, b) => a.nome.localeCompare(b.nome)));
      this.pessoas = { quando: Date.now(), dados };
      dados.catch(() => (this.pessoas = undefined));
    }
    return this.pessoas.dados;
  }

  clubes(): Promise<Clube[]> {
    if (!this.lista || Date.now() - this.lista.quando > 300_000) {
      const dados = getDocs(collection(db, 'clubes')).then((r) =>
        lerLista(r, clube).sort((a, b) => a.nome.localeCompare(b.nome)));
      this.lista = { quando: Date.now(), dados };
      dados.catch(() => (this.lista = undefined));
    }
    return this.lista.dados;
  }

  esquecer(): void {
    this.pessoas = this.lista = undefined;
  }
}
