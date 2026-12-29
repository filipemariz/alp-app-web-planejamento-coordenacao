# Planejamento Estratégico 2027 · Desbravadores · Associação Leste Pernambucana

Site em **Angular 18 + Firebase** com:

- **Cartilha completa** com as mesmas cores do material impresso.
- **Meu planejamento**, em 7 etapas: identificação, missão e visão, SWOT, prioridades, metas e indicadores, plano de ação 5W2H e pacto de compromisso.
- **Calendário 2027** com as datas que o próprio distrito/região definiu. Tem visão por mês (grade no computador e tablet, lista no celular), visão do ano todo, impressão e exportação `.ics` para Google Agenda ou celular.
- **Administrador**, com a lista de todos os distritos/regiões. Ao clicar em um deles, você vê o perfil, o planejamento e a agenda daquele coordenador.
- **Login com nome de usuário + senha própria.** Quem se cadastra sozinho só entra depois da aprovação da coordenação geral.
- **Privacidade:** as regras do Firestore impedem que um coordenador veja o perfil, o plano ou a agenda de outro. Só o administrador vê todos.

## 1. Criar o projeto no Firebase (uma vez)

1. Acesse <https://console.firebase.google.com> → **Adicionar projeto**.
2. **Authentication** → *Começar* → *Método de login* → ative **E-mail/senha**.
3. **Firestore Database** → *Criar banco de dados* → modo **produção** → região `southamerica-east1` (São Paulo).
4. **Configurações do projeto** (engrenagem) → *Seus apps* → ícone **Web `</>`** → registre o app.
5. Copie o objeto `firebaseConfig` para `src/environments/environment.ts`.
6. Em `.firebaserc`, troque `COLOQUE-O-ID-DO-PROJETO` pelo ID do projeto.

## 2. Rodar no computador

Requisitos: Node.js 18.19+ (ou 20/22).

```bash
npm install
npm install -g firebase-tools
firebase login
npm start            # abre em http://localhost:4200
```

### Testar sem mexer nos dados reais (opcional)

Precisa de Java instalado. Em `src/environments/environment.ts`, mude `usarEmuladores` para `true`, rode `npm run emuladores` em um terminal e `npm start` em outro. **Volte para `false` antes de publicar.**

## 3. Publicar na internet

```bash
npm run deploy       # compila e publica o site + regras do Firestore
```

O endereço vai ser algo como `https://SEU-PROJETO.web.app`.

## 4. Criar o administrador (coordenação geral)

O login autorizado fica em `emailAdmin()`, no `firestore.rules`. Com Node.js 22.18+:

```bash
node scripts/criar-admin.mjs <usuario> <senha> "<Nome>"   # reserva o login
npm run deploy                                            # publica site e regras
node scripts/criar-admin.mjs <usuario> <senha> "<Nome>"   # cria o perfil de administrador
```

A primeira execução termina com `permission-denied` se as regras ainda não foram publicadas. É esperado: ela garante que ninguém registre esse usuário antes. O administrador entra pela aba **Entrar**, com o usuário e a senha, como os demais.

Para tornar administrador alguém que já tem cadastro: console do Firebase → **Firestore** → `users` → documento da pessoa → mude `papel` para `geral`.

## Distritos e regiões

No primeiro acesso a pessoa diz se é coordenador(a) distrital ou regional e escolhe na lista. Cada distrito e cada região aceita **um só coordenador**; os já escolhidos aparecem bloqueados. As regras do Firestore garantem isso mesmo se duas pessoas escolherem ao mesmo tempo.

- **Mudar a lista:** edite `src/app/data/regioes.ts` e a função `vagas()` em `firestore.rules`.
- **Trocar o coordenador de um distrito/região:** no console do Firebase, apague o documento em `vagas` (ex.: `distrito-olinda`) e o documento da pessoa anterior em `users`.

## Estrutura dos dados (Firestore)

