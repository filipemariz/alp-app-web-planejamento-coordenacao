/**
 * Cartão Regional Excelente — Expedição 2027.
 * 10 requisitos (1.000 pts) + 7 missões bônus (até 300 pts). Cada requisito é cumprido com postagens
 * (até 5 fotos + legenda + os números do cartão); os pontos entram quando a Coordenação Geral dá o visto.
 *
 * O Cartão Distrital Excelente ainda não tem requisitos: por enquanto o distrital acompanha o feed.
 */

/** Valores que o regional preenche no cartão (ex.: "Clubes representados: 12 de 15"). */
export type Values = Record<string, number | string>;

export type FieldKind = 'int' | 'pct' | 'text' | 'choice' | 'quarter';

export interface Field {
  key: string;
  label: string;
  kind: FieldKind;
  /** Campo que pode ficar vazio (texto) ou em branco (número). */
  optional?: boolean;
  options?: { value: string; label: string }[];
  /** Pré-preencher com o número de clubes da região. */
  clubs?: boolean;
}

export interface Requirement {
  id: number;
  /** "1".."10" nos requisitos; "B1".."B7" nos bônus. */
  code: string;
  bonus: boolean;
  name: string;
  points: number;
  goal: string;
  how: string;
  fields: Field[];
  /** Registro por trimestre: cada postagem informa um trimestre e soma com os outros. */
  perQuarter?: boolean;
  score: (v: Values) => number;
}

const n = (v: Values, k: string): number => {
  const x = Number(v[k]);
  return Number.isFinite(x) && x > 0 ? x : 0;
};
const share = (a: number, b: number): number => (b > 0 ? Math.min(1, a / b) : 0);
const QUARTERS = ['t1', 't2', 't3', 't4'] as const;
const filled = (v: Values, k: string): boolean => String(v[k] ?? '').trim() !== '';

const total: Field = { key: 'total', label: 'Total de clubes da região', kind: 'int', clubs: true };
const quarter: Field = { key: 'trimestre', label: 'Trimestre', kind: 'quarter' };

