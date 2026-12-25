import { Injectable, inject } from '@angular/core';
import { QueryConstraint, addDoc, collection, doc, getDoc, getDocs, query, updateDoc, where, writeBatch } from 'firebase/firestore';
import { brDay, daysBetween, monthsOf } from '../regras/datas';
import { conflitos } from '../regras/conflitos';
import { AnexosService } from './anexos.service';
import { AuthService } from './auth.service';
import { ContatosService } from './contatos.service';
import { Aviso } from './erros';
import { Eu, ROTULO_CARGO, escopoDe, podeAprovar, superiores } from './escopo';
import { db, exigirConexao } from './firebase';
import { MensagensService } from './mensagens.service';
import { Categoria, Evento } from './models';

/** O que a pessoa preenche no formulário */
export interface DadosEvento {
  id?: string;
  titulo: string;
  data: string;
  dataFim: string;
  diaInteiro: boolean;
  horaInicio: string;
  horaFim: string;
  local: string;
  responsavel: string;
  descricao: string;
  categoria: Categoria;
  travar: boolean;
  cor: string | null;
  convidados: string[];
}

export const eventoVazio = (data = ''): DadosEvento => ({
  titulo: '', data, dataFim: data, diaInteiro: true, horaInicio: '08:00', horaFim: '10:00', local: '', responsavel: '', descricao: '',
  categoria: 'evento', travar: false, cor: null, convidados: [],
});

/** Datas antigas não têm os campos novos: completa para a tela e para os conflitos. */
export function completar(e: Evento): Evento {
  return { ...e, dataFim: e.dataFim ?? e.data, dias: e.dias ?? [e.data], diaInteiro: e.diaInteiro ?? true, status: e.status ?? 'aprovado', convidados: e.convidados ?? [], respostas: e.respostas ?? {} };
}

export function quando(e: Pick<Evento, 'data' | 'dataFim' | 'diaInteiro' | 'horaInicio' | 'horaFim'>): string {
  const dia = e.dataFim && e.dataFim !== e.data ? `${brDay(e.data)} a ${brDay(e.dataFim)}` : brDay(e.data);
  return e.diaInteiro === false ? `${dia} · ${e.horaInicio} – ${e.horaFim}` : dia;
}

@Injectable({ providedIn: 'root' })
export class EventosService {
  private auth = inject(AuthService);
  private contatos = inject(ContatosService);
  private msgs = inject(MensagensService);
  private anexos = inject(AnexosService);

  /** O que eu posso ver nos meses pedidos ("2027-03"): níveis acima, os de baixo na minha linha e convites. */
  async listar(meses: string[]): Promise<Evento[]> {
    const eu = this.auth.eu()!;
    const consultas = consultasDe(eu).map((f) => getDocs(query(collection(db, 'eventos'), ...f, where('meses', 'array-contains-any', meses))));
    consultas.push(getDocs(query(collection(db, 'eventos'), where('uid', '==', eu.uid))));
    consultas.push(getDocs(query(collection(db, 'eventos'), where('convidados', 'array-contains', eu.uid))));
    const mapa = new Map<string, Evento>();
    for (const r of await Promise.all(consultas)) r.docs.forEach((d) => mapa.set(d.id, completar({ ...(d.data() as Evento), id: d.id })));
    return [...mapa.values()]
      .filter((e) => e.status !== 'cancelado' && monthsOf(e.dias!).some((m) => meses.includes(m)))
      .sort((a, b) => a.data.localeCompare(b.data) || (a.horaInicio ?? '').localeCompare(b.horaInicio ?? ''));
  }

  /** Pedidos esperando a minha decisão */
  async pendentes(): Promise<Evento[]> {
    const eu = this.auth.eu()!;
    if (eu.cargo === 'diretor') return [];
    const filtros = eu.cargo === 'geral' ? [] : eu.cargo === 'regional' ? [where('regiao', '==', eu.regiao)] : [where('distritoId', '==', eu.distritoId)];
    const r = await getDocs(query(collection(db, 'eventos'), ...filtros, where('status', '==', 'pendente')));
    const pessoas = await this.contatos.listar();
    return r.docs
      .map((d) => completar({ ...(d.data() as Evento), id: d.id }))
      .filter((e) => {
        if (!podeAprovar(eu, e.uid, e)) return false;
        // Só o superior direto recebe o pedido; os de cima podem aprovar pelo calendário.
        const dono = pessoas.find((c) => c.uid === e.uid);
        return !dono || superiores(dono, pessoas).some((s) => s.uid === eu.uid);
      })
      .sort((a, b) => a.data.localeCompare(b.data));
  }