| Coleção | Documento | Quem lê | Quem escreve |
|---|---|---|---|
| `users/{uid}` | nome, usuário, tipo, distrito/região, papel | o próprio e o administrador | o próprio (sem poder mudar papel nem distrito/região) |
| `vagas/{id}` | `uid` de quem ocupa cada distrito/região | todos, até sem login | quem se cadastra, uma única vez |
| `planos/{uid}` | SWOT, prioridades, metas, ações 5W2H, compromisso | o próprio e o administrador | o próprio |
| `eventos/{id}` | data, atividade, nível, situação, convidados | conforme a hierarquia (abaixo) | o dono; o superior só aprova |
| `contatos/{uid}` | nome, função e lugar de cada pessoa | todos com login | o próprio e o administrador |
| `fotosPerfil/{uid}` | foto de perfil (256 × 256) | todos com login | o próprio; o administrador só remove |
| `clubes/{id}` | nome, distrito, região | todos com login | administrador e quem tem a permissão, no próprio lugar |
| `permissoes/{uid}` | tarefas liberadas e quem liberou cada uma | o próprio, o regional dele e o administrador | administrador; o regional, para os seus distritais |
| `mensagens/{id}` | assunto, corpo, destinatários, conversa e as marcas de cada pessoa (lida, estrela, arquivada, lixeira) | quem enviou e quem recebeu | quem envia; depois, cada um só muda as próprias marcas |
| `rascunhos/{id}` | mensagem ainda não enviada | o próprio | o próprio |
| `objetivos/{id}`, `planosAnuais/{uid}` | objetivos, missão e visão com aprovação | a linha de coordenação | o próprio; o superior só aprova |
| `postagens`, `comentarios`, `fotos` | Comunidade: Coordenador Excelente e visitas a clubes | todos com login | regionais postam no Excelente; geral, regionais e distritais postam visitas; todos curtem e comentam |
| `chats/{uidA_uidB}` e `chats/{id}/falas` | mensagens diretas do Chat | só as duas pessoas da conversa | só as duas pessoas da conversa |
| `canais/{id}` e `canais/{id}/falas` | canais do Chat | quem participa do canal (abaixo) | quem participa do canal |
| `leituras/{uid}` | até quando a pessoa leu cada canal | o próprio | o próprio |
| `arquivos/{id}` e `arquivos/{id}/partes/{n}` | imagens e documentos do Chat e do E-mail | quem enviou e quem recebeu | quem enviou |
| `cursos/{id}` | cursos de Estudos: trilha, descrição, capa e aulas | todos com login | administrador e quem tem a permissão |
| `noticias/{id}` | banner de próximos eventos | todos com login | administrador e quem tem a permissão |
| `progresso/{uid}` | pontos do cartão | todos com login | administrador ou quem tem a permissão, ao dar o visto |
| `anexos/{id}` e `anexos/{id}/partes/{n}` | fotos e arquivos, divididos em partes | o dono e o administrador | o dono |

## Coordenação (módulos trazidos do dbv-next)

Hierarquia: **coordenação geral → regional → distrital → diretor de clube**.

