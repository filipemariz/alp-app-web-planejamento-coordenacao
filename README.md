# Planejamento Estratégico 2027 · Desbravadores · Associação Leste Pernambucana

Site em **Angular 18 + Firebase** com:

- **Cartilha completa** com as mesmas cores do material impresso.
- **Meu planejamento**, em 7 etapas: identificação, missão e visão, SWOT, prioridades, metas e indicadores, plano de ação 5W2H e pacto de compromisso.
- **Calendário 2027** com as datas que o próprio distrito/região definiu. Tem visão por mês (grade no computador e tablet, lista no celular), visão do ano todo, impressão e exportação `.ics` para Google Agenda ou celular.
- **Administrador**, com a lista de todos os distritos/regiões. Ao clicar em um deles, você vê o perfil, o planejamento e a agenda daquele coordenador.
- **Login com nome de usuário + ano de nascimento.**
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

## 3. Publicar na internet

```bash
npm run deploy       # compila e publica o site + regras do Firestore
```

O endereço vai ser algo como `https://SEU-PROJETO.web.app`.

## 4. Tornar alguém administrador

1. A pessoa cria o acesso normalmente pelo site (**Primeiro acesso**).
2. No console do Firebase → **Firestore** → coleção `users` → abra o documento dela.
3. Mude o campo `papel` de `coordenador` para `geral`.
4. Ela sai e entra de novo no site. Vai aparecer o menu **Administrador**.

As regras impedem que alguém se torne administrador pelo próprio site.

## Estrutura dos dados (Firestore)

| Coleção | Documento | Quem lê | Quem escreve |
|---|---|---|---|
| `users/{uid}` | nome, usuário, distrito/região, papel | o próprio e o administrador | o próprio (sem poder mudar o papel) |
| `planos/{uid}` | SWOT, prioridades, metas, ações 5W2H, compromisso | o próprio e o administrador | o próprio |
| `eventos/{id}` | data, atividade, local, responsável, tipo, `uid` | o dono e o administrador | o dono |

## Sobre o login com ano de nascimento

O Firebase exige e-mail e senha. Por isso o site transforma o usuário em um e-mail interno (`usuario@planejamento-alpe.app`) e usa o ano de nascimento para compor a senha. **Isso é simples de usar, mas fraco:** quem souber o nome de usuário e o ano de nascimento de alguém consegue entrar como essa pessoa. O Firebase bloqueia tentativas em sequência, mas ainda assim:

- não guarde dados sensíveis no planejamento;
- se quiser mais segurança depois, troque o ano de nascimento por um PIN de 6 dígitos. A mudança fica só em `src/app/core/auth.service.ts` e na tela `entrar`.

Não mude `emailDomain` nem a regra da senha depois que houver usuários cadastrados, senão eles não conseguem mais entrar.

## Onde mexer

- Textos da cartilha, metas e prioridades: `src/app/data/cartilha.ts`
- Cores e layout: `src/styles.scss`
- Logo: `public/logo.png`
- Etapas do planejamento: `src/app/pages/planejamento/`
- Calendário: `src/app/pages/calendario/` (o `agenda.component.ts` é usado também pelo administrador)
- Administrador: `src/app/pages/geral/`
# alp-app-web-planejamento-coordenacao
