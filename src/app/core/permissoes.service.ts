import { Injectable, inject } from '@angular/core';
import { FieldValue, collection, deleteField, doc, getDoc, getDocs, query, setDoc, where, writeBatch } from 'firebase/firestore';
import { PERMISSOES, Permissao, Permissoes } from '../regras/permissoes';
import { AuthService } from './auth.service';
import { ContatosService } from './contatos.service';
import { CARGOS } from './escopo';
import { entrada, lerDoc, lerLista } from './esquemas/base';
import { permissoes, permissoesEntrada } from './esquemas/dados';
import { db, exigirConexao } from './firebase';
import { Contato } from './models';

export interface PessoaPermissoes { contato: Contato; itens: Permissoes['itens'] }

/** Quem libera o quê: a geral, tudo a todos; o regional, o que recebeu, aos distritais da região dele. */
@Injectable({ providedIn: 'root' })
export class PermissoesService {
  private auth = inject(AuthService);
  private contatos = inject(ContatosService);

  /** As pessoas a quem posso dar permissão. */
  async listar(): Promise<PessoaPermissoes[]> {
    const eu = this.auth.eu()!;
    const ativos = (await this.contatos.listar()).filter((c) => c.ativo && c.uid !== eu.uid);
    if (eu.cargo === 'geral') {
      const dadas = new Map(lerLista(await getDocs(collection(db, 'permissoes')), permissoes).map((p) => [p.id, p.itens]));
      return ativos.filter((c) => c.cargo !== 'geral').map((contato) => ({ contato, itens: dadas.get(contato.uid) ?? {} }))
        .sort((a, b) => CARGOS.indexOf(a.contato.cargo) - CARGOS.indexOf(b.contato.cargo));
    }
    if (eu.cargo !== 'regional' || !eu.regiao) return [];
    return Promise.all(ativos.filter((c) => c.cargo === 'distrital' && c.regiao === eu.regiao)
      .map(async (contato) => ({ contato, itens: lerDoc(await getDoc(doc(db, 'permissoes', contato.uid)), permissoes)?.itens ?? {} })));
  }

  async dar(uid: string, p: Permissao): Promise<void> {
    exigirConexao();
    await setDoc(doc(db, 'permissoes', uid), entrada(permissoesEntrada, { itens: { [p]: this.auth.eu()!.uid }, em: new Date().toISOString() }), { merge: true });
  }

  /** Quem recebeu a permissão desta pessoa também a perde. Devolve quantos foram. */
  async tirar(uid: string, p: Permissao): Promise<number> {
    exigirConexao();
    const repasses = this.auth.isGeral() ? (await getDocs(query(collection(db, 'permissoes'), where(`itens.${p}`, '==', uid)))).docs.map((d) => d.id) : [];
    const lote = writeBatch(db);
    for (const id of [uid, ...repasses]) lote.update(doc(db, 'permissoes', id), { [`itens.${p}`]: deleteField(), em: new Date().toISOString() });
    await lote.commit();
    return repasses.length;
  }

  /** O que esta pessoa repassou, pronto para sair junto quando ela muda de função ou é desativada. */
  async repassesDe(uid: string): Promise<{ uid: string; campos: Record<string, FieldValue | string> }[]> {
    return lerLista(await getDocs(collection(db, 'permissoes')), permissoes).flatMap((d) => {
      const dela = PERMISSOES.filter((p) => d.itens[p.id] === uid);
      return dela.length ? [{ uid: d.id, campos: { ...Object.fromEntries(dela.map((p) => [`itens.${p.id}`, deleteField()])), em: new Date().toISOString() } }] : [];
    });
  }
}
