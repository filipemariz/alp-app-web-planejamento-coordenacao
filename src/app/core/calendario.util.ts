import { Evento } from './models';

export const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
export const CORES_MES = ['#C83232', '#9A4F2C', '#8A6510', '#5F6B1E', '#2E7D4B', '#1F5E3B', '#1F7A93', '#2A6A9E', '#2E5AA8', '#1E3A78', '#142652', '#9E2424'];
export const SEMANA = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
export const FASES = ['Recuperar e organizar', 'Fortalecer e desenvolver', 'Expandir e consolidar', 'Avaliar e projetar'];

export interface DiaCal {
  dia: number | null;
  iso: string;
}

export function iso(ano: number, mes: number, dia: number): string {
  return `${ano}-${String(mes + 1).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
}

/** Semanas do mês (domingo a sábado). mes: 0-11 */
export function semanasDoMes(ano: number, mes: number): DiaCal[][] {
  const primeiro = new Date(ano, mes, 1).getDay();
  const total = new Date(ano, mes + 1, 0).getDate();
  const dias: DiaCal[] = [];
  for (let i = 0; i < primeiro; i++) dias.push({ dia: null, iso: '' });
  for (let d = 1; d <= total; d++) dias.push({ dia: d, iso: iso(ano, mes, d) });
  while (dias.length % 7) dias.push({ dia: null, iso: '' });
  const semanas: DiaCal[][] = [];
  for (let i = 0; i < dias.length; i += 7) semanas.push(dias.slice(i, i + 7));
  return semanas;
}

export function formatarData(isoData: string): string {
  if (!isoData) return '';
  const [a, m, d] = isoData.split('-').map(Number);
  const dt = new Date(a, m - 1, d);
  return dt.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: 'short' });
}

function escaparIcs(t: string): string {
  return (t || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
}

/** Gera um arquivo .ics para importar no Google Agenda / celular */
export function gerarIcs(eventos: Evento[], nomeCal: string): string {
  const agora = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const linhas = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//ALPE Desbravadores//Planejamento 2027//PT', 'CALSCALE:GREGORIAN', `X-WR-CALNAME:${escaparIcs(nomeCal)}`];
  for (const ev of eventos) {
    const [a, m, d] = (ev.dataFim ?? ev.data).split('-').map(Number);
    const comHora = ev.diaInteiro === false && ev.horaInicio && ev.horaFim;
    const hora = (dia: string, h: string) => `;TZID=America/Recife:${dia.replace(/-/g, '')}T${h.replace(':', '')}00`;
    const fim = new Date(a, m - 1, d + 1);
    const fimStr = `${fim.getFullYear()}${String(fim.getMonth() + 1).padStart(2, '0')}${String(fim.getDate()).padStart(2, '0')}`;
    linhas.push(
      'BEGIN:VEVENT',
      `UID:${ev.id ?? Math.random().toString(36).slice(2)}@planejamento-alpe`,
      `DTSTAMP:${agora}`,
      comHora ? `DTSTART${hora(ev.data, ev.horaInicio!)}` : `DTSTART;VALUE=DATE:${ev.data.replace(/-/g, '')}`,
      comHora ? `DTEND${hora(ev.dataFim ?? ev.data, ev.horaFim!)}` : `DTEND;VALUE=DATE:${fimStr}`,
      `SUMMARY:${escaparIcs(ev.titulo)}`,
      `LOCATION:${escaparIcs(ev.local)}`,
      `DESCRIPTION:${escaparIcs('Responsável: ' + (ev.responsavel || '-') + ' · ' + ev.distrito)}`,
      'END:VEVENT',
    );
  }
  linhas.push('END:VCALENDAR');
  return linhas.join('\r\n');
}

export function baixarArquivo(conteudo: string, nome: string, tipo: string): void {
  const blob = new Blob([conteudo], { type: tipo });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nome;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