- **Calendário:** todos veem o campo; cada um vê os níveis acima e abaixo na própria linha. Datas de quem não é da geral aguardam a aprovação do superior direto (ou do próximo, se a função estiver vaga). Uma data com **🔒 Travar a agenda** impede os níveis abaixo de marcar no mesmo dia; sem a trava, só avisa.
- **E-mail:** correio interno do site; nada sai para Gmail, Outlook etc. No código e no banco ele se chama `mensagens`. Cada um escreve para a própria linha de coordenação. Pedidos, convites e decisões chegam por ele. As respostas formam uma conversa; estrela, arquivo e lixeira valem só para quem marcou, e nada é apagado do banco. A busca olha os e-mails já carregados (50 recebidos e 50 enviados por vez).
- **Objetivos:** missão, visão e metas do ano, com aprovação. O planejamento em 7 etapas continua privado (dono e administrador).
- **Comunidade:** feed em tela cheia, uma postagem por vez (Excelente e visitas), que se passa deslizando, com a roda do mouse ou com as setas. O “+” discreto posta uma visita; os eventos e as próximas visitas ficam no Início. Uma visita pode ser agenda (“Vou visitar”) ou relato (“Já visitei”); não passa por visto, não dá pontos e não altera o calendário. Só visitas podem ser apagadas, por quem postou ou pelo administrador.
- **Nosso campo:** cada um vê os seus liderados: o geral, todo o campo; o regional, a sua região; o distrital, os clubes do seu distrito; o diretor não tem mapa. É o que a tela mostra; `clubes`, `contatos` e `postagens` seguem abertos a quem tem login. tocar em uma região ou distrito aproxima o mapa e abre o painel com visitas, clubes e objetivos. A meta é de 2 visitas por clube no ano; no mapa ela aparece em porcentagem ao lado do nome, e no painel a cor fica verde a partir de 70%, amarela de 40% a 69% e vermelha abaixo disso. No mapa, cada nível tem a sua cor: região vermelha, distrito amarelo e clube verde. Contam os “Já visitei” da Comunidade ou, se for maior, o requisito 2 do Excelente com visto. As faixas e a leitura dos prazos ficam em `src/app/regras/campo.ts`.
- **Estudos:** catálogo de cursos com um destaque no topo e uma fileira por trilha. A coordenação geral cadastra em **Estudos → Gerenciar cursos**: capa, trilha, descrição e aulas com link do YouTube, que tocam dentro do site. Vídeo “não listado” funciona; “privado”, não. Os exemplos de `src/app/data/cursos.ts` somem quando o primeiro curso é salvo. Ainda não há registro de progresso.
- **Chat:** em tempo real, com canais fixos e mensagens diretas entre quaisquer duas pessoas com acesso ativo. Canais: `geral` (todos), um por região e um por distrito. O geral participa do `geral` e das regiões; o regional, da sua região e dos distritos dela; o distrital e o diretor, da sua região e do seu distrito. A regra está em `canaisDe()` (`src/app/core/chat.service.ts`) e em `noCanal()` (`firestore.rules`); mude nos dois. É separado do E-mail, que segue a linha de coordenação. Mensagens do chat não podem ser editadas nem apagadas; os arquivos enviados, sim, por quem enviou.
- **Arquivos no Chat e no E-mail:** imagens, PDF, Word e Excel; vídeo e áudio, não. Até 5 por mensagem, 5 MB cada e 15 MB por pessoa (`src/app/core/arquivos.service.ts`). Não ficam no rascunho do e-mail. Encaminhar um e-mail copia os arquivos.
- **Banner do Início:** o administrador posta notícias de eventos, que saem sozinhas depois do último dia. A do Campori DSA 2027 vem com o site (`src/app/core/noticias.service.ts` e `public/noticias/`).
- **Coordenador Excelente:** regras em `src/app/regras/excelente.ts`. Os pontos entram com o visto da coordenação geral.
- **Permissões:** a coordenação geral libera a qualquer pessoa quatro tarefas que eram só dela: gerenciar cursos, postar notícias, cadastrar clubes (só na própria região ou no próprio distrito) e dar visto no Excelente (nunca na própria postagem). O regional repassa aos distritais da região apenas o que recebeu e só tira o que ele mesmo deu. Distritais e diretores não abrem o módulo. Tirar de um regional tira também de quem recebeu dele; mudar a função ou o lugar de alguém, ou desativar, zera as permissões da pessoa. As chaves estão em `src/app/regras/permissoes.ts` e em `firestore.rules`; mude nos dois.
- **Usuários:** diretores de clube são cadastrados pelo administrador, depois de cadastrar o clube em **Estrutura**. Desativar tira o acesso, libera a vaga e mantém os dados.

O bloqueio de datas é conferido no navegador e de novo na aprovação; as permissões são garantidas pelo `firestore.rules`. A coordenação geral não consegue trocar a senha de outra pessoa pelo site; veja “Login e senhas”.

## Fotos e arquivos (sem custo)

