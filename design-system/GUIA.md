# Design system · Associação Leste Pernambucana

Nasce do emblema da ALP: céu azul, arco-íris, sol, casario, ponte, mar e mata. No site é aplicado em `src/tokens.css` (valores) e `src/styles.scss` (peças). `tokens.json` tem os mesmos valores para usar em Figma, app ou outro sistema.

## 1. Regras de cor

| Uso | Token | Quando |
|---|---|---|
| Ação principal, links, abas ativas | `--azul-base` | Um botão principal por área |
| Menu e cabeçalhos das páginas | `--azul-base` | O azul do céu da logo |
| Títulos, linhas de seção, fundo do mapa | `--azul-escuro` | Nunca use azul quase preto como fundo |
| Sucesso, aprovado, progresso | `--verde-base` | Sempre com texto ou ícone |
| Borda do patch, filete dos cabeçalhos | `--verde-patch`, `--verde-base` | Estrutura e selos |
| Sol: chamada sobre azul, item ativo | `--ouro-base` | Fundo ou ícone. Nunca texto sobre branco |
| Ouro como texto ou com letra branca | `--ouro-texto` | Pendências, bônus |
| Erro, exclusão, recusa | `--vermelho-base` | Só alerta. Não usar como enfeite |
| Informação, região | `--turquesa-texto` | `--turquesa-base` só em desenho e foco |
| Aviso comemorativo | `--neutro-areia` | Uma faixa por página |

- **Neutros primeiro.** Página branca; as seções se separam por título com linha (`.cab-sec`), e o cartão fica para formulários e listas. Cor forte ocupa menu, destaque do topo e botões.
- **Cor nunca fala sozinha.** Toda situação tem nome escrito ao lado.
- **Cores acrescentadas ao pedido:** `ouro-texto`, `turquesa-texto` e `neutro-campo` existem porque o ouro `#E5B82E`, o turquesa `#2E9BB8` e a borda `#D6DEE4` não atingem o contraste AA como texto ou contorno de campo. `barro` e `mangue` diferenciam categorias e meses.
- **Níveis do mapa do campo** (`--nivel-*`): coordenação geral no sol amarelo em círculo branco, região no vermelho, distrito no amarelo e clube no verde do arco-íris da logo. A situação das visitas não usa cor no mapa: vai em porcentagem ao lado do nome e em cor no painel.
- **Cores dos eventos** (Tomate, Pavão…) ficam em `src/app/regras/cores.ts`. São escolha de quem marca a data e não mudam com o tema.

## 2. Textura e ilustração

| Peça | Arquivo | Onde pode |
|---|---|---|
| Emblema | `emblema.webp`, `emblema-p.webp` | Menu, entrada, capa da cartilha. Nunca recolorir ou cortar |
| Paisagem | `ilustra/cena.svg` | Capa de publicação sem foto e fundo do mapa do campo (a 13%) |
| Paisagem larga | `ilustra/cena-larga.svg` | Destaque do topo (`.hero`) e entrada. É a mesma cena, com a ponte e o mar prolongados para a esquerda |
| Renda renascença | `ilustra/renda.svg` | `.faixa.areia`, só em aviso comemorativo |
| Costura de patch | `.card.patch` | Só conquista (nível no Excelente) |

Nada de textura em campos, tabelas ou texto corrido.

Desenhos por página: jangada (Calendário), rosa dos ventos do Marco Zero (Planejamento), mandacaru (Objetivos), cordel (E-mail, só na lista vazia), sombrinha de frevo (Postagens e Comunidade), ponte (Administrador), casario (Usuários), capivara (Estrutura), moringa de barro (Mais), farol (requisito sem postagem). `arvore.svg` está livre.

## 3. Tipografia

- Títulos: Plus Jakarta Sans 700/800. Texto: Inter. As duas ficam em `public/fontes`, sem depender do Google.
- Escala: 12, 14, 16, 20, 24 e 32 px (`--t-12` … `--t-32`). Linha de 1,55 no texto e 1,2 nos títulos.
- Sem frases em maiúsculas. O `.kicker` é uma linha de apoio em caixa normal; quando abre um cartão, vira o título dele. Números com `tabular-nums`.

## 4. Espaço, forma e sombra

- Múltiplos de 4 px: `--e-1` (4) a `--e-7` (48). Conteúdo até 1160 px, com `.grid` + `.g2`, `.g3`, `.g4` ou `.mural`.
- Raio de 4 px em cartões e campos, pílula em etiquetas. Arco (`--raio-arco`) só em selo comemorativo.
- `--sombra-1` em cartões, `--sombra-2` em janelas e gaveta, `--sombra-ouro` só no patch.

## 5. Componentes

