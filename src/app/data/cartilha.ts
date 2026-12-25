// Conteúdo da Cartilha do Coordenador · Planejamento Estratégico 2027
export const ORG = 'Associação Leste Pernambucana';

export const VERSICULOS = [
  { texto: 'Confia ao Senhor as tuas obras, e os teus desígnios serão estabelecidos.', ref: 'Provérbios 16:3', cor: '#8A6510' },
  { texto: '…qual de vós, pretendendo construir uma torre, não se assenta primeiro para calcular a despesa…?', ref: 'Lucas 14:28', cor: '#1E3A78' },
  { texto: 'Deus é um Deus de ordem. Tudo o que se relaciona com o Céu está em perfeita ordem.', ref: 'Ellen G. White · Patriarcas e Profetas, p. 376', cor: '#2E7D4B' },
];

export const CAMINHO = [
  { nome: 'Diagnóstico', cor: '#C83232', icone: 'search' },
  { nome: 'Prioridades', cor: '#8A6510', icone: 'target' },
  { nome: 'Metas', cor: '#2E7D4B', icone: 'chart-column' },
  { nome: 'Plano 5W2H', cor: '#1E3A78', icone: 'circle-check' },
  { nome: 'Calendário', cor: '#1F7A93', icone: 'calendar-days' },
  { nome: 'Acompanhar', cor: '#9A4F2C', icone: 'compass' },
];

export const MISSAO =
  `Apoiar, acompanhar e capacitar os clubes de Desbravadores da ${ORG}, para que cada clube seja saudável, bem liderado e comprometido com a missão de levar juvenis a Cristo e ao serviço.`;
export const VISAO =
  'Ter um clube forte em cada congregação que tenha condições de mantê-lo, com liderança preparada e acompanhamento próximo da coordenação.';
export const VALORES = [
  { nome: 'Acompanhamento próximo', cor: '#C83232' },
  { nome: 'Formação de líderes', cor: '#8A6510' },
  { nome: 'Excelência', cor: '#2E7D4B' },
  { nome: 'Trabalho em equipe', cor: '#1E3A78' },
  { nome: 'Fé e serviço', cor: '#1F7A93' },
];

export const SMART = [
  { letra: 'S', nome: 'Específica', en: 'Specific', desc: 'Diz exatamente o que será feito.', cor: '#C83232' },
  { letra: 'M', nome: 'Mensurável', en: 'Measurable', desc: 'Tem um número para conferir.', cor: '#8A6510' },
  { letra: 'A', nome: 'Alcançável', en: 'Achievable', desc: 'É desafiadora, mas possível.', cor: '#2E7D4B' },
  { letra: 'R', nome: 'Relevante', en: 'Relevant', desc: 'Ataca uma prioridade real.', cor: '#1E3A78' },
  { letra: 'T', nome: 'Temporal', en: 'Time-bound', desc: 'Tem prazo para acontecer.', cor: '#1F7A93' },
];

export const COMPARE = [
  { ruim: 'Melhorar o Ranking dos clubes.', boa: 'Fazer com que os 170 clubes ativos iniciem o preenchimento do Ranking até 31 de março de 2027.' },
  { ruim: 'Acompanhar os clubes.', boa: 'Visitar 100% dos clubes em risco do distrito/região até 30 de abril.' },
];

export const SWOT_EXEMPLOS = {
  forcas: ['170 clubes ativos', '4.589 integrantes', '39 clubes cinco estrelas'],
  fraquezas: ['19 fechamentos × 5 aberturas em 2026', '101 clubes fora do Ranking'],
  oportunidades: ['181 congregações sem clube', '2.227 jovens e líderes com 16+', 'Clubes fechados que podem voltar'],
  ameacas: ['Falta de apoio da igreja local', 'Pouca participação dos pais'],
};

export const W2H = [
  { en: 'What', pt: 'O quê?', campo: 'oque', ex: 'Visitar os clubes classificados como “em risco”.', cor: '#C83232' },
  { en: 'Why', pt: 'Por quê?', campo: 'porque', ex: 'Para evitar novos fechamentos.', cor: '#8A6510' },
  { en: 'Where', pt: 'Onde?', campo: 'onde', ex: 'Nas igrejas de cada distrito.', cor: '#2E7D4B' },
  { en: 'When', pt: 'Quando?', campo: 'quando', ex: 'De fevereiro a abril de 2027.', cor: '#9A4F2C' },
  { en: 'Who', pt: 'Quem?', campo: 'quem', ex: 'Coordenador distrital, com apoio do regional.', cor: '#1E3A78' },
  { en: 'How', pt: 'Como?', campo: 'como', ex: 'Visita com as 5 perguntas do diagnóstico e plano de 90 dias.', cor: '#1F7A93' },
  { en: 'How much', pt: 'Quanto?', campo: 'quanto', ex: 'Combustível e material: R$ ____ por distrito.', cor: '#9A4F2C' },
] as const;

