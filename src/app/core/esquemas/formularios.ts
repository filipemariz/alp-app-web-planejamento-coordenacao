import { array, boolean, mixed, number, object, ref, string } from 'yup';
import { daysBetween } from '../../regras/datas';
import type { Field, Requirement } from '../../regras/excelente';
import type { DadosEvento } from '../eventos.service';
import type { Visita } from '../excelente.service';
import type { Cargo } from '../models';
import { codigoVideo } from '../../regras/youtube';
import { DIA } from './base';

/** O que a pessoa digita. As mensagens vão direto para a tela, na ordem dos campos. */

/** Texto obrigatório: só espaços não vale. */
const cheio = (msg: string, min = 1) => string().defined(msg).test('cheio', msg, (v) => (v ?? '').trim().length >= min);
const escolha = (msg: string) => string().required(msg);

// ---------- Acesso ----------
export const normalizarUsuario = (u: string) => u.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, '.');
const COMUNS = ['password', 'qwerty', 'senha123', 'senha2027', 'mudar123', 'abc12345', 'abcd1234', 'desbravador', 'campori', 'adventista'];
const facil = (senha: string) => {
  const s = senha.toLowerCase();
  return new Set(s).size < 4 || s.startsWith('dbv-') || COMUNS.some((c) => s.startsWith(c) && s.length < c.length + 5);
};
const REGRA_USUARIO = 'No nome de usuário, use de 3 a 30 caracteres: letras, números, ponto, hífen ou sublinhado.';
export const usuario = string().defined().test('usuario', REGRA_USUARIO, (v) => {
  const u = normalizarUsuario(v ?? '');
  return /^[a-z0-9_-]+(\.[a-z0-9_-]+)*$/.test(u) && u.length >= 3 && u.length <= 30;
});
export const senhaNova = string().defined()
  .test('senha', (v, ctx) => {
    const s = v ?? '', u = normalizarUsuario(String(ctx.parent?.username ?? ''));
    const message = s.length < 8 ? 'A senha precisa ter pelo menos 8 caracteres.'
      : s.length > 100 ? 'A senha pode ter até 100 caracteres.'
      : !/\p{L}/u.test(s) ? 'A senha precisa ter pelo menos uma letra.'
      : facil(s) ? 'Essa senha é muito fácil de adivinhar. Escolha outra.'
      : u && s.toLowerCase().includes(u) ? 'A senha não pode ter o seu nome de usuário.' : '';
    return message ? ctx.createError({ message }) : true;
  });
const senha = escolha('Informe a senha.');
export const entrarForm = object({ username: usuario, senha });
export const cadastroForm = object({
  username: usuario, nome: cheio('Informe seu nome.', 3).max(100, 'O nome pode ter até 100 caracteres.'),
  tipo: escolha('Informe se você é coordenador(a) distrital ou regional.'),
  vaga: string().when('tipo', ([t], s) => s.required(t === 'regional' ? 'Escolha a sua região.' : 'Escolha o seu distrito.')),
  senha: senhaNova, repetida: string().oneOf([ref('senha')], 'As duas senhas estão diferentes.'),
});
export const trocaSenhaForm = object({
  username: string().defined(), senha: senhaNova, repetida: string().oneOf([ref('senha')], 'As duas senhas novas estão diferentes.'),
  pedirAtual: boolean().defined(), atual: string().defined().when('pedirAtual', { is: true, then: (s) => s.required('Informe a senha atual.') }),
});

// ---------- Cadastros da coordenação geral ----------
export const usuarioForm = object({
  nome: cheio('Informe o nome.', 3).max(100, 'O nome pode ter até 100 caracteres.'),
  cargo: string<Cargo>().oneOf(['geral', 'regional', 'distrital', 'diretor'], 'Escolha a função.').defined(),
  vaga: string().when('cargo', ([c], s) => (c === 'regional' ? s.required('Escolha a região.') : c === 'distrital' ? s.required('Escolha o distrito.') : s)),
  clubeId: string().when('cargo', { is: 'diretor', then: (s) => s.required('Escolha o clube.') }),
});
export const clubeForm = object({ nome: cheio('Escreva o nome do clube.', 2).max(80, 'O nome do clube pode ter até 80 caracteres.'), distritoId: escolha('Escolha o distrito.') });
export const notaForm = string().defined().max(1000, 'O comentário pode ter até 1000 caracteres.');

// ---------- Calendário ----------
export const eventoForm = object({
  titulo: cheio('Escreva o nome da atividade.').max(200, 'O nome da atividade pode ter até 200 caracteres.'),
  data: string().defined().matches(DIA, 'Escolha a data.'),
  dataFim: string().defined().matches(DIA, 'Escolha a data do fim.')
    .test('ordem', 'O fim precisa ser depois do início.', (v, c) => (v ?? '') >= c.parent.data)
    .test('duracao', 'Uma atividade pode durar no máximo 31 dias.', (v, c) => !DIA.test(v ?? '') || !DIA.test(c.parent.data) || daysBetween(c.parent.data, v!).length <= 31),
  horaFim: string().test('horas', 'Confira os horários: o término precisa ser depois do início.', (_, c) => {
    const d = c.parent as DadosEvento;
    return d.diaInteiro || (!!d.horaInicio && !!d.horaFim && (d.data !== d.dataFim || d.horaFim > d.horaInicio));
  }),
  convidados: array().max(20, 'Convide até 20 pessoas.'),
});