| Peça | Anatomia | Variantes e estados |
|---|---|---|
| Menu lateral (`app-shell`) | Emblema, itens (ícone + nome + aviso), usuário e Sair | Aberto 264 px, recolhido 76 px (lembrado no aparelho), gaveta no celular (fecha no X, fora, Esc ou ao escolher) |
| Cabeçalho (`.cab-pg`) | Desenho da página, linha de apoio, título e ação | Faixa azul de lado a lado com filete verde. É sempre o primeiro elemento de `.pagina`; o botão principal fica amarelo |
| Destaque (`.hero`) | Título, uma linha de texto e a paisagem | Até 172 px de altura no computador. Só em Início e Excelente. `capa` (cartilha), `liso` (sem paisagem) |
| Seção (`.cab-sec`) | Título, link opcional e linha azul | Separa os assuntos sem cartão |
| Mapa do campo (`app-mapa`) | Globo com coordenação, regiões, distritos e clubes; lista, cores e zoom | Ocupa toda a largura ao lado do menu: use fora de `.container`. O nome do distrito aparece onde há espaço; o do clube, ao tocar |
| `.btn` | Ícone opcional + verbo | `sec`, `contorno`, `fantasma`, `perigo`, `verde`, `amarelo`; `peq`, `bloco`; hover, active, foco, `disabled`, `aria-busy="true"` |
| `.card` | Título + conteúdo | `topo` (o primeiro título ganha uma linha), `tinta` (fundo suave), `patch` (conquista) |
| Campo (`label.campo`) | Rótulo + campo | Foco turquesa, somente leitura, desativado |
| `.tag`, `.chip`, `.novos` | Texto curto | Cor por `--c`. `chip` é cheio, `tag` é suave |
| `.prio-num.selo` | Número em medalha com borda dupla | Requisito (azul), bônus (ouro) |
| `table.tab` | Cabeçalho azul claro, linhas alternadas | Dentro de `.tabela-wrap` |
| `.erro`, `.ok`, `.faixa` | Filete ou ícone + frase | `.faixa.areia` tem a renda |
| `.modal` | Título, conteúdo, ações à direita | Sobe de baixo no celular |
| `<app-vazio arte="jangada">` | Desenho + frase | Qualquer nome de `public/ilustra` |
| `<app-ico nome="lock">` | Ícone de linha 1,9 px | Nomes em `public/icones.svg`; os de e-mail pedem `folha="icones-correio"` e os da Comunidade, `folha="icones-comunidade"` |
| E-mail (`app-mensagens`) | Pastas, ferramentas, filtros, linhas e leitura, em tela cheia: no computador só a lista rola | Não lida: branco e negrito. Lida: cinza. Selecionada: azul claro. Ações rápidas ao passar o mouse |
| Postagem (`app-postagem`) | Autor, fotos (ou capa com a data da visita), curtir e comentar, legenda | Excelente (requisito e visto) ou visita (agendada, realizada). Usada no Excelente e na visita aberta pela agenda |
| Publicação em tela cheia (`app-clipe`) | Foto ou capa, texto embaixo e ações à direita; comentários e detalhes sobem em uma folha | Só na Comunidade. Herda a lógica de `app-postagem` |
| Banner de eventos (`app-noticias`) | Poster em pé (4:5), nome, período, local, contagem | Ao lado do feed no computador; cartão com miniatura no celular |
| Estudos (`app-estudos`, `app-fileira`) | Fundo `--azul-noite`, curso em destaque, fileiras de capas 16:9 e janela com as aulas | A capa cresce ao passar o mouse; setas laterais só com mouse. Sem foto, `app-capa` usa um desenho do site. O cadastro (`app-gerir-cursos`) segue o fundo claro das demais telas. Única página escura além da Comunidade |
| Chat (`app-chat`) | Lista azul de canais e pessoas à esquerda; mensagens sem balão à direita, com foto, nome e hora | Falas seguidas da mesma pessoa (até 5 min) se juntam. No celular, lista e conversa são telas separadas |
| Arquivos (`app-anexar`, `app-arquivos`) | Escolhidos: etiquetas azuis. Enviados: imagem de 230 px que amplia, ou cartão com a sigla (PDF vermelho, Excel verde, Word azul) | Chat e e-mail |
| Foto de perfil (`app-foto`) | Foto ou inicial do nome, dentro de um `.avatar` | Menu, postagens, chat, e-mail e perfil. No mapa do campo, a da coordenação geral fica no centro e as dos regionais nos seus pontos, com o anel na cor do nível. No painel, o anel mostra as visitas: verde (70% ou mais), amarelo (40% a 69%), vermelho (menos de 40%) ou cinza (sem clubes ou sem dados) |
| Janela de escrever (`app-escrever`) | Barra azul, destinatários em pílula, assunto, texto | Flutuante no computador (minimiza), tela cheia no celular |

Prontos para telas novas, ainda sem uso: `.migalhas`, `.paginacao`, `.btn.contorno`, `.btn.fantasma`.

## 6. Acessibilidade

- Texto com contraste mínimo de 4,5:1 (3:1 em títulos grandes). Foco sempre visível em turquesa.
- Alvos de toque de 44 px nas ações principais (36 px em `.peq`).
- Quem pede menos movimento no aparelho não vê animações.

## 7. Exemplo de tela

A página **Início** é a referência: um destaque baixo com a paisagem da logo, seções separadas por linha, o mapa de lado a lado e o lema no fim.