export const DIAGNOSTICO = {
  congregacoes: 351,
  comClube: 170,
  semClube: 181,
  ativos: 170,
  fechadosTotal: 138,
  fechados2026: 19,
  abertos2026: 5,
  jovens10a15: 2362,
  maiores16: 2227,
  total: 4589,
  rankingIniciaram: 69,
  rankingNaoIniciaram: 101,
  cincoEstrelas: 39,
};

export const LEITURA = [
  { titulo: 'Sustentação', texto: 'Estamos perdendo clubes mais rápido do que abrimos.', cor: '#C83232' },
  { titulo: 'Engajamento', texto: 'Seis em cada dez clubes estão fora do Ranking.', cor: '#8A6510' },
  { titulo: 'Liderança', texto: 'Há muita gente com 16+ que pode ser formada.', cor: '#1E3A78' },
  { titulo: 'Presença', texto: 'Metade das congregações ainda não tem clube.', cor: '#2E7D4B' },
];

export const LOGICA = [
  { nome: 'Estabilizar', texto: 'Parar de perder clubes e identificar os que estão em risco.', cor: '#C83232' },
  { nome: 'Fortalecer', texto: 'Melhorar a organização, a liderança e o acompanhamento.', cor: '#8A6510' },
  { nome: 'Expandir', texto: 'Implantar clubes onde houver condições.', cor: '#2E7D4B' },
  { nome: 'Consolidar', texto: 'Criar uma cultura de acompanhamento e melhoria contínua.', cor: '#1E3A78' },
];

export interface Prioridade {
  id: string;
  num: number;
  cor: string;
  titulo: string;
  projeto: string;
  resumo: string;
  porque: string;
  objetivo: string;
  acoes: string[];
  quando: string;
  meta: string;
  quem: string;
  frase?: string;
  categoria: 'recuperacao' | 'ranking' | 'lideranca' | 'expansao';
}

export const PRIORIDADES: Prioridade[] = [
  {
    id: 'p1', num: 1, cor: '#C83232', categoria: 'recuperacao',
    titulo: 'Estancar os fechamentos', projeto: 'Projeto Clube Forte',
    resumo: 'Preservar os clubes que já temos.',
    porque: 'Em 2026 foram 19 clubes fechados e apenas 5 abertos. Cada fechamento mostra que alguma parte da sustentação daquele clube falhou: liderança, apoio da igreja, pais ou acompanhamento.',
    objetivo: 'Preservar os 170 clubes ativos e recuperar os que estão enfraquecidos.',
    acoes: [
      'Classificar os 170 clubes num semáforo: 🟢 saudável, 🟡 em risco, 🔴 crítico.',
      'Diagnóstico com 5 perguntas: a diretoria está comprometida? Há reuniões regulares? Há apoio do pastor e da comissão? Os pais participam? Existe planejamento anual?',
      'Visitar os amarelos e vermelhos e montar com cada um um plano de recuperação de 90 dias.',
      'Envolver o pastor distrital e a comissão da igreja local no plano.',
      'Registrar o motivo de qualquer fechamento, para aprender e prevenir.',
    ],
    quando: 'Classificação até fevereiro; visitas até abril; acompanhamento mensal o ano todo.',
    meta: 'No máximo 9 fechamentos (−50%). O ideal é zero.',
    quem: 'Distrital visita; regional supervisiona; geral acompanha o painel.',
  },
  {
    id: 'p2', num: 2, cor: '#8A6510', categoria: 'ranking',
    titulo: 'Clube Excelente como ferramenta', projeto: 'Engajamento',
    resumo: 'Usar o Ranking para acompanhar cada clube.',
    porque: '101 dos 170 clubes nem começaram a preencher o Ranking. Como as atividades do Clube Excelente foram pensadas para o clube crescer em todos os aspectos, quem está fora dele também está perdendo esse crescimento.',
    objetivo: 'Fazer do Ranking o instrumento de acompanhamento de cada clube.',
    acoes: [
      'Mutirão de cadastro no 1º trimestre: encontros regionais para ajudar as diretorias a acessar e iniciar o sistema.',
      'Acompanhamento mensal: cada distrital conhece a pontuação de todos os seus clubes.',
      'Etapas trimestrais: iniciar (T1) · cumprir requisitos (T2) · corrigir pendências (T3) · consolidar (T4).',
      'Clubes padrinhos: clubes cinco estrelas ajudam um clube que está começando.',
      'Reconhecer o avanço, não apenas as cinco estrelas: celebrar quem mais cresceu.',
    ],
    quando: 'Todos iniciando até 31 de março; revisão a cada trimestre.',
    meta: '170 clubes no Ranking (100%) e 70 clubes cinco estrelas.',
    quem: 'Diretoria preenche; distrital acompanha; regional consolida.',
    frase: 'Quem não preenche o Ranking é quem mais precisa de uma visita.',
  },
  {
    id: 'p3', num: 3, cor: '#1E3A78', categoria: 'lideranca',
    titulo: 'Formar lideranças', projeto: 'Sustentabilidade',
    resumo: 'Preparar quem vai sustentar os clubes.',
    porque: 'Clube fecha, geralmente, por falta de líder, não de juvenil. Entre os 2.227 integrantes com 16 anos ou mais há um grande potencial de futuros conselheiros, instrutores e diretores.',
    objetivo: 'Garantir que cada clube esteja preparando quem vai conduzi-lo amanhã.',
    acoes: [
      'Levantamento dos 2.227: quem já lidera, quem tem potencial e quem está sem envolvimento.',
      'Um líder em formação por clube, identificado e acompanhado pela diretoria.',
      'Trilha de crescimento: conselheiro → instrutor → diretor associado → diretor.',
      'Capacitações regionais de diretorias, começando pelos clubes em risco.',
      'Banco de líderes para atender clubes novos e clubes reativados.',
    ],
    quando: 'Levantamento até março; capacitações de março a junho.',
    meta: '170 líderes em formação (1 por clube) e diretorias em risco capacitadas até junho.',
    quem: 'Diretoria indica; regional capacita; geral organiza a trilha.',
  },
  {
    id: 'p4', num: 4, cor: '#2E7D4B', categoria: 'expansao',
    titulo: 'Expandir com critério', projeto: 'Projeto 181',
    resumo: 'Abrir e reativar clubes com condições de permanecer.',
    porque: '181 das 351 congregações ainda não têm clube, e existem 138 clubes fechados. Mas abrir clube sem condições de permanecer é repetir o problema.',
    objetivo: 'Ampliar a presença do ministério onde houver condições reais de sustentação.',
    acoes: [
      'Mapear as 181 congregações, cada uma com um responsável, e classificá-las em A, B ou C.',
      'Avaliar os 138 clubes fechados e escolher os que têm condições de voltar.',
      'Implantar os clubes de categoria A no 3º trimestre, com diretoria já capacitada.',
      'Todo clube novo nasce com padrinho e visita mensal no primeiro ano.',
    ],
    quando: 'Mapeamento até março; implantações e reativações de julho a setembro.',
    meta: '10 a 15 novos clubes e 10 clubes reativados.',
    quem: 'Distrital mapeia; regional valida; geral apoia a implantação.',
    frase: 'A abertura de um clube é consequência da preparação, e não apenas de uma cerimônia.',
  },
];