export const REQUIREMENTS: Requirement[] = [
  {
    id: 1, code: '1', bonus: false, name: 'Capacitação Anual', points: 80,
    goal: 'Participar da Capacitação Anual do Ministério de Desbravadores e Aventureiros do campo, com pelo menos 80% dos clubes da região representados.',
    how: 'Proporcional até 80% dos clubes representados. Regional ausente: 0.',
    fields: [{ key: 'representados', label: 'Clubes representados', kind: 'int' }, total],
    score: (v) => Math.round(80 * share(n(v, 'representados'), 0.8 * n(v, 'total'))),
  },
  {
    id: 2, code: '2', bonus: false, name: 'Visitas aos clubes', points: 120,
    goal: 'Visitar todos os clubes da região pelo menos duas vezes no ano.',
    how: 'Visitas feitas ÷ (2 × nº de clubes) × 120. Contam até 2 visitas por clube.',
    fields: [
      { key: 'rodada1', label: 'Clubes visitados na 1ª rodada', kind: 'int' },
      { key: 'rodada2', label: 'Clubes visitados na 2ª rodada', kind: 'int', optional: true },
      total,
    ],
    score: (v) => {
      const t = n(v, 'total');
      return Math.round(120 * share(Math.min(n(v, 'rodada1'), t) + Math.min(n(v, 'rodada2'), t), 2 * t));
    },
  },
  {
    id: 3, code: '3', bonus: false, name: 'CTBD na região', points: 80,
    goal: 'Realizar o Curso de Treinamento Básico para Diretoria (CTBD) na região.',
    how: 'Realizado = 80 pontos.',
    fields: [{ key: 'participantes', label: 'Participantes', kind: 'int' }, { key: 'local', label: 'Local', kind: 'text' }],
    score: (v) => (n(v, 'participantes') > 0 ? 80 : 0),
  },
  {
    id: 4, code: '4', bonus: false, name: 'Treinamento de líderes', points: 100,
    goal: 'Ter um programa de treinamento de líderes na região (ex.: Fábrica de Líderes).',
    how: 'Programa iniciado = 50; com turma concluída = 100.',
    fields: [
      { key: 'etapa', label: 'Etapa', kind: 'choice', options: [{ value: 'iniciado', label: 'Iniciado (50)' }, { value: 'concluida', label: 'Turma concluída (100)' }] },
      { key: 'formados', label: 'Formados', kind: 'int', optional: true },
    ],
    score: (v) => (v.etapa === 'concluida' ? 100 : v.etapa === 'iniciado' ? 50 : 0),
  },
  {
    id: 5, code: '5', bonus: false, name: 'Novos clubes', points: 150,
    goal: 'Fundar ou reabrir pelo menos dois clubes na região.',
    how: '75 por clube, até 2. Do 3º em diante, vale a Missão Semeador.',
    fields: [
      { key: 'clube1', label: 'Clube 1', kind: 'text' },
      { key: 'igreja1', label: 'Igreja do clube 1', kind: 'text' },
      { key: 'clube2', label: 'Clube 2', kind: 'text', optional: true },
      { key: 'igreja2', label: 'Igreja do clube 2', kind: 'text', optional: true },
    ],
    score: (v) => 75 * ['clube1', 'clube2'].filter((k) => filled(v, k)).length,
  },
  {
    id: 6, code: '6', bonus: false, name: 'Ranking Clube Excelente', points: 120,
    goal: 'Ter 100% dos clubes da região cumprindo o ranking “Clube Excelente”, visível e atualizado.',
    how: '30 por trimestre × % de clubes com o ranking em dia.',
    perQuarter: true,
    fields: [quarter, { key: 'pct', label: '% dos clubes com o ranking em dia', kind: 'pct' }],
    score: (v) => QUARTERS.reduce((s, q) => s + Math.round((30 * Math.min(100, n(v, q))) / 100), 0),
  },
  {
    id: 7, code: '7', bonus: false, name: 'Classes e especialidades', points: 80,
    goal: 'Ter 100% dos clubes com o programa de classes e especialidades, conduzindo as avaliações finais.',
    how: '% de clubes × 80.',
    fields: [{ key: 'clubes', label: 'Clubes com o programa', kind: 'int' }, total],
    score: (v) => Math.round(80 * share(n(v, 'clubes'), n(v, 'total'))),
  },
  {
    id: 8, code: '8', bonus: false, name: 'Classe Bíblica da Primavera', points: 80,
    goal: 'Ter 100% dos clubes da região participando da Classe Bíblica da Primavera.',
    how: '% de clubes × 80.',
    fields: [{ key: 'clubes', label: 'Clubes participando', kind: 'int' }, total],
    score: (v) => Math.round(80 * share(n(v, 'clubes'), n(v, 'total'))),
  },
  {
    id: 9, code: '9', bonus: false, name: 'Eventos da região', points: 70,
    goal: 'Ter pelo menos 80% dos clubes participando dos eventos promovidos pela região.',
    how: 'Proporcional até 80% de participação média.',
    fields: [{ key: 'eventos', label: 'Eventos realizados', kind: 'int' }, { key: 'media', label: 'Participação média (%)', kind: 'pct' }],
    score: (v) => (n(v, 'eventos') > 0 ? Math.round(70 * share(n(v, 'media'), 80)) : 0),
  },
  {
    id: 10, code: '10', bonus: false, name: 'Clubes 5 estrelas', points: 120,
    goal: 'Ter 100% dos clubes como 5 estrelas no SGC.',
    how: '% de clubes 5 estrelas × 120.',
    fields: [
      { key: 'inicio', label: 'Clubes 5★ no início do ano', kind: 'int', optional: true },
      { key: 'fim', label: 'Clubes 5★ agora', kind: 'int' },
      total,
    ],
    score: (v) => Math.round(120 * share(n(v, 'fim'), n(v, 'total'))),
  },
  {
    id: 11, code: 'B1', bonus: true, name: 'Semeador', points: 150,
    goal: 'Clubes fundados ou reabertos além dos 2 do requisito 5.',
    how: '50 por clube, máximo 150.',
    fields: [{ key: 'clubes', label: 'Clubes além dos 2 do requisito 5', kind: 'int' }],
    score: (v) => 50 * Math.min(3, n(v, 'clubes')),
  },
  {
    id: 12, code: 'B2', bonus: true, name: 'Estrela em Ascensão', points: 50,
    goal: 'Levar clubes a 5 estrelas no SGC durante o ano.',
    how: '10 por clube, máximo 50.',
    fields: [{ key: 'clubes', label: 'Clubes que chegaram a 5★', kind: 'int' }],
    score: (v) => 10 * Math.min(5, n(v, 'clubes')),
  },
  {
    id: 13, code: 'B3', bonus: true, name: 'Mapa da Região', points: 30,
    goal: 'Diagnóstico da região com FOFA antes do planejamento.',
    how: 'Feito = 30.',
    fields: [],
    score: () => 30,
  },
  {
    id: 14, code: 'B4', bonus: true, name: 'Plano no Calendário', points: 30,
    goal: 'Plano 2027 e eventos no calendário unificado até fevereiro.',
    how: 'Feito = 30.',
    fields: [],
    score: () => 30,
  },
  {
    id: 15, code: 'B5', bonus: true, name: 'Mãos Dadas', points: 40,
    goal: 'Reunir todos os distritais da região a cada trimestre (mentoria).',
    how: '10 por trimestre, máximo 40.',
    perQuarter: true,
    fields: [quarter],
    score: (v) => 10 * QUARTERS.filter((q) => n(v, q) > 0).length,
  },
  {
    id: 16, code: 'B6', bonus: true, name: 'Semente Nova', points: 30,
    goal: 'Evento regional com 3 ou mais igrejas sem clube convidadas.',
    how: '3 ou mais igrejas sem clube convidadas = 30.',
    fields: [{ key: 'igrejas', label: 'Igrejas sem clube convidadas', kind: 'int' }],
    score: (v) => (n(v, 'igrejas') >= 3 ? 30 : 0),
  },
  {
    id: 17, code: 'B7', bonus: true, name: 'Mutirão', points: 40,
    goal: 'Visita de mutirão do campo com 80% dos clubes presentes.',
    how: '80% ou mais dos clubes presentes = 40.',
    fields: [{ key: 'presenca', label: 'Clubes presentes (%)', kind: 'pct' }],
    score: (v) => (n(v, 'presenca') >= 80 ? 40 : 0),
  },
];

