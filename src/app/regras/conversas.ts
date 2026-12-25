import type { Mensagem } from '../core/models';

/** Caixa de mensagens no estilo de um correio: pastas, conversas e busca. Sem DOM e sem banco. */
export type Pasta = 'entrada' | 'estrela' | 'enviadas' | 'rascunhos' | 'arquivadas' | 'lixeira';

/** Marcas de cada pessoa na mensagem. Valem só para quem marcou. */
export type Marca = 'lidoPor' | 'estrelaPor' | 'arquivadoPor' | 'lixoPor';

export interface Conversa {
  id: string;
  /** Da mais antiga para a mais nova */
  mensagens: Mensagem[];
  ultima: Mensagem;
  assunto: string;
  naoLida: boolean;
  estrela: boolean;
}

export const marcada = (m: Mensagem, marca: Marca, uid: string) => !!m[marca]?.includes(uid);
export const recebida = (m: Mensagem, uid: string) => m.para.includes(uid);
export const naoLida = (m: Mensagem, uid: string) => recebida(m, uid) && !marcada(m, 'lidoPor', uid);
export const naEntrada = (m: Mensagem, uid: string) => recebida(m, uid) && !marcada(m, 'arquivadoPor', uid) && !marcada(m, 'lixoPor', uid);
export const idConversa = (m: Mensagem) => m.conversa ?? m.id;
export const semPrefixo = (assunto: string) => assunto.replace(/^((re|enc):\s*)+/i, '');

/** Junta as mensagens em conversas, da mais recente para a mais antiga. "todas" = tudo fora da lixeira. */
export function agrupar(mensagens: Mensagem[], uid: string, pasta: Exclude<Pasta, 'rascunhos'> | 'todas'): Conversa[] {
  const grupos = new Map<string, Mensagem[]>();
  for (const m of mensagens) {
    if (marcada(m, 'lixoPor', uid) !== (pasta === 'lixeira')) continue;
    const id = idConversa(m);
    grupos.set(id, [...(grupos.get(id) ?? []), m]);
  }
  const cabe = (ms: Mensagem[]) => {
    if (pasta === 'entrada') return ms.some((m) => naEntrada(m, uid));
    if (pasta === 'enviadas') return ms.some((m) => m.de === uid);
    if (pasta === 'estrela') return ms.some((m) => marcada(m, 'estrelaPor', uid));
    if (pasta === 'arquivadas') return ms.some((m) => marcada(m, 'arquivadoPor', uid)) && !ms.some((m) => naEntrada(m, uid));
    return true;
  };
  return [...grupos].filter(([, ms]) => cabe(ms)).map(([id, ms]) => {
    const ordem = [...ms].sort((a, b) => a.criadoEm.localeCompare(b.criadoEm));
    return {
      id, mensagens: ordem, ultima: ordem[ordem.length - 1], assunto: ordem.length > 1 ? semPrefixo(ordem[0].assunto) : ordem[0].assunto,
      naoLida: ms.some((m) => naoLida(m, uid)), estrela: ms.some((m) => marcada(m, 'estrelaPor', uid)),
    };
  }).sort((a, b) => b.ultima.criadoEm.localeCompare(a.ultima.criadoEm));
}

const simples = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Todas as palavras precisam aparecer no assunto, no texto ou nos nomes. Ignora acentos. */
export function combina(termo: string, ...textos: string[]): boolean {
  const tudo = simples(textos.join(' '));
  return simples(termo).split(/\s+/).filter(Boolean).every((p) => tudo.includes(p));
}

/** Para quem vai a resposta. "todos" inclui os outros destinatários. */
export function destinatarios(m: Mensagem, uid: string, todos: boolean): string[] {
  const base = m.de === uid ? m.para : todos ? [m.de, ...m.para] : [m.de];
  return [...new Set(base)].filter((u) => u !== uid);
}

const zona = 'America/Recife';
const diaDe = new Intl.DateTimeFormat('pt-BR', { timeZone: zona, day: '2-digit', month: '2-digit', year: 'numeric' });
const horaDe = new Intl.DateTimeFormat('pt-BR', { timeZone: zona, hour: '2-digit', minute: '2-digit' });
const curtaDe = new Intl.DateTimeFormat('pt-BR', { timeZone: zona, day: 'numeric', month: 'short' });
/** Hoje mostra a hora; no mesmo ano, dia e mês; antes disso, a data completa. */
export function quandoCurto(iso: string, agora = new Date()): string {
  const d = new Date(iso);
  const [dia, hoje] = [diaDe.format(d), diaDe.format(agora)];
  if (dia === hoje) return horaDe.format(d);
  return dia.slice(-4) === hoje.slice(-4) ? curtaDe.format(d).replace(' de ', ' ').replace('.', '') : dia;
}