export const CATEGORIAS_ABC = [
  { cat: 'A', caracteristica: 'Tem juvenis, liderança e apoio da igreja', estrategia: 'Implantar em 2027' },
  { cat: 'B', caracteristica: 'Tem juvenis, mas falta liderança', estrategia: 'Preparar líderes' },
  { cat: 'C', caracteristica: 'Tem limitações importantes', estrategia: 'Atender de outra forma' },
];

export const TRIMESTRES = [
  { nome: '1º trimestre', meses: 'Jan · Fev · Mar', fase: 'Recuperar e organizar', cor: '#C83232', itens: ['Classificar os 170 clubes', 'Mapear as 181 congregações', 'Todos os clubes no Ranking', 'Levantamento das lideranças'] },
  { nome: '2º trimestre', meses: 'Abr · Mai · Jun', fase: 'Fortalecer e desenvolver', cor: '#8A6510', itens: ['Visitas aos clubes em risco', 'Planos de recuperação', 'Capacitação de diretorias', 'Preparar congregações A'] },
  { nome: '3º trimestre', meses: 'Jul · Ago · Set', fase: 'Expandir e consolidar', cor: '#2E7D4B', itens: ['Implantar novos clubes', 'Reativar clubes viáveis', 'Corrigir pendências do Ranking', 'Avaliar por distrito/região'] },
  { nome: '4º trimestre', meses: 'Out · Nov · Dez', fase: 'Avaliar e projetar', cor: '#1E3A78', itens: ['Consolidar resultados', 'Reconhecer quem avançou', 'Novo diagnóstico do campo', 'Planejamento de 2028'] },
];

export const INDICADORES = [
  { id: 'clubesAtivos', nome: 'Clubes ativos', hoje: '170', meta: '180 ou mais' },
  { id: 'fechamentos', nome: 'Fechamentos no ano', hoje: '19', meta: 'até 9' },
  { id: 'novosClubes', nome: 'Novos clubes', hoje: '5', meta: '10 a 15' },
  { id: 'reativados', nome: 'Clubes reativados', hoje: '—', meta: '10' },
  { id: 'semClube', nome: 'Congregações sem clube', hoje: '181', meta: '160 ou menos' },
  { id: 'ranking', nome: 'Clubes no Ranking', hoje: '69', meta: '170' },
  { id: 'cincoEstrelas', nome: 'Clubes cinco estrelas', hoje: '39', meta: '70' },
  { id: 'lideres', nome: 'Líderes em formação', hoje: '?', meta: '170' },
  { id: 'reunioes', nome: 'Clubes com reuniões regulares', hoje: '?', meta: 'levantar' },
  { id: 'diretoria', nome: 'Clubes com diretoria completa', hoje: '?', meta: 'levantar' },
  { id: 'integrantes', nome: 'Integrantes ativos (validados)', hoje: '4.589*', meta: 'validar' },
];

export const LEMA = 'Nossa missão não é apenas abrir clubes. É construir clubes que permaneçam!';