O Cloud Storage do Firebase exige plano com cobrança. Por isso os arquivos ficam no próprio Firestore, dentro do limite gratuito de 1 GiB do banco inteiro. As fotos são reduzidas antes do envio. Limites do planejamento e do calendário: 5 MB por arquivo e 15 MB por coordenador; Chat e E-mail têm outros 15 MB por pessoa. São ajustáveis em `src/app/core/anexos.service.ts` (o de 5 MB também está em `firestore.rules`).

Mantenha o projeto no plano **Spark**: nele não há cobrança. Se o limite gratuito for atingido, o site para de gravar até liberar espaço ou renovar a cota do dia.

## Validação dos dados (yup)

Tudo o que entra e sai do banco é conferido com [yup](https://github.com/jquense/yup), em `src/app/core/esquemas/`:

- `dados.ts`: um par por coleção. `evento` confere a leitura; `eventoEntrada` confere a gravação, com os limites iguais aos do `firestore.rules`. Mudou um limite? Mude nos dois.
- `formularios.ts`: o que a pessoa digita, com as mensagens da tela.
- `base.ts`: `entrada()` (antes de gravar), `lerLista()` e `lerDoc()` (depois de ler).

Um registro com dados inválidos não derruba a tela: fica fora da lista, o topo do site avisa, e o console mostra a coleção, o id e os campos (nunca o conteúdo). Para corrigir, abra o registro no console do Firebase. Isso confere os dados no navegador; quem protege o banco continua sendo o `firestore.rules`.

## Login e senhas

O Firebase exige e-mail e senha. O site transforma o usuário em um e-mail interno (`usuario@planejamento-alpe.app`), que não recebe mensagens.

- **Senha:** 8 caracteres ou mais, com letras, escolhida pela pessoa. Dá para trocar em **Meu perfil**.
- **Contas antigas:** entram uma última vez com o ano de nascimento e são obrigadas a criar a senha. Até lá, quem souber o ano ainda consegue entrar; peça a todos que façam isso logo, começando pelo administrador.
- **Primeiro acesso:** o cadastro fica `pendente` e aparece em **Usuários** para aprovar ou recusar. Enquanto espera, a pessoa não vê nada do site.
- **Pessoas cadastradas pela coordenação geral:** recebem uma senha provisória, mostrada uma única vez.
- **Cadastrar os regionais de uma vez:** `node --no-warnings scripts/criar-regionais.mjs <lista.txt>`, com uma linha por pessoa (`1. NOME COMPLETO`). Pede o login da coordenação geral e mostra as senhas provisórias uma única vez. Termine o nome da lista em `.local.txt` para ela não ir ao GitHub.
- **Esqueceu a senha:** no console do Firebase, em *Configurações do projeto → Contas de serviço*, gere uma chave privada, salve fora desta pasta e rode `node scripts/nova-senha.mjs <usuario> <caminho-da-chave.json>`. Sai uma senha provisória. A chave dá acesso total ao projeto: não a envie a ninguém.
- **Nomes e avisos:** ninguém muda o próprio nome; a coordenação geral corrige em **Usuários**. E-mails do tipo “aviso” só saem da coordenação geral, e “decisão”, de quem coordena a pessoa.

Não mude `emailDomain` depois que houver usuários cadastrados, senão eles não conseguem mais entrar.

## Onde mexer

- Textos da cartilha, metas e prioridades: `src/app/data/cartilha.ts`
- Cores e layout: `src/styles.scss`
- Logo: `public/logo.png`
- Etapas do planejamento: `src/app/pages/planejamento/`
- Calendário: `src/app/pages/calendario/` (o `agenda.component.ts` é usado também pelo administrador)
- Administrador: `src/app/pages/geral/`
# alp-app-web-planejamento-coordenacao

## Visual

O visual segue o emblema da Associação Leste Pernambucana. Cores, letras, ilustrações e peças estão explicadas em `design-system/GUIA.md`. Os valores ficam em `src/tokens.css`, com cópia em `design-system/tokens.json`.
