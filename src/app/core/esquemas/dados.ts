import { Bytes, FieldValue, Timestamp } from 'firebase/firestore';
import { ObjectSchema, array, boolean, mixed, number, object, string } from 'yup';
import type { Chat, Fala } from '../chat.service';
import type { Curso } from '../cursos.service';
import type { Comentario, Postagem, Progresso } from '../excelente.service';
import type { Noticia } from '../noticias.service';
import { Acao, Anexo, Arquivo, CATEGORIAS, Cargo, Categoria, Clube, Contato, Evento, Mensagem, MetaDistrito, Nivel, Objetivo, Papel, Perfil, Plano, PlanoAnual, Rascunho, StatusEvento, TipoMensagem } from '../models';
import type { TipoCoordenador } from '../../data/regioes';
import type { Visto } from '../../regras/excelente';
import type { Permissoes } from '../../regras/permissoes';
import { CODIGO_VIDEO } from '../../regras/youtube';
import { DIA, id, idOuNulo, instancia, mapa, texto } from './base';

/*
 * Um par por coleção. "X" confere a leitura (só o formato); "XEntrada" confere a gravação (com os limites).
 * Os tipos vêm de models.ts: se um mudar sem o outro, o projeto não compila. Limites iguais aos do firestore.rules.
 */
const ids = (max: number) => array().of(id()).defined().max(max);
const lista = () => array().of(string().defined()).defined();
const listaOpcional = () => array().of(string().defined()).optional();
const dia = () => string().defined().matches(DIA);
const inteiro = () => number().defined().integer();
const momento = () => string().required().max(40);
const carimbo = () => instancia(FieldValue).defined();
const hora = () => instancia(Timestamp).defined();

const CARGOS: Cargo[] = ['geral', 'regional', 'distrital', 'diretor'];
const NIVEIS: Nivel[] = ['campo', 'regiao', 'distrito', 'clube'];
const lugar = { regiao: idOuNulo(), distritoId: idOuNulo(), clubeId: idOuNulo() };
const escopo = { nivel: string<Nivel>().oneOf(NIVEIS).defined(), ...lugar };

// ---------- Pessoas ----------
export const perfil: ObjectSchema<Omit<Perfil, 'uid'>> = object({
  username: id(), nome: string().required(), distrito: texto(),
  papel: string<Papel>().oneOf(['coordenador', 'geral', 'diretor']).defined(),
  tipo: string<TipoCoordenador>().oneOf(['regional', 'distrital']).optional(),
  vaga: string().optional(),
  regiao: string().nullable().optional(), distritoId: string().nullable().optional(), clubeId: string().nullable().optional(),
  status: string<'ativo' | 'pendente' | 'inativo'>().oneOf(['ativo', 'pendente', 'inativo']).optional(),
  senhaPropria: boolean().optional(),
});
export const perfilEntrada = perfil.shape({ username: string().required().min(3).max(30), nome: string().required().min(3).max(100), distrito: texto(120) }) as ObjectSchema<Omit<Perfil, 'uid'>>;
export const vagaEntrada: ObjectSchema<{ uid: string }> = object({ uid: id() });
export const contato: ObjectSchema<Omit<Contato, 'uid'>> = object({ nome: string().required(), cargo: string<Cargo>().oneOf(CARGOS).defined(), ...lugar, ativo: boolean().defined() });
export const contatoEntrada = contato;
export const clube: ObjectSchema<Omit<Clube, 'id'>> = object({ nome: string().required(), distritoId: id(), regiao: id() });
export const clubeEntrada = clube.shape({ nome: string().required().min(2).max(80), distritoId: id().matches(/^distrito-/), regiao: id().matches(/^regiao-[1-9]$/) }) as ObjectSchema<Omit<Clube, 'id'>>;

// ---------- Planejamento ----------
const acao = (max?: number): ObjectSchema<Acao> => object({ oque: texto(max), porque: texto(max), onde: texto(max), quando: texto(max), quem: texto(max), como: texto(max), quanto: texto(max), data: texto(10) });
const meta = (max?: number): ObjectSchema<MetaDistrito> => object({ meta: texto(max), junho: texto(max), dezembro: texto(max) });
const formaPlano = (max?: number, itens = 1000): ObjectSchema<Plano> => {
  const quadro = () => array().of(texto(max)).defined().max(itens);
  return object({
    distrito: texto(max), coordenador: texto(max), missaoAjustes: texto(max),
    swot: object({ forcas: quadro(), fraquezas: quadro(), oportunidades: quadro(), ameacas: quadro() }).defined(),
    prioridades: quadro(), metas: mapa(meta(max)).defined(), acoes: array().of(acao(max).defined()).defined().max(itens),
    compromisso: object({ aceito: boolean().defined(), nome: texto(max), data: texto(10) }).defined(),
    etapasConcluidas: quadro(),
  });
};
export const plano = formaPlano();
export const planoEntrada = formaPlano(5000, 200);

