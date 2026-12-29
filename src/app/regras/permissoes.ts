/** Tarefas da coordenação geral que podem ser liberadas a outras pessoas. As mesmas chaves estão em firestore.rules. */
export type Permissao = 'cursos' | 'noticias' | 'clubes' | 'visto';

export const PERMISSOES: { id: Permissao; nome: string; explica: string }[] = [
  { id: 'cursos', nome: 'Gerenciar cursos', explica: 'Criar, editar e apagar cursos em Estudos.' },
  { id: 'noticias', nome: 'Postar notícias', explica: 'Publicar e apagar notícias no banner do Início.' },
  { id: 'clubes', nome: 'Cadastrar clubes', explica: 'Adicionar e renomear clubes na própria região ou no próprio distrito.' },
  { id: 'visto', nome: 'Dar visto no Excelente', explica: 'Validar postagens que dão pontos. Nunca as próprias.' },
];

/** permissoes/{uid}: cada permissão com o uid de quem a deu. */
export interface Permissoes { itens: Partial<Record<Permissao, string>>; em: string; }
