/** Datas sempre no fuso do campo (Recife, UTC-3, sem horário de verão). */
export const TZ = 'America/Recife';

const keyFmt = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });

export const pad2 = (n: number): string => String(n).padStart(2, '0');

/** "2027-03-13" no fuso de Recife */
export function dayKey(d: Date): string {
  return keyFmt.format(d);
}

/** Todos os dias (AAAA-MM-DD) que o intervalo toca, inclusive. */
export function daysOf(start: Date, end: Date, maxDays = 62): string[] {
  if (end.getTime() < start.getTime()) throw new Error('fim-antes-do-inicio');
  const last = dayKey(end);
  const out: string[] = [];
  let cur = new Date(start.getTime());
  for (;;) {
    const k = dayKey(cur);
    if (out[out.length - 1] !== k) out.push(k);
    if (k >= last) break;
    if (out.length > maxDays) throw new Error('periodo-longo');
    cur = new Date(cur.getTime() + 6 * 3600 * 1000);
  }
  return out;
}

export function monthsOf(days: string[]): string[] {
  return [...new Set(days.map((d) => d.slice(0, 7)))];
}

export function overlaps(aStart: Date, aEnd: Date, bStart: Date, bEnd: Date): boolean {
  return aStart.getTime() < bEnd.getTime() && bStart.getTime() < aEnd.getTime();
}

export function chunk<T>(arr: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

/** "13/03/2027" */
export function brDay(day: string): string {
  const [y, m, d] = day.split('-');
  return `${d}/${m}/${y}`;
}

/** Campos do formulário → ISO com o fuso de Recife. */
export function toIso(day: string, time: string): string {
  return `${day}T${time}:00-03:00`;
}

export function monthKey(y: number, m: number): string {
  return `${y}-${pad2(m)}`;
}

export function addMonths(y: number, m: number, delta: number): { y: number; m: number } {
  const t = y * 12 + (m - 1) + delta;
  return { y: Math.floor(t / 12), m: (t % 12) + 1 };
}

/** Dias entre duas chaves AAAA-MM-DD, inclusive (no máximo 62). */
export function daysBetween(startKey: string, endKey: string): string[] {
  const out: string[] = [];
  let d = new Date(`${startKey}T12:00:00Z`);
  const last = new Date(`${endKey}T12:00:00Z`);
  while (d.getTime() <= last.getTime() && out.length < 62) {
    out.push(d.toISOString().slice(0, 10));
    d = new Date(d.getTime() + 86400000);
  }
  return out;
}
