import { Injectable } from '@angular/core';
import { collection, doc, getDoc, getDocs, query, setDoc, where } from 'firebase/firestore';
import { db, exigirConexao } from './firebase';
import { entrada, lerDoc, lerLista } from './esquemas/base';
import { evento, perfil, plano as esquemaPlano, planoEntrada, prepararEvento } from './esquemas/dados';
import { Evento, MetaDistrito, Perfil, Plano, acaoVazia, planoVazio } from './models';

@Injectable({ providedIn: 'root' })
export class PlanoService {
  async carregar(uid: string): Promise<Plano> {
    const d = await getDoc(doc(db, 'planos', uid));
    return lerDoc(d, esquemaPlano, { preparar: mesclar }) ?? planoVazio();
  }

  async salvar(uid: string, plano: Plano): Promise<void> {
    exigirConexao();
    await setDoc(doc(db, 'planos', uid), entrada(planoEntrada, { ...plano }, true));
  }

  async listarEventos(uid: string): Promise<Evento[]> {
    const r = await getDocs(query(collection(db, 'eventos'), where('uid', '==', uid)));
    return this.ordenar(lerLista(r, evento, { preparar: prepararEvento }).filter((e) => e.status !== 'cancelado' && e.status !== 'recusado'));
  }

  // ---------- Administrador (coordenação geral) ----------
  async carregarPerfil(uid: string): Promise<Perfil | null> {
    const d = await getDoc(doc(db, 'users', uid));
    const p = lerDoc(d, perfil);
    return p && { ...p, uid };
  }

  async temPlano(uid: string): Promise<boolean> {
    return (await getDoc(doc(db, 'planos', uid))).exists();
  }

  async listarPerfis(): Promise<Perfil[]> {
    const r = await getDocs(collection(db, 'users'));
    return lerLista(r, perfil).map(({ id, ...p }) => ({ ...p, uid: id }));
  }

  async listarPlanos(): Promise<Record<string, Plano>> {
    const r = await getDocs(collection(db, 'planos'));
    return Object.fromEntries(lerLista(r, esquemaPlano, { preparar: mesclar }).map(({ id, ...p }) => [id, p]));
  }

  async listarTodosEventos(): Promise<Evento[]> {
    const r = await getDocs(collection(db, 'eventos'));
    return this.ordenar(lerLista(r, evento, { preparar: prepararEvento }).filter((e) => e.status !== 'cancelado' && e.status !== 'recusado'));
  }

  private ordenar(evs: Evento[]): Evento[] {
    return evs.sort((a, b) => a.data.localeCompare(b.data) || a.titulo.localeCompare(b.titulo));
  }
}

/** Completa planos antigos, que não têm todos os campos, antes de conferir. */
function mesclar(d: Partial<Plano>): Plano {
  const base = planoVazio();
  return {
    ...base,
    ...d,
    swot: { ...base.swot, ...(d.swot ?? {}) },
    compromisso: { ...base.compromisso, ...(d.compromisso ?? {}) },
    prioridades: d.prioridades?.length ? d.prioridades : base.prioridades,
    acoes: d.acoes?.length ? (Array.isArray(d.acoes) ? d.acoes.map((a) => ({ ...acaoVazia(), ...a })) : d.acoes) : base.acoes,
    metas: Object.fromEntries(Object.entries((d.metas ?? {}) as Record<string, Partial<MetaDistrito>>).map(([k, m]) => [k, { meta: '', junho: '', dezembro: '', ...m }])),
    etapasConcluidas: d.etapasConcluidas ?? [],
  };
}