const SITUACAO_PLANO: PlanoAnual['status'][] = ['rascunho', 'enviado', 'aprovado', 'ajustes'];
export const planoAnual: ObjectSchema<PlanoAnual> = object({
  uid: id(), nome: string().required(), ...escopo, missao: texto(), visao: texto(),
  status: string<PlanoAnual['status']>().oneOf(SITUACAO_PLANO).defined(), nota: string().defined().nullable(),
});
export const planoAnualEntrada = planoAnual.shape({ missao: texto(2000).label('Missão'), visao: texto(2000).label('Visão'), nota: texto(1000).nullable().label('Comentário') }) as ObjectSchema<PlanoAnual>;
export const objetivo: ObjectSchema<Omit<Objetivo, 'id'>> = object({
  uid: id(), nome: string().required(), ...escopo, titulo: texto(), meta: texto(), indicador: texto(), prazo: texto(),
  alvo: number().defined(), atual: number().defined(), alinhadoA: texto(), status: string<Objetivo['status']>().oneOf(['ativo', 'excluido']).defined(),
});
export const objetivoEntrada = objetivo.shape({
  titulo: string().required().max(150).label('Objetivo'), meta: texto(300).label('Meta'), indicador: texto(200).label('Indicador'), prazo: texto(50).label('Prazo'),
  alvo: number().defined().min(0).label('Alvo'), atual: number().defined().min(0).label('Realizado'), alinhadoA: texto(200),
}) as ObjectSchema<Omit<Objetivo, 'id'>>;

// ---------- Calendário ----------
const SITUACAO_EVENTO: StatusEvento[] = ['pendente', 'aprovado', 'ajustes', 'recusado', 'cancelado'];
const resposta = string<'sim' | 'nao'>().oneOf(['sim', 'nao']).defined();
export const evento: ObjectSchema<Omit<Evento, 'id'>> = object({
  uid: id(), distrito: texto(), data: dia(), titulo: texto(), local: texto(), responsavel: texto(),
  categoria: string<Categoria>().oneOf(CATEGORIAS.map((c) => c.id)).defined(),
  dataFim: string().matches(DIA).optional(), diaInteiro: boolean().optional(), horaInicio: string().optional(), horaFim: string().optional(), descricao: string().optional(),
  dias: listaOpcional(), meses: listaOpcional(), nivel: string<Nivel>().oneOf(NIVEIS).optional(),
  regiao: string().nullable().optional(), distritoId: string().nullable().optional(), clubeId: string().nullable().optional(), donoNome: string().optional(),
  travar: boolean().optional(), cor: string().nullable().optional(), status: string<StatusEvento>().oneOf(SITUACAO_EVENTO).optional(),
  revisadoPor: string().nullable().optional(), notaRevisao: string().nullable().optional(), convidados: listaOpcional(), respostas: mapa(resposta).optional(), criadoEm: string().optional(),
});
const relogio = () => string().defined().matches(/^([0-2]\d:[0-5]\d)?$/);
export const eventoEntrada = evento.shape({
  titulo: string().required().max(200).label('Nome da atividade'), distrito: texto(120), local: texto(300).label('Local'), responsavel: texto(200).label('Responsável'), descricao: texto(2000).label('Descrição'),
  dataFim: dia(), diaInteiro: boolean().defined(), horaInicio: relogio().label('Início'), horaFim: relogio().label('Término'),
  dias: array().of(dia()).defined().min(1).max(31), meses: array().of(string().defined().matches(/^20\d{2}-\d{2}$/)).defined().min(1).max(3), ...escopo,
  donoNome: string().required().max(100), travar: boolean().defined(), cor: string().defined().nullable().max(20), status: string<StatusEvento>().oneOf(SITUACAO_EVENTO).defined(),
  revisadoPor: idOuNulo(), notaRevisao: texto(1000).nullable().label('Comentário'), convidados: ids(20).label('Convidados'), respostas: mapa(resposta).defined(), criadoEm: momento(),
}) as ObjectSchema<Omit<Evento, 'id'>>;
/** Datas antigas podem não ter estes textos */
export const prepararEvento = (d: object) => ({ distrito: '', local: '', responsavel: '', categoria: 'outro', ...d });

// ---------- Arquivos ----------
const MAX_BYTES = 5 * 1024 * 1024;
export const arquivo: ObjectSchema<Arquivo> = object({
  id: id().matches(/^[^/]+$/), nome: string().required().max(200), tipo: texto(200), tamanho: inteiro().min(1).max(MAX_BYTES), partes: inteiro().min(1).max(8),
});
/** Uma ficha malformada é ignorada, sem esconder a mensagem inteira. */
export const fichasCertas = (l: unknown): Arquivo[] => (Array.isArray(l) ? l : []).filter((a): a is Arquivo => arquivo.isValidSync(a, { strict: true }));
export const comFichas = (d: object) => ({ ...d, anexos: fichasCertas((d as { anexos?: unknown }).anexos) });