export const MAIN_TOTAL = 1000;
export const BONUS_CAP = 300;
export const HONRA_BONUS = 150;
export const MAIN_COUNT = 10;
export const MAX_REQUIREMENT_ID = REQUIREMENTS.length;

export function requirementById(id: number): Requirement | undefined {
  return REQUIREMENTS.find((r) => r.id === id);
}

/**
 * Registro do requisito depois de uma postagem validada.
 * Requisitos por trimestre guardam t1..t4 (Mãos Dadas grava 1 no trimestre); os demais trocam pelos valores novos,
 * que são sempre o acumulado do ano (ex.: "clubes visitados até agora").
 */
export function mergeRecord(r: Requirement, prev: Values | undefined, input: Values): Values {
  if (!r.perQuarter) return { ...input };
  const value = r.fields.length > 1 ? n(input, r.fields[1].key) : 1;
  return { ...prev, [`t${n(input, 'trimestre')}`]: value };
}

export function scoreOf(r: Requirement, record: Values | null | undefined): number {
  return record ? Math.min(r.points, r.score(record)) : 0;
}

/** Pontos que a postagem acrescenta (pode ser negativo se o número informado baixou). */
export function pointsGain(r: Requirement, prev: Values | null | undefined, input: Values): number {
  return scoreOf(r, mergeRecord(r, prev ?? undefined, input)) - scoreOf(r, prev);
}