  async conferir(d: DadosEvento, quem: Eu = this.auth.eu()!): Promise<{ dias: string[]; avisos: Evento[] }> {
    if (!d.titulo.trim()) throw new Aviso('Escreva o nome da atividade.');
    if (!/^20\d{2}-\d{2}-\d{2}$/.test(d.data)) throw new Aviso('Escolha a data.');
    if (d.dataFim < d.data) throw new Aviso('O fim precisa ser depois do início.');
    const dias = daysBetween(d.data, d.dataFim);
    if (dias.length > 31) throw new Aviso('Uma atividade pode durar no máximo 31 dias.');
    if (!d.diaInteiro && (!d.horaInicio || !d.horaFim || (d.data === d.dataFim && d.horaFim <= d.horaInicio))) {
      throw new Aviso('Confira os horários: o término precisa ser depois do início.');
    }
    const c = conflitos(quem, dias, await this.superioresEm(quem, monthsOf(dias)), d.id);
    if (c.bloqueios.length) {
      throw new Aviso(`Data bloqueada por evento de nível superior: ${c.bloqueios.map((b) => `“${b.titulo}” (${quando(b)})`).join('; ')}. Escolha outra data.`);
    }
    return { dias, avisos: c.avisos };
  }

  /** Cria ou altera. Quem não é da coordenação geral volta para a aprovação do superior. */
  async salvar(d: DadosEvento, antes?: Evento): Promise<{ id: string; avisos: Evento[] }> {
    const eu = this.auth.eu()!;
    const { dias, avisos } = await this.conferir(d);
    exigirConexao();
    const doc_ = { ...this.campos(d, dias, eu, this.auth.perfil()!.distrito), status: eu.cargo === 'geral' ? 'aprovado' : 'pendente', respostas: antes?.respostas ?? {}, criadoEm: antes?.criadoEm ?? new Date().toISOString() };
    let id = d.id;
    if (id) await updateDoc(doc(db, 'eventos', id), doc_);
    else id = (await addDoc(collection(db, 'eventos'), doc_)).id;

    const chefes = superiores(eu, await this.contatos.listar()).map((c) => c.uid);
    const texto = `${d.titulo.trim()} — ${quando(d)}${d.local ? ` · ${d.local}` : ''}`;
    await this.msgs.avisar(chefes, `Aprovação${antes ? ' (alterado)' : ''}: ${d.titulo.trim()}`, `${eu.nome} (${ROTULO_CARGO[eu.cargo]}) ${antes ? 'alterou' : 'criou'} ${texto} e pede sua aprovação.`, 'aprovacao');
    const novos = d.convidados.filter((u) => !antes?.convidados?.includes(u) && !chefes.includes(u));
    await this.msgs.avisar(novos, `Convite: ${d.titulo.trim()}`, `${eu.nome} convida você para ${texto}.`, 'convite');
    return { id, avisos };
  }

  /** Cancelamento: some do calendário e libera a data, mas o registro fica no banco. */
  async cancelar(e: Evento): Promise<void> {
    exigirConexao();
    const eu = this.auth.eu()!;
    if (e.uid === eu.uid) await this.anexos.excluirDe(eu.uid, `evento:${e.id}`);
    // Datas criadas antes da hierarquia não têm todos os campos: o dono apaga de vez.
    if (!e.nivel && e.uid === eu.uid) {
      const lote = writeBatch(db);
      lote.delete(doc(db, 'eventos', e.id!));
      await lote.commit();
      return;
    }
    await updateDoc(doc(db, 'eventos', e.id!), { status: 'cancelado' });
    await this.msgs.avisar([e.uid, ...(e.convidados ?? []), e.revisadoPor], `Cancelado: ${e.titulo}`, `${e.titulo} — ${quando(e)} foi cancelado por ${eu.nome}.`, 'aviso');
  }

  async mudarCor(id: string, cor: string | null): Promise<void> {
    await updateDoc(doc(db, 'eventos', id), { cor });
  }

  async decidir(e: Evento, status: 'aprovado' | 'recusado' | 'ajustes', nota = ''): Promise<void> {
    exigirConexao();
    const eu = this.auth.eu()!;
    if (status === 'aprovado') {
      // Pode ter surgido um evento superior depois do pedido.
      const dono = (await this.contatos.listar()).find((c) => c.uid === e.uid);
      if (dono) {
        const c = conflitos(dono, e.dias!, await this.superioresEm(dono, monthsOf(e.dias!)), e.id);
        if (c.bloqueios.length) throw new Aviso(`Não dá para aprovar: a data está bloqueada por “${c.bloqueios[0].titulo}”.`);
      }
    }
    await updateDoc(doc(db, 'eventos', e.id!), { status, notaRevisao: nota.trim() || null, revisadoPor: eu.uid });
    const verbo = { aprovado: 'aprovou', recusado: 'recusou', ajustes: 'pediu ajustes em' }[status];
    await this.msgs.avisar([e.uid], `${status === 'ajustes' ? 'Ajustes pedidos' : status === 'aprovado' ? 'Aprovado' : 'Recusado'}: ${e.titulo}`, `${eu.nome} ${verbo} ${e.titulo} — ${quando(e)}.${nota.trim() ? ` Comentário: ${nota.trim()}` : ''}`, 'decisao');
  }

