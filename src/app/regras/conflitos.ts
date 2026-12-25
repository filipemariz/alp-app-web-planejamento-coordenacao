import type { Evento, Nivel } from '../core/models';
import type { Eu } from '../core/escopo';

/**
 * Bloqueio de datas por hierarquia (vale o dia inteiro):
 * um evento de nível acima, na mesma linha, que "trava a agenda" impede marcar naquele dia.
 * Sem a trava, gera só aviso. Recusados e cancelados não ocupam a data.
 */
const OCUPAM = ['pendente', 'aprovado', 'ajustes'];
type Outro = Pick<Evento, 'nivel' | 'regiao' | 'distritoId' | 'status' | 'travar'>;

export function acimaDeMim(eu: Pick<Eu, 'cargo' | 'regiao' | 'distritoId'>, o: { nivel?: Nivel; regiao?: string | null; distritoId?: string | null }): boolean {
  if (eu.cargo === 'geral') return false;
  if (o.nivel === 'campo') return true;
  if (eu.cargo === 'regional') return false;
  if (o.nivel === 'regiao') return !!eu.regiao && o.regiao === eu.regiao;
  return eu.cargo === 'diretor' && o.nivel === 'distrito' && !!eu.distritoId && o.distritoId === eu.distritoId;
}

const ocupa = (o: Outro) => OCUPAM.includes(o.status ?? 'aprovado');
export const bloqueia = (eu: Eu, o: Outro) => ocupa(o) && !!o.travar && acimaDeMim(eu, o);

export function avisa(eu: Eu, o: Outro): boolean {
  if (!ocupa(o)) return false;
  if (acimaDeMim(eu, o)) return !o.travar;
  if (eu.cargo === 'regional') return o.nivel === 'regiao' && o.regiao !== eu.regiao;
  return eu.cargo === 'geral' && (o.nivel === 'regiao' || o.nivel === 'distrito');
}

export interface Conflitos { bloqueios: Evento[]; avisos: Evento[] }
export function conflitos(eu: Eu, dias: string[], outros: Evento[], ignorar?: string): Conflitos {
  const mesmos = outros.filter((o) => o.id !== ignorar && (o.dias ?? [o.data]).some((d) => dias.includes(d)));
  return { bloqueios: mesmos.filter((o) => bloqueia(eu, o)), avisos: mesmos.filter((o) => avisa(eu, o)) };
}