export const LEVELS = [
  { id: 'inicio', name: 'Início da trilha', desc: 'Toda expedição começa aqui.' },
  { id: 'bronze', name: 'Bronze · Acampamento Base', desc: '400 pts nos requisitos.' },
  { id: 'prata', name: 'Prata · Meio da Trilha', desc: '600 pts nos requisitos.' },
  { id: 'ouro', name: 'Ouro · Cume', desc: '800 pts nos requisitos.' },
  { id: 'excelente', name: 'Regional Excelente', desc: 'Os 10 requisitos cumpridos.' },
  { id: 'honra', name: 'Excelente com Honra', desc: 'Regional Excelente + 150 pts de bônus.' },
] as const;
export type LevelId = (typeof LEVELS)[number]['id'];

const LEVEL_MIN: Record<string, number> = { bronze: 400, prata: 600, ouro: 800, excelente: MAIN_TOTAL };

/** Níveis contam só os requisitos; o bônus vale no placar e no Excelente com Honra. */
export function levelFor(main: number, done: number, bonus: number): { level: LevelId; name: string; next: string | null; toNext: number } {
  const id: LevelId =
    done >= MAIN_COUNT ? (bonus >= HONRA_BONUS ? 'honra' : 'excelente')
    : main >= 800 ? 'ouro' : main >= 600 ? 'prata' : main >= 400 ? 'bronze' : 'inicio';
  const i = LEVELS.findIndex((l) => l.id === id);
  const next = LEVELS[i + 1];
  if (!next) return { level: id, name: LEVELS[i].name, next: null, toNext: 0 };
  const toNext = next.id === 'honra' ? HONRA_BONUS - bonus : LEVEL_MIN[next.id] - main;
  return { level: id, name: LEVELS[i].name, next: next.name, toNext: Math.max(0, toNext) };
}

export interface Visto { by: string; at: string }

export interface RequirementProgress {
  id: number;
  earned: number;
  points: number;
  done: boolean;
  record: Values | null;
  visto: Visto | null;
}

export interface CardSummary {
  requirements: RequirementProgress[];
  main: number;
  bonus: number;
  total: number;
  done: number;
  level: LevelId;
  levelName: string;
  nextLevel: string | null;
  toNext: number;
}

export function summarize(records: Record<string, Values>, vistos: Record<string, Visto> = {}): CardSummary {
  const requirements = REQUIREMENTS.map((r) => {
    const record = records[String(r.id)] ?? null;
    const earned = scoreOf(r, record);
    return { id: r.id, earned, points: r.points, done: earned >= r.points, record, visto: vistos[String(r.id)] ?? null };
  });
  const main = requirements.slice(0, MAIN_COUNT);
  const bonusList = requirements.slice(MAIN_COUNT);
  const mainPts = main.reduce((s, x) => s + x.earned, 0);
  const bonus = Math.min(BONUS_CAP, bonusList.reduce((s, x) => s + x.earned, 0));
  const done = main.filter((x) => x.done).length;
  const l = levelFor(mainPts, done, bonus);
  return { requirements, main: mainPts, bonus, total: mainPts + bonus, done, level: l.level, levelName: l.name, nextLevel: l.next, toNext: l.toNext };
}

function shownValue(f: Field, raw: number | string): string {
  if (f.kind === 'quarter') return `${raw}º`;
  if (f.kind === 'pct') return `${raw}%`;
  if (f.kind === 'choice') return f.options!.find((o) => o.value === raw)?.label ?? String(raw);
  return String(raw);
}

/** Texto curto com os números da postagem (ex.: "Clubes representados: 12 · Total de clubes da região: 15"). */
export function describeValues(r: Requirement, v: Values): string {
  return r.fields
    .filter((f) => String(v[f.key] ?? '').trim() !== '')
    .map((f) => `${f.label}: ${shownValue(f, v[f.key])}`)
    .join(' · ');
}
