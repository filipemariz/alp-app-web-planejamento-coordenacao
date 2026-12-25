import { Injectable } from '@angular/core';
import { collection, doc, getDoc, getDocs, query, setDoc, where } from 'firebase/firestore';
import { db, exigirConexao } from './firebase';
import { Evento, Perfil, Plano, planoVazio } from './models';

@Injectable({ providedIn: 'root' })
export class PlanoService {
  async carregar(uid: string): Promise<Plano> {
    const d = await getDoc(doc(db, 'planos', uid));
    return this.mesclar((d.data() ?? {}) as Partial<Plano>);
  }

  async salvar(uid: string, plano: Plano): Promise<void> {
    exigirConexao();
    await setDoc(doc(db, 'planos', uid), { ...plano });
  }

  async listarEventos(uid: string): Promise<Evento[]> {
    const r = await getDocs(query(collection(db, 'eventos'), where('uid', '==', uid)));
    return this.ordenar(r.docs.map((d) => ({ ...(d.data() as Evento), id: d.id })).filter((e) => e.status !== 'cancelado' && e.status !== 'recusado'));
  }

  // ---------- Administrador (coordenação geral) ----------
  async carregarPerfil(uid: string): Promise<Perfil | null> {
    const d = await getDoc(doc(db, 'users', uid));
    return d.exists() ? { ...(d.data() as Omit<Perfil, 'uid'>), uid } : null;
  }

  async temPlano(uid: string): Promise<boolean> {
    return (await getDoc(doc(db, 'planos', uid))).exists();
  }

  async listarPerfis(): Promise<Perfil[]> {
    const r = await getDocs(collection(db, 'users'));
    return r.docs.map((d) => ({ ...(d.data() as Omit<Perfil, 'uid'>), uid: d.id }));
  }

  async listarPlanos(): Promise<Record<string, Plano>> {
    const r = await getDocs(collection(db, 'planos'));
    const out: Record<string, Plano> = {};
    r.docs.forEach((d) => (out[d.id] = this.mesclar(d.data() as Partial<Plano>)));
    return out;
  }

  async listarTodosEventos(): Promise<Evento[]> {
    const r = await getDocs(collection(db, 'eventos'));
    return this.ordenar(r.docs.map((d) => ({ ...(d.data() as Evento), id: d.id })).filter((e) => e.status !== 'cancelado' && e.status !== 'recusado'));
  }

  private ordenar(evs: Evento[]): Evento[] {
    return evs.sort((a, b) => a.data.localeCompare(b.data) || a.titulo.localeCompare(b.titulo));
  }

  private mesclar(d: Partial<Plano>): Plano {
    const base = planoVazio();
    return {
      ...base,
      ...d,
      swot: { ...base.swot, ...(d.swot ?? {}) },
      compromisso: { ...base.compromisso, ...(d.compromisso ?? {}) },
      prioridades: d.prioridades?.length ? d.prioridades : base.prioridades,
      acoes: d.acoes?.length ? d.acoes : base.acoes,
      metas: d.metas ?? {},
      etapasConcluidas: d.etapasConcluidas ?? [],
    };
  }
}
