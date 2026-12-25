/** Cores que o dono pode dar a um compromisso no calendário (paleta no estilo do Google Agenda). Sem cor = cor do nível. */
export const EVENT_COLORS = {
  tomate: { label: 'Tomate', bg: '#D50000', fg: '#fff' },
  flamingo: { label: 'Flamingo', bg: '#E67C73', fg: '#fff' },
  tangerina: { label: 'Tangerina', bg: '#F4511E', fg: '#fff' },
  banana: { label: 'Banana', bg: '#F6BF26', fg: '#1F2937' },
  salvia: { label: 'Sálvia', bg: '#33B679', fg: '#fff' },
  manjericao: { label: 'Manjericão', bg: '#0B8043', fg: '#fff' },
  pavao: { label: 'Pavão', bg: '#039BE5', fg: '#fff' },
  mirtilo: { label: 'Mirtilo', bg: '#3F51B5', fg: '#fff' },
  lavanda: { label: 'Lavanda', bg: '#7986CB', fg: '#fff' },
  uva: { label: 'Uva', bg: '#8E24AA', fg: '#fff' },
  grafite: { label: 'Grafite', bg: '#616161', fg: '#fff' },
} as const;

export type EventColor = keyof typeof EVENT_COLORS;
export const EVENT_COLOR_KEYS = Object.keys(EVENT_COLORS) as EventColor[];
