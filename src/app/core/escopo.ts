import { VAGAS } from '../data/regioes';
import { Cargo, Contato, Escopo, Nivel, Perfil } from './models';

/** Hierarquia: geral → regional → distrital → diretor de clube. */
export const CARGOS: Cargo[] = ['geral', 'regional', 'distrital', 'diretor'];
export const ROTULO_CARGO: Record<Cargo, string> = { geral: 'Coordenação geral', regional: 'Regional', distrital: 'Distrital', diretor: 'Diretor(a) de clube' };
export const NIVEL_DE: Record<Cargo, Nivel> = { geral: 'campo', regional: 'regiao', distrital: 'distrito', diretor: 'clube' };
export const ROTULO_NIVEL: Record<Nivel, string> = { campo: 'Campo', regiao: 'Região', distrito: 'Distrito', clube: 'Clube' };
export const COR_NIVEL: Record<Nivel, string> = { campo: '#1F5FA6', regiao: '#1F7A93', distrito: '#2E7D4B', clube: '#9A4F2C' };

export interface Eu {
  uid: string;
  nome: string;
  cargo: Cargo;
  regiao: string | null;
  distritoId: string | null;
  clubeId: string | null;
}

export const nomeRegiao = (id: string | null | undefined) => VAGAS.find((v) => v.id === id)?.nome ?? '';
export const nomeDistrito = nomeRegiao;

/** Região e distrito de uma vaga da lista (ex.: distrito-olinda → regiao-4). */
export function escopoDaVaga(vaga: string | undefined): { regiao: string | null; distritoId: string | null } {
  const v = VAGAS.find((x) => x.id === vaga);
  return { regiao: v ? `regiao-${v.regiao}` : null, distritoId: v?.tipo === 'distrital' ? v.id : null };
}

export function cargoDe(p: Pick<Perfil, 'papel' | 'tipo'>): Cargo {
  return p.papel === 'coordenador' ? (p.tipo ?? 'distrital') : p.papel;
}

export function euDe(p: Perfil): Eu {
  const v = p.papel === 'coordenador' ? escopoDaVaga(p.vaga) : { regiao: p.regiao ?? null, distritoId: p.distritoId ?? null };
  return { uid: p.uid, nome: p.nome, cargo: cargoDe(p), ...v, clubeId: p.clubeId ?? null };
}

export function escopoDe(e: Omit<Eu, 'uid' | 'nome'>): Escopo {
  return { nivel: NIVEL_DE[e.cargo], regiao: e.regiao, distritoId: e.distritoId, clubeId: e.clubeId };
}

/** "a" está acima de "b" na mesma linha de coordenação? */
export function acimaDe(a: Omit<Eu, 'nome'>, b: Omit<Eu, 'nome'>): boolean {
  if (CARGOS.indexOf(a.cargo) >= CARGOS.indexOf(b.cargo)) return false;
  if (a.cargo === 'geral') return true;
  if (a.cargo === 'regional') return !!a.regiao && a.regiao === b.regiao;
  return !!a.distritoId && a.distritoId === b.distritoId;
}

export const mesmaLinha = (a: Eu, b: Contato) =>
  a.uid !== b.uid && (a.cargo === 'geral' || b.cargo === 'geral' || acimaDe(a, b) || acimaDe(b, a));

/** Quem aprova: o superior direto; se a função estiver vaga, sobe para o próximo. */
export function superiores(eu: Eu, contatos: Contato[]): Contato[] {
  const acima = contatos.filter((c) => c.ativo && c.uid !== eu.uid && acimaDe(c, eu));
  for (let i = CARGOS.indexOf(eu.cargo) - 1; i >= 0; i--) {
    const l = acima.filter((c) => c.cargo === CARGOS[i]);
    if (l.length) return l;
  }
  return [];
}

/** Posso aprovar algo deste escopo? (igual a podeAprovar() no firestore.rules) */
export function podeAprovar(eu: Eu, dono: string | undefined, e: Partial<Escopo>): boolean {
  if (dono === eu.uid) return false;
  if (eu.cargo === 'geral') return true;
  if (eu.cargo === 'regional') return !!eu.regiao && e.regiao === eu.regiao && (e.nivel === 'distrito' || e.nivel === 'clube');
  return eu.cargo === 'distrital' && e.nivel === 'clube' && !!eu.distritoId && e.distritoId === eu.distritoId;
}