export interface FichaArquivo extends Omit<Arquivo, 'id'> { uid: string; para: string[]; canal: string | null; criadoEm: string }
const formaArquivo = { nome: string().required().max(200), tipo: string().required().max(200), tamanho: inteiro().min(1).max(MAX_BYTES), partes: inteiro().min(1).max(8), criadoEm: momento() };
export const fichaArquivo: ObjectSchema<FichaArquivo> = object({ uid: id(), para: ids(250), canal: idOuNulo(), ...formaArquivo });
export const fichaArquivoEntrada = fichaArquivo;
export const anexo: ObjectSchema<Omit<Anexo, 'id'>> = object({ uid: id(), ref: texto(), origem: texto(), ...formaArquivo });
export const anexoEntrada = anexo.shape({ ref: string().required().max(200), origem: texto(200) }) as ObjectSchema<Omit<Anexo, 'id'>>;

const pedaco = (max: number) => instancia(Bytes).defined().test('tamanho', 'Arquivo grande demais.', (b) => !(b instanceof Bytes) || b.toUint8Array().length <= max);
export const parte: ObjectSchema<{ dados: Bytes }> = object({ dados: instancia(Bytes).defined() });
export const parteEntrada: ObjectSchema<{ uid: string; dados: Bytes }> = object({ uid: id(), dados: pedaco(700 * 1024) });
export const parteArquivoEntrada: ObjectSchema<{ uid: string; dados: Bytes; para: string[]; canal: string | null }> = object({ uid: id(), dados: pedaco(700 * 1024), para: ids(250), canal: idOuNulo() });
export const fotoPerfilEntrada: ObjectSchema<{ dados: Bytes; em: string }> = object({ dados: pedaco(100 * 1024), em: momento() });

// ---------- E-mail ----------
const anexos = () => array().of(arquivo.defined()).max(5).optional();
export const mensagem: ObjectSchema<Omit<Mensagem, 'id'>> = object({
  de: id(), deNome: texto(), para: lista(), assunto: texto(), corpo: texto(),
  tipo: string<TipoMensagem>().oneOf(['mensagem', 'convite', 'aprovacao', 'decisao', 'aviso']).defined(),
  lidoPor: lista(), criadoEm: string().required(), conversa: string().optional(), anexos: anexos(), estrelaPor: listaOpcional(), arquivadoPor: listaOpcional(), lixoPor: listaOpcional(),
});
export const mensagemEntrada = mensagem.shape({
  deNome: string().required().max(100), para: ids(250).min(1).label('Destinatários'), assunto: string().required().max(250).label('Assunto'), corpo: texto(6000).label('Texto'),
  lidoPor: ids(0), criadoEm: momento(), conversa: id().optional(),
}) as ObjectSchema<Omit<Mensagem, 'id'>>;
export const rascunho: ObjectSchema<Omit<Rascunho, 'id'>> = object({
  uid: id(), para: lista(), assunto: texto(), corpo: texto(), conversa: string().defined().nullable(), respondeA: string().defined().nullable(), anexos: anexos(), atualizadoEm: string().required(),
});
export const rascunhoEntrada = rascunho.shape({ para: ids(250), assunto: texto(250).label('Assunto'), corpo: texto(6000).label('Texto'), conversa: idOuNulo(), respondeA: idOuNulo(), atualizadoEm: momento() }) as ObjectSchema<Omit<Rascunho, 'id'>>;

// ---------- Chat ----------
export const conversa: ObjectSchema<Omit<Chat, 'id'>> = object({ pessoas: ids(2).min(2), ultima: texto(), ultimaDe: id(), ultimaEm: hora(), lidoEm: mapa(hora()).defined() });
export const conversaEntrada: ObjectSchema<{ pessoas: string[]; ultima: string; ultimaDe: string; ultimaEm: FieldValue; lidoEm: Record<string, FieldValue> }> =
  object({ pessoas: ids(2).min(2), ultima: string().required().max(120), ultimaDe: id(), ultimaEm: carimbo(), lidoEm: mapa(carimbo()).defined() });
