import type { Curso } from '../core/cursos.service';

const exemplo = (trilha: string, id: string, titulo: string, descricao: string, publico: string, arte: string, aulas: string[]): Curso =>
  ({ id, trilha, titulo, descricao, publico, arte, foto: null, aulas: aulas.map((t) => ({ titulo: t, video: null, minutos: null })), destaque: false, uid: '', criadoEm: '', exemplo: true });

/** Aparecem em Estudos só enquanto a coordenação geral não cadastra nenhum curso. */
export const EXEMPLOS: Curso[] = [
  exemplo('Liderança', 'lideranca-que-inspira', 'Liderança que inspira', 'Como conduzir uma equipe pelo exemplo, cuidar das pessoas e formar novos líderes no clube.', 'Coordenadores e diretores', 'farol', ['O líder que serve', 'Formar a equipe', 'Conversas difíceis', 'Preparar sucessores']),
  exemplo('Liderança', 'planejar-o-ano', 'Planejar o ano do clube', 'Do diagnóstico ao calendário: transforme objetivos em um plano que a diretoria consegue seguir.', 'Diretores de clube', 'marco-zero', ['Onde estamos', 'Escolher prioridades', 'Montar o calendário']),
  exemplo('Liderança', 'acompanhar-clubes', 'Acompanhar os clubes', 'O que observar em uma visita e como ajudar a diretoria depois dela.', 'Regionais e distritais', 'ponte', ['Antes da visita', 'Durante a visita', 'O retorno']),
  exemplo('Liderança', 'comunicacao', 'Comunicação do clube', 'Fale com pais, igreja e comunidade com clareza e regularidade.', 'Diretoria', 'cordel', ['Quem precisa saber', 'Avisos que funcionam', 'Contar boas histórias']),
  exemplo('Liderança', 'abrir-um-clube', 'Abrir um clube', 'Os primeiros passos para começar um clube em uma igreja que ainda não tem.', 'Coordenadores', 'casario', ['Conversar com a igreja', 'Reunir a diretoria', 'A primeira reunião']),
  exemplo('Vida ao ar livre', 'acampamento', 'Acampamento do começo ao fim', 'Local, cardápio, programa e segurança para acampar com tranquilidade.', 'Diretoria e conselheiros', 'arvore', ['Escolher o local', 'Cardápio e materiais', 'Programa', 'Segurança']),
  exemplo('Vida ao ar livre', 'orientacao', 'Mapa e bússola', 'Aprenda a se orientar e a ensinar orientação às unidades.', 'Conselheiros e instrutores', 'marco-zero', ['Ler o mapa', 'Usar a bússola', 'Montar uma pista']),
  exemplo('Vida ao ar livre', 'natureza', 'Natureza de Pernambuco', 'Mata, mangue e sertão como sala de aula para o clube.', 'Instrutores', 'capivara', ['Mata Atlântica', 'Mangue', 'Caatinga']),
  exemplo('Vida ao ar livre', 'caatinga', 'Caminhada no sertão', 'Cuidados com água, sol e percurso em caminhadas longas.', 'Conselheiros', 'mandacaru', ['Preparo', 'Água e sol', 'O percurso']),
  exemplo('Vida ao ar livre', 'atividades-na-agua', 'Atividades na água', 'Planejamento e cuidados para passeios em praia, rio e piscina.', 'Diretoria', 'jangada', ['Avaliar o lugar', 'Equipe de apoio', 'Regras do grupo']),
  exemplo('Dia a dia do clube', 'reuniao-criativa', 'Reuniões criativas', 'Ideias para manter o clube animado do hino à despedida.', 'Diretoria e conselheiros', 'sombrinha', ['Estrutura da reunião', 'Jogos e dinâmicas', 'Envolver as unidades']),
  exemplo('Dia a dia do clube', 'artes-manuais', 'Artes e habilidades manuais', 'Como preparar oficinas simples, com materiais fáceis de achar.', 'Instrutores', 'moringa', ['Escolher o projeto', 'Preparar a oficina', 'Expor os trabalhos']),
  exemplo('Dia a dia do clube', 'servir-a-comunidade', 'Servir à comunidade', 'Projetos de serviço que envolvem o clube e o bairro.', 'Todo o clube', 'casario', ['Ouvir o bairro', 'Planejar a ação', 'Dar continuidade']),
  exemplo('Dia a dia do clube', 'conselheiro', 'O papel do conselheiro', 'Conhecer, ouvir e acompanhar cada desbravador da unidade.', 'Conselheiros', 'farol', ['Conhecer a unidade', 'Ouvir de verdade', 'Trabalhar com a família']),
];
