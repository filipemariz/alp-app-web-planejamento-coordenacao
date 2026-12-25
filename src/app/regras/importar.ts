import type { Categoria } from '../core/models';
import type { DadosEvento } from '../core/eventos.service';
import { Aviso } from '../core/erros';
import { EVENT_COLOR_KEYS } from './cores';

/** Calendário em JSON, no mesmo formato do dbv-next. */
export const MODELO_CALENDARIO = {
  eventos: [
    { titulo: 'Reunião de diretoria', tipo: 'reuniao', data: '2027-02-06', horaInicio: '08:00', horaFim: '12:00', local: 'Igreja Central', descricao: 'Planejamento do 1º trimestre' },
    { titulo: 'Acampamento de unidades', tipo: 'acampamento', data: '2027-03-12', dataFim: '2027-03-14', diaInteiro: true, travarAgenda: true, cor: 'manjericao', local: 'Sítio Recanto' },
    { titulo: 'Visita ao clube', data: '2027-04-17', horaInicio: '14:00', horaFim: '17:30' },
  ],
};
const TIPOS: Record<string, Categoria> = { reuniao: 'reuniao', visita: 'reuniao', treinamento: 'treinamento', evento: 'evento', acampamento: 'acampamento', outro: 'outro' };

const dataReal = (v: unknown): v is string =>
  typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T12:00:00Z`)) && new Date(`${v}T12:00:00Z`).toISOString().slice(0, 10) === v;
const horaReal = (v: unknown): v is string => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);

export function lerCalendario(texto: string): DadosEvento[] {
  let json: { eventos?: unknown };
  try { json = JSON.parse(texto); } catch { throw new Aviso('O arquivo não é um JSON válido.'); }
  const lista = json?.eventos;
  if (!Array.isArray(lista) || !lista.length) throw new Aviso('O arquivo precisa ter a lista "eventos".');
  if (lista.length > 300) throw new Aviso('No máximo 300 eventos por arquivo.');
  const problemas: string[] = [];
  const out = lista.map((x, i) => {
    const e = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>;
    const ruim = (m: string) => problemas.push(`Evento ${i + 1}: ${m}`);
    const inteiro = e['diaInteiro'] === true;
    if (typeof e['titulo'] !== 'string' || !e['titulo'].trim()) ruim('informe o título');
    if (!dataReal(e['data'])) ruim('data inválida (use AAAA-MM-DD)');
    if (e['dataFim'] !== undefined && !dataReal(e['dataFim'])) ruim('dataFim inválida');
    if (!inteiro && (!horaReal(e['horaInicio']) || !horaReal(e['horaFim']))) ruim('informe horaInicio e horaFim (HH:MM) ou diaInteiro');
    if (e['tipo'] !== undefined && !TIPOS[String(e['tipo'])]) ruim(`tipo inválido (use ${Object.keys(TIPOS).join(', ')})`);
    if (e['cor'] !== undefined && !(EVENT_COLOR_KEYS as string[]).includes(String(e['cor']))) ruim(`cor inválida (use ${EVENT_COLOR_KEYS.join(', ')})`);
    const data = String(e['data']);
    return {
      titulo: String(e['titulo'] ?? '').slice(0, 120), data, dataFim: String(e['dataFim'] ?? data), diaInteiro: inteiro, horaInicio: inteiro ? '' : String(e['horaInicio']), horaFim: inteiro ? '' : String(e['horaFim']),
      local: String(e['local'] ?? '').slice(0, 200), responsavel: '', descricao: String(e['descricao'] ?? '').slice(0, 2000), categoria: TIPOS[String(e['tipo'] ?? 'evento')] ?? 'evento', travar: e['travarAgenda'] === true, cor: e['cor'] === undefined ? null : String(e['cor']), convidados: [],
    };
  });
  if (problemas.length) throw new Aviso([...problemas.slice(0, 10), ...(problemas.length > 10 ? [`…e mais ${problemas.length - 10}`] : [])].join('\n'));
  return out;
}
