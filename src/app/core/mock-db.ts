import { Evento, Perfil, Plano, acaoVazia, planoVazio } from './models';

/**
 * Banco de dados MOCKADO para testes locais (sem Firebase).
 * Os dados ficam no localStorage do navegador; para recomeçar do zero,
 * rode no console: localStorage.removeItem('mock-db')
 */

export interface UsuarioMock {
  uid: string;
  username: string;
  /** Ano de nascimento — funciona como "senha" */
  ano: string;
}

interface Banco {
  contas: UsuarioMock[];
  users: Record<string, Omit<Perfil, 'uid'>>;
  planos: Record<string, Partial<Plano>>;
  eventos: Record<string, Evento>;
  sessao: string | null;
}

const CHAVE = 'mock-db';

function seed(): Banco {
  const planoMaria: Plano = {
    ...planoVazio(),
    distrito: 'Região Recife Norte',
    coordenador: 'Maria da Silva',
    missaoAjustes: 'Fortalecer os clubes existentes e abrir novos clubes em igrejas sem ministério.',
    swot: {
      forcas: ['Diretoria engajada', 'Boa estrutura de igrejas'],
      fraquezas: ['Poucos instrutores de especialidades'],
      oportunidades: ['Escolas adventistas na região'],
      ameacas: ['Rotatividade de diretores'],
    },
    prioridades: ['Recuperar clubes fechados', 'Formar novas lideranças', 'Clube Excelente'],
    acoes: [
      {
        ...acaoVazia(),
        oque: 'Treinamento de diretoria',
        porque: 'Capacitar novos líderes',
        onde: 'IASD Central',
        quando: 'Março',
        quem: 'Coordenação distrital',
        como: 'Encontro presencial',
        quanto: 'R$ 500,00',
        data: '2027-03-14',
      },
    ],
    etapasConcluidas: [],
  };

  return {
    contas: [
      { uid: 'u-admin', username: 'admin', ano: '1980' },
      { uid: 'u-maria', username: 'maria.silva', ano: '1985' },
      { uid: 'u-joao', username: 'joao.souza', ano: '1990' },
    ],
    users: {
      'u-admin': { username: 'admin', nome: 'Coordenação Geral', distrito: 'Associação', papel: 'geral' },
      'u-maria': { username: 'maria.silva', nome: 'Maria da Silva', distrito: 'Região Recife Norte', papel: 'coordenador' },
      'u-joao': { username: 'joao.souza', nome: 'João Souza', distrito: 'Região Olinda', papel: 'coordenador' },
    },
    planos: { 'u-maria': planoMaria },
    eventos: {
      'ev-1': { id: 'ev-1', uid: 'u-maria', distrito: 'Região Recife Norte', data: '2027-03-14', titulo: 'Treinamento de diretoria', local: 'IASD Central', responsavel: 'Maria', categoria: 'lideranca' },
      'ev-2': { id: 'ev-2', uid: 'u-maria', distrito: 'Região Recife Norte', data: '2027-05-22', titulo: 'Campori distrital', local: 'Sítio Esperança', responsavel: 'Diretores', categoria: 'evento' },
      'ev-3': { id: 'ev-3', uid: 'u-joao', distrito: 'Região Olinda', data: '2027-04-10', titulo: 'Visita aos clubes', local: 'Olinda', responsavel: 'João', categoria: 'reuniao' },
    },
    sessao: null,
  };
}

function carregar(): Banco {
  try {
    const raw = localStorage.getItem(CHAVE);
    if (raw) return JSON.parse(raw) as Banco;
  } catch {}
  const b = seed();
  gravar(b);
  return b;
}

function gravar(b: Banco) {
  try {
    localStorage.setItem(CHAVE, JSON.stringify(b));
  } catch {}
}

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));
const atraso = () => new Promise<void>((r) => setTimeout(r, 150));

export const mockDb = {
  async ler<T>(fn: (b: Banco) => T): Promise<T> {
    await atraso();
    return clone(fn(carregar()));
  },
  async escrever<T>(fn: (b: Banco) => T): Promise<T> {
    await atraso();
    const b = carregar();
    const r = fn(b);
    gravar(b);
    return clone(r);
  },
  novoId(prefixo = 'id'): string {
    return `${prefixo}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  },
};
