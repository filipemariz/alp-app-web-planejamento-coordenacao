/** Contas do painel "Nosso campo": visitas aos clubes e andamento dos objetivos. */
import type { Objetivo } from '../core/models';

/** Meta do ano, igual à do Cartão Excelente: visitar cada clube duas vezes. */
export const VISITAS_POR_CLUBE = 2;
/** A partir de que porcentagem da meta o anel muda de cor. Mude aqui para ajustar. */
export const FAIXA_AMARELA = 40;
export const FAIXA_VERDE = 70;

export type Faixa = 'verde' | 'amarelo' | 'vermelho' | 'cinza' | 'semDados';
/** "anel" é a cor viva, para o fundo escuro do mapa; "cor", a de etiquetas e barras sobre branco. */
export const FAIXAS: Record<Faixa, { nome: string; anel: string; cor: string }> = {
  verde: { nome: 'Bom número de visitas', anel: '#4CC27A', cor: '#2E7D4B' },
  amarelo: { nome: 'Médias visitas', anel: '#F2C929', cor: '#8A6510' },
  vermelho: { nome: 'Poucas visitas', anel: '#F0564E', cor: '#C83232' },
  cinza: { nome: 'Sem clubes cadastrados', anel: '#9FB0C3', cor: '#4A5B68' },
  semDados: { nome: 'Visitas não carregadas', anel: '#9FB0C3', cor: '#4A5B68' },
};

export interface Medida { feitas: number; meta: number; pct: number | null; faixa: Faixa }

/** feitas = null enquanto as visitas não carregam: ninguém fica vermelho por falha de conexão. */
export function medir(feitas: number | null, clubes: number): Medida {
  const meta = clubes * VISITAS_POR_CLUBE;
  if (feitas === null) return { feitas: 0, meta, pct: null, faixa: 'semDados' };
  if (!meta) return { feitas, meta, pct: null, faixa: 'cinza' };
  const pct = Math.min(100, Math.floor((feitas / meta) * 100));
  return { feitas, meta, pct, faixa: pct >= FAIXA_VERDE ? 'verde' : pct >= FAIXA_AMARELA ? 'amarelo' : 'vermelho' };
}

const limpo = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
/** Compara nomes de clube digitados à mão: "Clube de Desbravadores Farol" e "farol" são o mesmo. */
export const chaveClube = (s: string) => limpo(s).replace(/\b(clube|de desbravadores|desbravadores)\b/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim();

export type SituacaoObjetivo = 'cumprido' | 'noRitmo' | 'abaixo' | 'vencido' | 'semAlvo';
export const SITUACOES: Record<SituacaoObjetivo, { nome: string; cor: string }> = {
  cumprido: { nome: 'Cumprido', cor: '#2E7D4B' },
  noRitmo: { nome: 'No ritmo', cor: '#1F7A93' },
  abaixo: { nome: 'Abaixo do esperado', cor: '#8A6510' },
  vencido: { nome: 'Prazo vencido', cor: '#C83232' },
  semAlvo: { nome: 'Sem alvo definido', cor: '#4A5B68' },
};

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const fimDoMes = (ano: number, mes: number) => new Date(Date.UTC(ano, mes, 0)).toISOString().slice(0, 10);

/** O prazo é texto livre ("junho", "30/06", "1º semestre"). Sem uma data clara, vale o fim do ano. */
export function lerPrazo(texto: string, ano: number): { dia: string; claro: boolean } {
  const t = limpo(texto ?? '');
  const iso = t.match(/\b(20\d{2})-(\d{2})-(\d{2})\b/);
  if (iso) return { dia: iso[0], claro: true };
  const br = t.match(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{4}|\d{2}))?\b/);
  if (br && +br[2] >= 1 && +br[2] <= 12 && +br[1] >= 1 && +br[1] <= 31) {
    const a = br[3] ? (br[3].length === 2 ? 2000 + +br[3] : +br[3]) : ano;
    return { dia: `${a}-${br[2].padStart(2, '0')}-${br[1].padStart(2, '0')}`, claro: true };
  }
  const a = Number(t.match(/\b20\d{2}\b/)?.[0] ?? ano);
  const parte = t.match(/\b([1-4])\s*(?:o|º|°)?\s*(bimestre|trimestre|semestre)/);
  if (parte) return { dia: fimDoMes(a, Math.min(12, +parte[1] * { bimestre: 2, trimestre: 3, semestre: 6 }[parte[2] as 'bimestre' | 'trimestre' | 'semestre'])), claro: true };
  // Com mais de um mês ("março a junho"), vale o último citado.
  const m = [...t.matchAll(/\b(janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro|jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)\b/g)].at(-1);
  if (m) {
    const mes = MESES.indexOf(m[1].slice(0, 3)) + 1;
    const dia = t.match(new RegExp(`\\b(\\d{1,2})\\s*(?:de\\s+)?${m[1]}`));
    return { dia: dia && +dia[1] >= 1 && +dia[1] <= 31 ? `${a}-${String(mes).padStart(2, '0')}-${dia[1].padStart(2, '0')}` : fimDoMes(a, mes), claro: true };
  }
  return { dia: `${a}-12-31`, claro: /ano|\b20\d{2}\b/.test(t) };
}

/** Compara o realizado com o que já deveria estar pronto, contando de 1º de janeiro até o prazo (com 20% de folga). */
export function situacaoObjetivo(o: Pick<Objetivo, 'alvo' | 'atual' | 'prazo'>, hoje: string, ano: number): SituacaoObjetivo {
  if (!(o.alvo > 0)) return 'semAlvo';
  if (o.atual >= o.alvo) return 'cumprido';
  const { dia } = lerPrazo(o.prazo, ano);
  if (hoje > dia) return 'vencido';
  const ini = Date.parse(`${ano}-01-01`), fim = Date.parse(dia);
  const esperado = fim > ini ? Math.max(0, Math.min(1, (Date.parse(hoje) - ini) / (fim - ini))) : 0;
  return o.atual / o.alvo >= esperado * 0.8 ? 'noRitmo' : 'abaixo';
}
