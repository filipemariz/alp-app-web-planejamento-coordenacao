import type { TipoCoordenador } from '../data/regioes';

export type Papel = 'coordenador' | 'geral' | 'diretor';

export interface Perfil {
  uid: string;
  username: string;
  nome: string;
  distrito: string;
  papel: Papel;
  /** Ausentes no administrador e em cadastros anteriores à escolha por lista */
  tipo?: TipoCoordenador;
  vaga?: string;
  /** Onde a pessoa atua. Preenchidos no cadastro ou no primeiro login depois da atualização. */
  regiao?: string | null;
  distritoId?: string | null;
  clubeId?: string | null;
  /** Ausente = ativo. Pendente: cadastrou-se sozinho e espera a coordenação geral. */
  status?: 'ativo' | 'pendente' | 'inativo';
  /** Já escolheu a própria senha. Falso ou ausente: ainda usa o ano de nascimento ou uma senha provisória. */
  senhaPropria?: boolean;
}

export interface Acao {
  oque: string;
  porque: string;
  onde: string;
  quando: string;
  quem: string;
  como: string;
  quanto: string;
  /** Data principal da ação (AAAA-MM-DD), usada para levar a ação ao calendário */
  data: string;
}

export interface MetaDistrito {
  meta: string;
  junho: string;
  dezembro: string;
}

export interface Swot {
  forcas: string[];
  fraquezas: string[];
  oportunidades: string[];
  ameacas: string[];
}

export interface Plano {
  distrito: string;
  coordenador: string;
  missaoAjustes: string;
  swot: Swot;
  prioridades: string[];
  metas: Record<string, MetaDistrito>;
  acoes: Acao[];
  compromisso: { aceito: boolean; nome: string; data: string };
  etapasConcluidas: string[];
}

export type Categoria = 'recuperacao' | 'ranking' | 'lideranca' | 'expansao' | 'reuniao' | 'evento' | 'treinamento' | 'acampamento' | 'outro';
export type Nivel = 'campo' | 'regiao' | 'distrito' | 'clube';
export type StatusEvento = 'pendente' | 'aprovado' | 'ajustes' | 'recusado' | 'cancelado';

export interface Evento {
  id?: string;
  uid: string;
  distrito: string;
  data: string; // AAAA-MM-DD
  titulo: string;
  local: string;
  responsavel: string;
  categoria: Categoria;
  // ----- Calendário por hierarquia (opcionais: datas antigas não têm) -----
  /** Último dia (AAAA-MM-DD). Igual a `data` se durar um dia. */
  dataFim?: string;
  diaInteiro?: boolean;
  horaInicio?: string;
  horaFim?: string;
  descricao?: string;
  /** Todos os dias e meses que a data ocupa, para as consultas */
  dias?: string[];
  meses?: string[];
  nivel?: Nivel;
  regiao?: string | null;
  distritoId?: string | null;
  clubeId?: string | null;
  donoNome?: string;
  /** Bloqueia a data para os níveis abaixo */
  travar?: boolean;
  cor?: string | null;
  status?: StatusEvento;
  revisadoPor?: string | null;
  notaRevisao?: string | null;
  convidados?: string[];
  respostas?: Record<string, 'sim' | 'nao'>;
  criadoEm?: string;
}

export const CATEGORIAS: { id: Categoria; nome: string; cor: string }[] = [
  { id: 'recuperacao', nome: 'Estancar fechamentos', cor: '#C83232' },
  { id: 'ranking', nome: 'Clube Excelente', cor: '#8A6510' },
  { id: 'lideranca', nome: 'Lideranças', cor: '#142652' },
  { id: 'expansao', nome: 'Expansão', cor: '#2E7D4B' },
  { id: 'reuniao', nome: 'Reunião / visita', cor: '#9A4F2C' },
  { id: 'evento', nome: 'Evento', cor: '#1F7A93' },
  { id: 'treinamento', nome: 'Treinamento', cor: '#2E5AA8' },
  { id: 'acampamento', nome: 'Acampamento', cor: '#5F6B1E' },
  { id: 'outro', nome: 'Outro', cor: '#4A5B68' },
];