// ---------- Objetivos e planejamento ----------
const NUMERO = 'Alvo e realizado precisam ser números a partir de zero.';
const quantidade = () => number().typeError(NUMERO).required(NUMERO).min(0, NUMERO);
export const objetivoForm = object({ titulo: cheio('Escreva o objetivo.'), alvo: quantidade(), atual: quantidade() });
const FALTA = 'Preencha e salve a missão e a visão antes de enviar.';
export const enviarPlanoForm = object({ missao: cheio(FALTA), visao: cheio(FALTA) });
const COMPROMISSO = 'Marque o compromisso e escreva o nome do coordenador(a).';
export const compromissoForm = object({ aceito: boolean().defined().oneOf([true], COMPROMISSO), nome: cheio(COMPROMISSO) });
const ACAO = 'Preencha “O quê?” e a data da ação para enviá-la ao calendário.';
export const acaoForm = object({ oque: cheio(ACAO), data: escolha(ACAO) });

// ---------- E-mail, comunidade e notícias ----------
const EMAIL = 'Preencha o assunto e o texto do e-mail.';
export const emailForm = object({
  para: array().min(1, 'Escolha ao menos um destinatário.').max(250, 'Escolha até 250 destinatários.'), assunto: cheio(EMAIL), arquivos: number().defined(),
  corpo: string().defined().test('corpo', EMAIL, (v, c) => !!v?.trim() || c.parent.arquivos > 0),
});
export const falaForm = object({
  arquivos: number().defined(),
  texto: string().defined().max(2000, 'A mensagem pode ter até 2000 caracteres.').test('vazia', 'Escreva a mensagem.', (v, c) => !!v?.trim() || c.parent.arquivos > 0),
});
export const comentarioForm = cheio('Escreva o comentário.').max(1000, 'O comentário pode ter até 1000 caracteres.');
export const visitaForm = (hoje: string) => object({
  clube: cheio('Informe o clube.', 2),
  data: string().defined().matches(DIA, 'Escolha a data da visita.').test('quando', (v, ctx) => {
    const v_ = ctx.parent as Visita;
    if (v_.momento === 'agenda' && (v ?? '') < hoje) return ctx.createError({ message: 'Essa data já passou. Marque “Já visitei” ou escolha outra data.' });
    if (v_.momento === 'relato' && (v ?? '') > hoje) return ctx.createError({ message: 'Essa data ainda não chegou. Marque “Vou visitar” ou escolha outra data.' });
    return true;
  }),
});
export const noticiaForm = (hoje: string) => object({
  titulo: cheio('Escreva o nome do evento.'), data: string().defined().matches(DIA, 'Escolha a data do evento.'),
  dataFim: string().defined().test('ordem', 'O último dia precisa ser depois do primeiro.', (v, c) => (v ?? '') >= c.parent.data).test('passou', 'Esse evento já passou.', (v) => (v ?? '') >= hoje),
});
/** A mensagem diz em qual aula está o problema. */
export const cursoForm = object({
  titulo: cheio('Escreva o nome do curso.'), trilha: cheio('Escreva a trilha do curso.'), descricao: cheio('Escreva a descrição do curso.'),
  aulas: array().defined().max(60, 'Use até 60 aulas.').test('aulas', (l, c) => {
    for (const [i, a] of ((l ?? []) as { titulo: string; link: string; minutos: number | null }[]).entries()) {
      const m = !a.titulo.trim() ? 'escreva o título.' : a.link.trim() && !codigoVideo(a.link) ? 'o link não é de um vídeo do YouTube.'
        : a.minutos !== null && !(Number.isInteger(a.minutos) && a.minutos >= 1 && a.minutos <= 600) ? 'os minutos vão de 1 a 600, sem vírgula.' : '';
      if (m) return c.createError({ message: `Aula ${i + 1}: ${m}` });
    }
    return true;
  }),
});
export const postarForm = object({ fotos: array().min(1, 'Envie ao menos uma foto.').max(5, 'Envie até 5 fotos.'), legenda: cheio('Escreva a legenda.') });

// ---------- Cartão Excelente: os campos mudam conforme o requisito ----------
function campoCartao(f: Field) {
  const falta = `Informe: ${f.label.toLowerCase()}.`;
  const base = mixed().test('falta', falta, (v) => !!f.optional || !!String(v ?? '').trim());
  if (f.kind === 'text') return base;
  if (f.kind === 'choice') return base.test('opcao', `${f.label}: opção inválida.`, (v) => !v || !f.options || f.options.some((o) => o.value === v));
  const max = f.kind === 'pct' ? 100 : f.kind === 'quarter' ? 4 : 10000;
  const n = f.kind === 'pct' ? number().min(0).max(max) : number().min(0).max(max).integer();
  return base.test('numero', `${f.label}: número inválido.`, (v) => { const t = String(v ?? '').trim(); return !t || n.isValidSync(numero(t), { strict: true }); });
}
export const numero = (v: string) => Number(v.trim().replace(',', '.'));
export const cartaoForm = (r: Requirement) => object(Object.fromEntries(r.fields.map((f) => [f.key, campoCartao(f)])))
  .test('total', 'Os números não podem passar do total de clubes da região.', (d) => {
    const v = d as Record<string, string>;
    return !r.fields.some((f) => f.key === 'total') || !r.fields.some((f) => f.kind === 'int' && f.key !== 'total' && numero(v[f.key] ?? '') > numero(v['total'] ?? ''));
  });