export const canal: ObjectSchema<{ ultimaDe: string; ultimaEm: Timestamp }> = object({ ultimaDe: id(), ultimaEm: hora() });
export const canalEntrada: ObjectSchema<{ ultimaDe: string; ultimaEm: FieldValue }> = object({ ultimaDe: id(), ultimaEm: carimbo() });
export const leituras = mapa(hora()).defined();
export const fala: ObjectSchema<Omit<Fala, 'id' | 'enviando'>> = object({ de: id(), texto: texto(), anexos: anexos(), criadoEm: hora() });
export const falaEntrada: ObjectSchema<{ de: string; texto: string; anexos?: Arquivo[]; criadoEm: FieldValue }> =
  object({ de: id(), texto: texto(2000).label('Mensagem'), anexos: anexos(), criadoEm: carimbo() });

// ---------- Comunidade, Excelente e notícias ----------
const valor = mixed<number | string>((v): v is number | string => typeof v === 'string' || (typeof v === 'number' && Number.isFinite(v))).defined();
const valores = () => mapa(valor);
const visita = object({ momento: string<'agenda' | 'relato'>().oneOf(['agenda', 'relato']).defined(), clube: string().required().max(120), data: dia(), hora: relogio(), local: texto(200) });
export const postagem: ObjectSchema<Omit<Postagem, 'id'>> = object({
  reqId: inteiro().min(0), uid: id(), nome: texto(), regiao: idOuNulo(), lugar: string().optional(), visita: visita.optional().default(undefined),
  legenda: texto(), fotos: lista(), valores: valores().defined(), status: string<Postagem['status']>().oneOf(['pendente', 'validada', 'ajustes', 'publicada']).defined(),
  pontos: number().defined(), curtidas: lista(), comentarios: inteiro(), nota: string().defined().nullable(), validadoPor: string().defined().nullable(), validadoEm: string().defined().nullable(), criadoEm: string().required(),
});
export const postagemEntrada = postagem.shape({
  reqId: inteiro().min(0).max(17), nome: string().required().max(100), lugar: string().max(120).optional(), legenda: texto(2200).label('Legenda'), fotos: ids(5).label('Fotos'),
  curtidas: ids(0), nota: texto(1000).nullable().label('Comentário'), validadoPor: texto(100).nullable(), validadoEm: momento().nullable(), criadoEm: momento(),
}) as ObjectSchema<Omit<Postagem, 'id'>>;
export const comentario: ObjectSchema<Omit<Comentario, 'id'>> = object({ postId: id(), uid: id(), nome: texto(), texto: texto(), criadoEm: string().required() });
export const comentarioEntrada = comentario.shape({ nome: string().required().max(100), texto: string().required().max(1000).label('Comentário'), criadoEm: momento() }) as ObjectSchema<Omit<Comentario, 'id'>>;
const visto: ObjectSchema<Visto> = object({ by: texto(), at: texto() });
export const progresso: ObjectSchema<Progresso> = object({ uid: id(), nome: texto(), regiao: id(), registros: mapa(valores().defined()).defined(), vistos: mapa(visto).defined() });
export const progressoEntrada = progresso;
export const noticia: ObjectSchema<Omit<Noticia, 'id' | 'arquivo'>> = object({ titulo: string().required(), data: dia(), dataFim: dia(), local: texto(), texto: texto(), foto: idOuNulo(), uid: id(), criadoEm: texto() });
export const noticiaEntrada = noticia.shape({ titulo: string().required().max(120).label('Evento'), local: texto(200).label('Local'), texto: texto(2000).label('Texto'), criadoEm: momento() }) as ObjectSchema<Omit<Noticia, 'id' | 'arquivo'>>;

// ---------- Permissões ----------
const quemDeu = () => string().max(200).optional();
export const permissoes: ObjectSchema<Permissoes> = object({ itens: object({ cursos: quemDeu(), noticias: quemDeu(), clubes: quemDeu(), visto: quemDeu() }).defined(), em: texto() });
export const permissoesEntrada = permissoes.shape({ em: momento() }) as ObjectSchema<Permissoes>;

// ---------- Estudos ----------
type CursoGravado = Omit<Curso, 'id' | 'arte' | 'exemplo'>;
const aula = object({ titulo: string().required(), video: string().defined().nullable().matches(CODIGO_VIDEO), minutos: number().defined().nullable().integer() });
export const curso: ObjectSchema<CursoGravado> = object({ titulo: string().required(), trilha: string().required(), descricao: texto(), publico: texto(), foto: idOuNulo(), aulas: array().of(aula).defined(), destaque: boolean().defined(), uid: id(), criadoEm: texto() });
export const cursoEntrada = curso.shape({
  titulo: string().required().max(120).label('Nome do curso'), trilha: string().required().max(60).label('Trilha'), descricao: texto(2000).label('Descrição'), publico: texto(120).label('Para quem é'),
  aulas: array().of(aula.shape({ titulo: string().required().max(120).label('Título da aula'), minutos: number().defined().nullable().integer().min(1).max(600).label('Minutos') })).defined().max(60).label('Aulas'), criadoEm: momento(),
}) as ObjectSchema<CursoGravado>;