export function corCategoria(c: Categoria): string {
  return CATEGORIAS.find((x) => x.id === c)?.cor ?? '#4A5B68';
}

export function acaoVazia(): Acao {
  return { oque: '', porque: '', onde: '', quando: '', quem: '', como: '', quanto: '', data: '' };
}

export function planoVazio(): Plano {
  return {
    distrito: '',
    coordenador: '',
    missaoAjustes: '',
    swot: { forcas: [''], fraquezas: [''], oportunidades: [''], ameacas: [''] },
    prioridades: ['', '', ''],
    metas: {},
    acoes: [acaoVazia()],
    compromisso: { aceito: false, nome: '', data: '' },
    etapasConcluidas: [],
  };
}

/** Ficha de um arquivo enviado. O conteúdo fica em anexos/{id}/partes. */
export interface Anexo {
  id: string;
  uid: string;
  /** Onde foi anexado: 'plano' ou 'evento:{id}' */
  ref: string;
  /** Nome legível de onde foi anexado, para o administrador */
  origem: string;
  nome: string;
  tipo: string;
  tamanho: number;
  partes: number;
  criadoEm: string;
}

/** Agenda de contatos: o mínimo que os outros precisam ver de cada pessoa (sem o nome de usuário). */
export interface Contato {
  uid: string;
  nome: string;
  cargo: Cargo;
  regiao: string | null;
  distritoId: string | null;
  clubeId: string | null;
  ativo: boolean;
}
export type Cargo = 'geral' | 'regional' | 'distrital' | 'diretor';

export interface Clube { id: string; nome: string; distritoId: string; regiao: string }

export type TipoMensagem = 'mensagem' | 'convite' | 'aprovacao' | 'decisao' | 'aviso';
export interface Mensagem {
  id: string;
  de: string;
  deNome: string;
  para: string[];
  assunto: string;
  corpo: string;
  tipo: TipoMensagem;
  lidoPor: string[];
  criadoEm: string;
  /** Id da primeira mensagem da conversa. Ausente = esta é a primeira. */
  conversa?: string;
  anexos?: Arquivo[];
  // Marcas de cada pessoa (ausentes até alguém marcar)
  estrelaPor?: string[];
  arquivadoPor?: string[];
  lixoPor?: string[];
}
/** Imagem ou documento enviado no chat ou no e-mail. Vai dentro da mensagem; o conteúdo fica em arquivos/{id}/partes. */
export interface Arquivo { id: string; nome: string; tipo: string; tamanho: number; partes: number }
/** Mensagem ainda não enviada. Só o dono vê. */
export interface Rascunho {
  /** Vazio = ainda não foi salvo */
  id: string;
  uid: string;
  para: string[];
  assunto: string;
  corpo: string;
  conversa: string | null;
  /** Autor da mensagem respondida: pode receber mesmo fora da linha de coordenação */
  respondeA: string | null;
  /** Arquivos do e-mail encaminhado, copiados no envio */
  anexos?: Arquivo[];
  atualizadoEm: string;
}

/** Onde um registro se encaixa na hierarquia */
export interface Escopo {
  nivel: Nivel;
  regiao: string | null;
  distritoId: string | null;
  clubeId: string | null;
}
export interface PlanoAnual extends Escopo {
  uid: string;
  nome: string;
  missao: string;
  visao: string;
  status: 'rascunho' | 'enviado' | 'aprovado' | 'ajustes';
  nota: string | null;
}
export interface Objetivo extends Escopo {
  id: string;
  uid: string;
  nome: string;
  titulo: string;
  meta: string;
  indicador: string;
  prazo: string;
  alvo: number;
  atual: number;
  alinhadoA: string;
  status: 'ativo' | 'excluido';
}
