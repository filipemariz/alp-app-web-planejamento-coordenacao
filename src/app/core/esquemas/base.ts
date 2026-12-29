import { signal } from '@angular/core';
import { DocumentData, DocumentSnapshot, QuerySnapshot, SnapshotOptions } from 'firebase/firestore';
import { AnyObject, InferType, ObjectSchema, Schema, ValidationError, mixed, setLocale, string } from 'yup';
import { Aviso } from '../erros';

/*
 * Tudo o que entra e sai do banco passa por aqui:
 *   entrada()            antes de gravar: rígida, com limites e sem campos a mais. Se falhar, nada é gravado.
 *   lerLista(), lerDoc() depois de ler: confere os tipos. Registros antigos podem não ter os campos novos.
 *   formulario()         o que a pessoa digitou: devolve a primeira mensagem pronta para a tela.
 * Os valores com problema nunca vão para o console, só o nome do campo: podem ser mensagens privadas.
 */
setLocale({
  mixed: {
    default: '${path}: valor inválido.', required: 'Preencha: ${path}.', defined: 'Falta: ${path}.', notNull: 'Falta: ${path}.',
    oneOf: '${path}: opção inválida.', notType: '${path}: tipo inválido.',
  },
  string: { min: '${path}: use pelo menos ${min} caracteres.', max: '${path}: use até ${max} caracteres.', matches: '${path}: formato inválido.' },
  number: { min: '${path}: o mínimo é ${min}.', max: '${path}: o máximo é ${max}.', integer: '${path}: use um número inteiro.' },
  array: { min: '${path}: escolha pelo menos ${min}.', max: '${path}: no máximo ${max}.' },
  object: { noUnknown: 'Campo desconhecido: ${unknown}.' },
});

// ---------- Peças ----------
export const DIA = /^20\d{2}-\d{2}-\d{2}$/;
export const texto = (max?: number) => (max ? string().defined().max(max) : string().defined());
export const id = () => string().required().max(200);
export const idOuNulo = () => string().defined().nullable().max(200);
/** Objeto feito por uma classe: Bytes, Timestamp, FieldValue (hora do servidor). */
export const instancia = <T extends object>(classe: Function & { prototype: T }) => mixed<T>((v): v is T => v instanceof classe);
/** Objeto com chaves livres (ex.: uid → resposta), conferindo cada valor. */
export const mapa = <S extends Schema>(valor: S) =>
  mixed<Record<string, InferType<S>>>((v): v is Record<string, InferType<S>> => !!v && typeof v === 'object' && !Array.isArray(v))
    .test('valores', '${path}: valor inválido.', (v) => !v || Object.values(v).every((x) => x !== undefined && valor.isValidSync(x, { strict: true })));

/** A ordem do yup troca campos de nome parecido (data e dataFim): vale a ordem do esquema. */
function primeiro(e: ValidationError, esquema: Schema<unknown>): ValidationError {
  const ordem = Object.keys((esquema as unknown as { fields?: object }).fields ?? {});
  const lugar = (x: ValidationError) => ordem.indexOf((x.path ?? '').split(/[.[]/)[0]);
  // Conferências do formulário inteiro (sem campo) ficam por último.
  const peso = (x: ValidationError) => (lugar(x) < 0 ? ordem.length : lugar(x));
  return [...e.inner].sort((a, b) => peso(a) - peso(b))[0] ?? e;
}
const campos = (e: ValidationError) => [...new Set((e.inner.length ? e.inner : [e]).map((x) => x.path || '(registro)'))].join(', ');

// ---------- Entrada ----------
/**
 * Confere antes de gravar. Não converte nada: o que passa é exatamente o que vai para o banco.
 * "antigos": aceita campos a mais, para regravar inteiro um registro antigo sem perder nem travar nada.
 */
export function entrada<T extends AnyObject>(esquema: ObjectSchema<T>, dados: T, antigos = false): T {
  try {
    (antigos ? esquema : esquema.noUnknown()).validateSync(dados, { strict: true, abortEarly: false });
    return dados;
  } catch (e) {
    if (!(e instanceof ValidationError)) throw e;
    console.error('Gravação recusada. Campos:', campos(e));
    throw new Aviso(primeiro(e, esquema).message);
  }
}

/** null = tudo certo; senão, a primeira mensagem, na ordem em que os campos aparecem. */
export function problema(esquema: Schema<unknown>, dados: unknown): string | null {
  try { esquema.validateSync(dados, { strict: true, abortEarly: false }); return null; } catch (e) {
    if (e instanceof ValidationError) return primeiro(e, esquema).message;
    throw e;
  }
}
/** Todas as mensagens, para conferir arquivos importados. */
export function problemasDe(esquema: Schema<unknown>, dados: unknown): string[] {
  try { esquema.validateSync(dados, { strict: true, abortEarly: false }); return []; } catch (e) {
    if (e instanceof ValidationError) return e.errors;
    throw e;
  }
}
export function formulario(esquema: Schema<unknown>, dados: unknown): void {
  const m = problema(esquema, dados);
  if (m) throw new Aviso(m);
}

// ---------- Saída ----------
/** Registros que não passaram na conferência e ficaram de fora das listas. O menu mostra o aviso. */
export const ignorados = signal<ReadonlySet<string>>(new Set());

interface Opcoes extends SnapshotOptions {
  /** Completa registros antigos antes de conferir */
  preparar?: (d: DocumentData) => DocumentData;
}
function conferir<T>(d: DocumentSnapshot, esquema: Schema<T>, o: Opcoes): T | undefined {
  const bruto = d.data(o)!;
  const dados = o.preparar ? o.preparar(bruto) : bruto;
  const chave = d.ref.path;
  try {
    esquema.validateSync(dados, { strict: true, abortEarly: false });
    if (ignorados().has(chave)) ignorados.update((s) => new Set([...s].filter((x) => x !== chave)));
    return dados as T;
  } catch (e) {
    if (!(e instanceof ValidationError)) throw e;
    if (!ignorados().has(chave)) console.error(`Registro inválido em ${d.ref.parent.path}/${d.id}. Campos:`, campos(e));
    return undefined;
  }
}

/** Um registro ruim não derruba a lista: fica de fora, e a pessoa é avisada. */
export function lerLista<T>(r: QuerySnapshot, esquema: Schema<T>, o: Opcoes = {}): (T & { id: string })[] {
  const ruins: string[] = [];
  const lista = r.docs.flatMap((d) => {
    const x = conferir(d, esquema, o);
    if (x === undefined) { ruins.push(d.ref.path); return []; }
    return [{ ...x, id: d.id }];
  });
  if (ruins.some((x) => !ignorados().has(x))) ignorados.update((s) => new Set([...s, ...ruins]));
  return lista;
}

/** null = não existe. Se existe com problema, para tudo: seguir como vazio poderia apagar os dados ao salvar. */
export function lerDoc<T>(d: DocumentSnapshot, esquema: Schema<T>, o: Opcoes = {}): T | null {
  if (!d.exists()) return null;
  const x = conferir(d, esquema, o);
  if (x === undefined) throw new Aviso('Este registro está com dados inválidos no banco. Nada foi alterado. Fale com a coordenação geral.');
  return x;
}