  async responder(e: Evento, r: 'sim' | 'nao'): Promise<void> {
    const eu = this.auth.eu()!;
    await updateDoc(doc(db, 'eventos', e.id!), { respostas: { ...e.respostas, [eu.uid]: r } });
    await this.msgs.avisar([e.uid], `${r === 'sim' ? 'Presença confirmada' : 'Não poderá ir'}: ${e.titulo}`, `${eu.nome} ${r === 'sim' ? 'confirmou presença' : 'avisou que não poderá ir'} em ${e.titulo}.`, 'mensagem');
  }

  /** Coordenação geral: grava um calendário pronto para outra pessoa, já aprovado. Repetidos são ignorados. */
  async importar(dono: Eu, distrito: string, lista: DadosEvento[]): Promise<{ gravados: number; repetidos: number }> {
    const prontos: { d: DadosEvento; dias: string[] }[] = [];
    for (const [i, d] of lista.entries()) {
      try {
        prontos.push({ d, dias: (await this.conferir(d, dono)).dias });
      } catch (e) {
        throw e instanceof Aviso ? new Aviso(`Evento ${i + 1} (“${d.titulo}”): ${e.message}`) : e;
      }
    }
    const chave = (e: { titulo: string; data: string; dataFim?: string }) => `${e.titulo.trim().toLowerCase()}|${e.data}|${e.dataFim ?? e.data}`;
    const r = await getDocs(query(collection(db, 'eventos'), where('uid', '==', dono.uid)));
    const vistos = new Set(r.docs.map((x) => x.data() as Evento).filter((e) => e.status !== 'cancelado').map(chave));
    const novos = prontos.filter(({ d }) => !vistos.has(chave(d)) && !!vistos.add(chave(d)));
    for (let i = 0; i < novos.length; i += 100) {
      const lote = writeBatch(db);
      novos.slice(i, i + 100).forEach(({ d, dias }) =>
        lote.set(doc(collection(db, 'eventos')), { ...this.campos(d, dias, dono, distrito), status: 'aprovado', respostas: {}, criadoEm: new Date().toISOString() }));
      await lote.commit();
    }
    return { gravados: novos.length, repetidos: lista.length - novos.length };
  }

  async abrir(id: string): Promise<Evento | null> {
    const d = await getDoc(doc(db, 'eventos', id));
    return d.exists() ? completar({ ...(d.data() as Evento), id }) : null;
  }

  private campos(d: DadosEvento, dias: string[], dono: Eu, distrito: string): Omit<Evento, 'id'> {
    return {
      uid: dono.uid, distrito, donoNome: dono.nome, ...escopoDe(dono),
      titulo: d.titulo.trim(), data: d.data, dataFim: d.dataFim, dias, meses: monthsOf(dias), diaInteiro: d.diaInteiro,
      horaInicio: d.diaInteiro ? '' : d.horaInicio, horaFim: d.diaInteiro ? '' : d.horaFim,
      local: d.local.trim(), responsavel: d.responsavel.trim(), descricao: d.descricao.trim(), categoria: d.categoria,
      travar: dono.cargo !== 'diretor' && d.travar, cor: d.cor, convidados: d.convidados, notaRevisao: null, revisadoPor: null,
    };
  }

  /** Eventos que podem bloquear ou avisar esta pessoa. */
  private async superioresEm(eu: Eu, meses: string[]): Promise<Evento[]> {
    const euMesmo = this.auth.eu()!;
    let f: QueryConstraint[][] = [[where('nivel', '==', 'campo')]];
    if (eu.cargo === 'geral') f = [[]];
    else if (eu.cargo === 'regional') f.push([where('nivel', '==', 'regiao')]);
    else if (eu.regiao && (euMesmo.cargo === 'geral' || euMesmo.regiao === eu.regiao)) f.push([where('nivel', '==', 'regiao'), where('regiao', '==', eu.regiao)]);
    if (eu.cargo === 'diretor' && eu.distritoId) f.push([where('nivel', '==', 'distrito'), where('distritoId', '==', eu.distritoId)]);
    const rs = await Promise.all(f.map((x) => getDocs(query(collection(db, 'eventos'), ...x, where('meses', 'array-contains-any', meses)))));
    const m = new Map<string, Evento>();
    rs.forEach((r) => r.docs.forEach((d) => m.set(d.id, completar({ ...(d.data() as Evento), id: d.id }))));
    return [...m.values()];
  }
}

/** Uma consulta por regra de visibilidade (as mesmas do firestore.rules). */
export function consultasDe(eu: Eu): QueryConstraint[][] {
  const campo = [where('nivel', '==', 'campo')];
  const regiao = [where('nivel', '==', 'regiao'), where('regiao', '==', eu.regiao)];
  switch (eu.cargo) {
    case 'geral': return [[]];
    case 'regional': return [campo, [where('regiao', '==', eu.regiao)]];
    case 'distrital': return [campo, regiao, [where('distritoId', '==', eu.distritoId)]];
    default: return [campo, regiao, [where('nivel', '==', 'distrito'), where('distritoId', '==', eu.distritoId)], [where('clubeId', '==', eu.clubeId)]];
  }
}
