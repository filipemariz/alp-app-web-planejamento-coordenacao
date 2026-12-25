import type { StatusEvento } from '../core/models';

export const SITUACAO: Record<StatusEvento, { nome: string; cor: string }> = {
  pendente: { nome: 'Aguardando aprovação', cor: '#8A6510' },
  aprovado: { nome: 'Aprovado', cor: '#2E7D4B' },
  ajustes: { nome: 'Ajustes pedidos', cor: '#9A4F2C' },
  recusado: { nome: 'Recusado', cor: '#C83232' },
  cancelado: { nome: 'Cancelado', cor: '#4A5B68' },
};

const fmt = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Recife', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
export const dataHora = (iso: string) => fmt.format(new Date(iso));
