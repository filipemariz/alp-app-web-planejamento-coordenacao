import { Component, ElementRef, OnDestroy, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { ContatosService } from '../../core/contatos.service';
import { textoErro } from '../../core/erros';
import { mesmaLinha } from '../../core/escopo';
import { MensagensService, PAGINA } from '../../core/mensagens.service';
import { Contato, Mensagem, Rascunho, TipoMensagem } from '../../core/models';
import { Conversa, Marca, Pasta, agrupar, combina, destinatarios, idConversa, marcada, naEntrada, naoLida, quandoCurto, recebida, semPrefixo } from '../../regras/conversas';
import { dataHora } from '../../regras/situacao';
import { fichasCertas } from '../../core/arquivos.service';
import { ArquivosComponent } from '../../ui/arquivos.component';
import { FotoComponent } from '../../ui/foto.component';
import { IcoComponent } from '../../ui/ico.component';
import { VazioComponent } from '../../ui/vazio.component';
import { EscreverComponent } from './escrever.component';

const TIPO: Record<TipoMensagem, { nome: string; cor: string }> = {
  mensagem: { nome: 'E-mail', cor: '#4A5B68' }, convite: { nome: 'Convite', cor: '#1E3A78' }, aprovacao: { nome: 'Aprovação', cor: '#8A6510' },
  decisao: { nome: 'Decisão', cor: '#2E7D4B' }, aviso: { nome: 'Aviso', cor: '#C83232' },
};
const PASTAS: { id: Pasta; nome: string; ico: string; folha: string; vazio: string }[] = [
  { id: 'entrada', nome: 'Entrada', ico: 'inbox', folha: 'icones-correio', vazio: 'Tudo em dia. Nenhum e-mail na entrada.' },
  { id: 'estrela', nome: 'Com estrela', ico: 'star', folha: 'icones', vazio: 'Marque com a estrela o que quiser achar rápido.' },
  { id: 'enviadas', nome: 'Enviados', ico: 'send', folha: 'icones-correio', vazio: 'Você ainda não enviou e-mails.' },
  { id: 'rascunhos', nome: 'Rascunhos', ico: 'file-text', folha: 'icones', vazio: 'Nenhum rascunho.' },
  { id: 'arquivadas', nome: 'Arquivados', ico: 'archive', folha: 'icones-correio', vazio: 'Nenhuma conversa arquivada.' },
  { id: 'lixeira', nome: 'Lixeira', ico: 'trash', folha: 'icones-correio', vazio: 'A lixeira está vazia.' },
];
type Filtro = 'todas' | 'naoLidas' | TipoMensagem;
const FILTROS: { id: Filtro; nome: string }[] = [
  { id: 'todas', nome: 'Todos' }, { id: 'naoLidas', nome: 'Não lidos' }, { id: 'mensagem', nome: 'E-mails' }, { id: 'convite', nome: 'Convites' },
  { id: 'aprovacao', nome: 'Aprovações' }, { id: 'decisao', nome: 'Decisões' }, { id: 'aviso', nome: 'Avisos' },
];
const CORES = ['#1E3A78', '#1F7A93', '#2E7D4B', '#9A4F2C', '#8A6510', '#5F6B1E'];

/** E-mail interno do site (na tela, "E-mail"; no código e no banco, mensagens). A pasta e a conversa ficam no endereço, para o botão voltar funcionar. */
@Component({
  selector: 'app-mensagens',
  standalone: true,
  imports: [FormsModule, VazioComponent, FotoComponent, IcoComponent, EscreverComponent, ArquivosComponent],
  styleUrl: './mensagens.component.scss',
  template: `
  <div class="tela">
    <div class="cabeca"><h1>E-mail</h1>
      <label class="busca"><app-ico nome="search" /><input type="search" aria-label="Buscar e-mails" placeholder="Buscar e-mails" [ngModel]="busca()" (ngModelChange)="buscar($event)"></label>
    </div>
    @if (erro()) { <div class="erro" role="alert">{{ erro() }}</div> }
    <div class="correio">
      <div class="lado">
        <button class="btn amarelo escrever" [class.lendo]="aberta()" (click)="escrever()"><app-ico nome="pencil" />Escrever</button>
        <nav class="pastas" aria-label="Pastas">
          @for (p of pastas; track p.id) {
            <button [class.atual]="pasta() === p.id && !busca().trim()" [attr.aria-current]="pasta() === p.id && !busca().trim() ? 'page' : null" (click)="ir(p.id)">
              <app-ico [nome]="p.ico" [folha]="p.folha" /><span>{{ p.nome }}</span>@if (conta(p.id); as n) { <b class="conta">{{ n }}</b> }
            </button>
          }
        </nav>
      </div>

      <div class="painel" #painel>
        @if (aberta(); as c) {
          <div class="ferramentas">
            <button class="ib" aria-label="Voltar para a lista" title="Voltar" (click)="voltar()"><app-ico nome="arrow-left" folha="icones-correio" /></button>
            @if (pasta() === 'lixeira') { <button class="ib" aria-label="Restaurar" title="Restaurar" (click)="restaurar([c])"><app-ico nome="restore" folha="icones-correio" /></button> }
            @else {
              @if (daEntrada(c)) { <button class="ib" aria-label="Arquivar" title="Arquivar" (click)="arquivar([c])"><app-ico nome="archive" folha="icones-correio" /></button> }
              @else if (arquivada(c)) { <button class="ib" aria-label="Mover para a entrada" title="Mover para a entrada" (click)="desarquivar([c])"><app-ico nome="inbox" folha="icones-correio" /></button> }
              <button class="ib" aria-label="Excluir" title="Excluir" (click)="excluir([c])"><app-ico nome="trash" folha="icones-correio" /></button>
              @if (temRecebida(c)) { <button class="ib" aria-label="Marcar como não lida" title="Marcar como não lida" (click)="lerDepois(c)"><app-ico nome="mail" /></button> }
            }
          </div>
          <article class="leitura">
            <h2>{{ c.assunto }} @if (c.mensagens[0].tipo !== 'mensagem') { <span class="tag" [style.--c]="tipos[c.mensagens[0].tipo].cor">{{ tipos[c.mensagens[0].tipo].nome }}</span> }</h2>
            @for (m of c.mensagens; track m.id; let fim = $last) {
              <section class="carta">
                <div class="remetente">
                  <span class="avatar" aria-hidden="true" [style.background]="cor(m.de)"><app-foto [uid]="m.de" [nome]="m.deNome" /></span>
                  <button class="quem" [attr.aria-expanded]="visivel(m, fim)" (click)="dobrar(m, fim)"><b>{{ m.de === uid ? 'Eu' : m.deNome }}</b><span class="pequeno suave">{{ visivel(m, fim) ? 'para ' + nomes(m) : m.corpo }}</span></button>
                  <span class="pequeno suave quando">{{ hora(m.criadoEm) }}</span>
                  <button class="ib estrela" [class.sim]="tem(m, 'estrelaPor')" aria-label="Estrela" [attr.aria-pressed]="tem(m, 'estrelaPor')" (click)="marcar([m], 'estrelaPor', !tem(m, 'estrelaPor'))"><app-ico nome="star" /></button>
                </div>
                @if (visivel(m, fim)) { <p class="quebra texto">{{ m.corpo }}</p>@if (m.anexos?.length) { <app-arquivos class="texto" [lista]="m.anexos!" [meus]="m.de === uid" /> } }
              </section>
            }
            @if (pasta() !== 'lixeira') {
              <div class="acoes-linha responder">
                <button class="btn contorno" (click)="responder(c.ultima, false)"><app-ico nome="reply" folha="icones-correio" />Responder</button>
                @if (variosPara(c.ultima)) { <button class="btn contorno" (click)="responder(c.ultima, true)"><app-ico nome="reply-all" folha="icones-correio" />Responder a todos</button> }
                <button class="btn contorno" (click)="encaminhar(c.ultima)"><app-ico nome="forward" folha="icones-correio" />Encaminhar</button>
              </div>
            }
          </article>
        } @else if (pasta() === 'rascunhos' && !busca().trim()) {
          @for (r of servico.rascunhos(); track r.id) {
            <div class="linha rascunho">
              <button class="abre" (click)="escrevendo.set(r)"><span class="nome"><span class="aviso-rascunho">Rascunho</span></span><span class="resumo"><span class="assunto">{{ r.assunto || '(sem assunto)' }}</span><span class="suave"> – {{ r.corpo }}</span></span><span class="quando">{{ curto(r.atualizadoEm) }}</span></button>
              <span class="rapidas"><button class="ib" [attr.aria-label]="'Descartar rascunho ' + r.assunto" title="Descartar" (click)="descartar(r)"><app-ico nome="trash" folha="icones-correio" /></button></span>
            </div>
          } @empty { <app-vazio arte="cordel">{{ carregando() ? 'Carregando…' : atual().vazio }}</app-vazio> }
        } @else {
          <div class="ferramentas">
            <label class="marca-tudo" title="Selecionar"><input type="checkbox" aria-label="Selecionar todas" [checked]="escolhidas().length > 0 && escolhidas().length === lista().length" [indeterminate]="escolhidas().length > 0 && escolhidas().length < lista().length" [disabled]="!lista().length" (change)="selecionarTudo()"></label>
            @if (escolhidas().length; as n) {
              @if (pasta() === 'lixeira' && !busca().trim()) { <button class="ib" aria-label="Restaurar" title="Restaurar" (click)="restaurar(escolhidas())"><app-ico nome="restore" folha="icones-correio" /></button> }
              @else {
                @if (escolhidas().some(daEntrada)) { <button class="ib" aria-label="Arquivar" title="Arquivar" (click)="arquivar(escolhidas())"><app-ico nome="archive" folha="icones-correio" /></button> }
                @else if (escolhidas().some(arquivada)) { <button class="ib" aria-label="Mover para a entrada" title="Mover para a entrada" (click)="desarquivar(escolhidas())"><app-ico nome="inbox" folha="icones-correio" /></button> }
                <button class="ib" aria-label="Excluir" title="Excluir" (click)="excluir(escolhidas())"><app-ico nome="trash" folha="icones-correio" /></button>
                @if (escolhidas().some(temRecebida)) { <button class="ib" [attr.aria-label]="rotuloLer()" [title]="rotuloLer()" (click)="alternarLidas(escolhidas())"><app-ico [nome]="algumaNova() ? 'mail-open' : 'mail'" [folha]="algumaNova() ? 'icones-correio' : 'icones'" /></button> }
              }
              <span class="pequeno suave" role="status">{{ n }} {{ n === 1 ? 'selecionada' : 'selecionadas' }}</span>
            } @else {
              <button class="ib" aria-label="Atualizar" title="Atualizar" [disabled]="carregando()" (click)="carregar()"><app-ico nome="refresh" folha="icones-correio" /></button>
              <span class="pequeno suave" style="margin-left:auto;padding-right:8px">{{ lista().length }} {{ lista().length === 1 ? 'conversa' : 'conversas' }}</span>
            }
          </div>
          @if (pasta() === 'entrada' && !busca().trim()) {
            <div class="filtros" role="group" aria-label="Filtrar">@for (f of filtros; track f.id) { <button [class.atual]="filtro() === f.id" [attr.aria-pressed]="filtro() === f.id" (click)="filtro.set(f.id); limpar()">{{ f.nome }}</button> }</div>
          }
          @for (c of lista(); track c.id) {
            <div class="linha" [class.nova]="c.naoLida" [class.sel]="sel().has(c.id)">
              <label class="caixa"><input type="checkbox" [attr.aria-label]="'Selecionar ' + c.assunto" [checked]="sel().has(c.id)" (change)="selecionar(c.id)"></label>
              <button class="ib estrela" [class.sim]="c.estrela" aria-label="Estrela" [attr.aria-pressed]="c.estrela" (click)="estrelar(c)"><app-ico nome="star" /></button>
              <button class="abre" (click)="ir(pasta(), c.id)">
                <span class="nome">@if (c.naoLida) { <span class="bolinha" role="img" aria-label="Não lida"></span> }{{ gente(c) }}@if (c.mensagens.length > 1) { <small class="suave"> {{ c.mensagens.length }}</small> }</span>
                <span class="resumo">@if (c.ultima.tipo !== 'mensagem') { <span class="tag" [style.--c]="tipos[c.ultima.tipo].cor">{{ tipos[c.ultima.tipo].nome }}</span> }<span class="assunto">{{ c.assunto }}</span><span class="suave"> – {{ c.ultima.corpo }}</span></span>
                <span class="quando">@if (temAnexo(c)) { <app-ico nome="paperclip" /><span class="so-leitor">Com anexo. </span> }{{ curto(c.ultima.criadoEm) }}</span>
              </button>
              <span class="rapidas">
                @if (pasta() === 'lixeira' && !busca().trim()) { <button class="ib" aria-label="Restaurar" title="Restaurar" (click)="restaurar([c])"><app-ico nome="restore" folha="icones-correio" /></button> }
                @else {
                  @if (daEntrada(c)) { <button class="ib" aria-label="Arquivar" title="Arquivar" (click)="arquivar([c])"><app-ico nome="archive" folha="icones-correio" /></button> }
                  <button class="ib" aria-label="Excluir" title="Excluir" (click)="excluir([c])"><app-ico nome="trash" folha="icones-correio" /></button>
                  @if (temRecebida(c)) { <button class="ib" [attr.aria-label]="c.naoLida ? 'Marcar como lida' : 'Marcar como não lida'" [title]="c.naoLida ? 'Marcar como lida' : 'Marcar como não lida'" (click)="alternarLidas([c])"><app-ico [nome]="c.naoLida ? 'mail-open' : 'mail'" [folha]="c.naoLida ? 'icones-correio' : 'icones'" /></button> }
                }
              </span>
            </div>
          } @empty {
            @if (carregando()) { @for (i of [1, 2, 3, 4, 5]; track i) { <div class="esqueleto" style="height:28px;margin:10px 14px"></div> } }
            @else { <app-vazio arte="cordel">{{ busca().trim() ? 'Nada encontrado.' : filtro() !== 'todas' && pasta() === 'entrada' ? 'Nada neste filtro.' : atual().vazio }}</app-vazio> }
          }
          @if (temMais()) {
            <div class="centro" style="padding:12px">
              @if (busca().trim()) { <p class="pequeno suave">A busca olha só os e-mails já carregados.</p> }
              <button class="btn sec peq" [disabled]="carregando()" (click)="maisAntigas()">Carregar mais antigos</button>
            </div>
          }
        }
      </div>
    </div>
  </div>
  @for (r of janelas(); track r) { <app-escrever [inicio]="r" [contatos]="contatos()" [pessoas]="pessoas()" (fechou)="fechou($event)" /> }
  <div role="status">@if (recado(); as t) { <div class="toast recado" [class.ao-lado]="escrevendo()"><span>{{ t.texto }}</span>@if (t.desfazer) { <button (click)="desfazer()">Desfazer</button> }</div> }</div>`,
})
export class MensagensComponent implements OnInit, OnDestroy {
  private auth = inject(AuthService);
  readonly servico = inject(MensagensService);
  private agenda = inject(ContatosService);
  private router = inject(Router);
  private rota = inject(ActivatedRoute);
  readonly uid = this.auth.eu()!.uid;
  readonly tipos = TIPO;
  readonly pastas = PASTAS;
  readonly filtros = FILTROS;
  readonly hora = dataHora;
  readonly curto = quandoCurto;

  mensagens = signal<Mensagem[]>([]);
  pessoas = signal<Contato[]>([]);
  contatos = computed(() => this.pessoas().filter((c) => c.ativo && mesmaLinha(this.auth.eu()!, c)));
  pasta = signal<Pasta>('entrada');
  private conversaId = signal<string | null>(null);
  private painel = viewChild<ElementRef<HTMLElement>>('painel');
  private altura: [number, number] = [0, 0];
  busca = signal('');
  filtro = signal<Filtro>('todas');
  sel = signal<ReadonlySet<string>>(new Set());
  private dobradas = signal<Record<string, boolean>>({});
  carregando = signal(true);
  temMais = signal(false);
  erro = signal('');
  escrevendo = signal<Rascunho | null>(null);
  janelas = computed(() => { const r = this.escrevendo(); return r ? [r] : []; });
  recado = signal<{ texto: string; desfazer?: () => void } | null>(null);
  private relogio?: ReturnType<typeof setTimeout>;
  private cursor: Record<'entrada' | 'enviadas', string | null> = { entrada: null, enviadas: null };

  atual = computed(() => PASTAS.find((p) => p.id === this.pasta())!);
  aberta = computed(() => {
    const id = this.conversaId();
    return id ? agrupar(this.mensagens(), this.uid, this.pasta() === 'lixeira' ? 'lixeira' : 'todas').find((c) => c.id === id) ?? null : null;
  });
  lista = computed(() => {
    const termo = this.busca().trim();
    if (termo) return agrupar(this.mensagens(), this.uid, 'todas').filter((c) => c.mensagens.some((m) => combina(termo, m.assunto, m.corpo, m.deNome, ...m.para.map((u) => this.nome(u)))));
    const p = this.pasta();
    if (p === 'rascunhos') return [];
    const l = agrupar(this.mensagens(), this.uid, p);
    const f = this.filtro();
    if (p !== 'entrada' || f === 'todas') return l;
    return l.filter((c) => (f === 'naoLidas' ? c.naoLida : c.mensagens.some((m) => m.tipo === f)));
  });
  escolhidas = computed(() => this.lista().filter((c) => this.sel().has(c.id)));
  algumaNova = computed(() => this.escolhidas().some((c) => c.naoLida));
  rotuloLer = computed(() => (this.algumaNova() ? 'Marcar como lidas' : 'Marcar como não lidas'));

  constructor() {
    this.rota.queryParamMap.pipe(takeUntilDestroyed()).subscribe((q) => {
      const pasta = PASTAS.find((p) => p.id === q.get('pasta'))?.id ?? 'entrada', conversa = q.get('conversa');
      this.rolar(pasta, conversa);
      this.pasta.set(pasta);
      this.conversaId.set(conversa);
      this.limpar();
      this.lerAberta();
    });
  }
  async ngOnInit() {
    this.agenda.listar().then((l) => this.pessoas.set(l)).catch((e) => this.erro.set(textoErro(e)));
    this.servico.carregarRascunhos().catch((e) => console.error('Rascunhos não carregados.', e));
    await this.carregar();
    this.lerAberta();
  }
  ngOnDestroy() { clearTimeout(this.relogio); }

  // ---------- Carregar ----------
  async carregar() {
    this.carregando.set(true);
    this.erro.set('');
    try {
      const [e, s] = await Promise.all([this.servico.listar('entrada'), this.servico.listar('enviadas')]);
      this.mensagens.set([]);
      this.juntar(e, s);
    } catch (e) { this.erro.set(textoErro(e)); }
    this.carregando.set(false);
  }
  async maisAntigas() {
    this.carregando.set(true);
    const pagina = (c: 'entrada' | 'enviadas') => (this.cursor[c] ? this.servico.listar(c, this.cursor[c]!) : Promise.resolve([]));
    try { this.juntar(await pagina('entrada'), await pagina('enviadas')); } catch (e) { this.erro.set(textoErro(e)); }
    this.carregando.set(false);
  }
  private juntar(entrada: Mensagem[], enviadas: Mensagem[]) {
    const fim = (l: Mensagem[]) => (l.length === PAGINA ? l[l.length - 1].criadoEm : null);
    this.cursor = { entrada: fim(entrada), enviadas: fim(enviadas) };
    this.temMais.set(!!(this.cursor.entrada || this.cursor.enviadas));
    this.mensagens.update((l) => [...new Map([...l, ...entrada, ...enviadas].map((m) => [m.id, m])).values()]);
    this.servico.contar(this.mensagens());
  }

  // ---------- Navegar ----------
  ir(pasta: Pasta, conversa: string | null = null) {
    if (!conversa) { this.busca.set(''); this.filtro.set('todas'); }
    return this.router.navigate([], { relativeTo: this.rota, queryParams: { pasta: pasta === 'entrada' ? null : pasta, conversa } });
  }
  /** Volta para a lista sem perder a busca nem o filtro. */
  voltar() { return this.router.navigate([], { relativeTo: this.rota, queryParams: { conversa: null }, queryParamsHandling: 'merge' }); }
  /** Ao abrir, a conversa começa do topo; ao voltar, a lista fica onde estava. No celular quem rola é a página. */
  private rolar(pasta: Pasta, conversa: string | null) {
    const el = this.painel()?.nativeElement;
    if (!el) return;
    const daLista = !this.conversaId();
    if (daLista && conversa) this.altura = [el.scrollTop, scrollY];
    const [y, pagina] = !daLista && !conversa && pasta === this.pasta() ? this.altura : [0, 0];
    setTimeout(() => { el.scrollTop = y; });
    // Depois do roteador, que leva a página ao topo a cada navegação.
    if (pagina) setTimeout(() => scrollTo(0, pagina), 60);
  }
  buscar(t: string) {
    this.busca.set(t);
    this.limpar();
    if (this.conversaId()) this.voltar();
    // A busca cobre tudo fora da lixeira; sai da lixeira para as ações baterem com o que aparece.
    if (t.trim() && this.pasta() === 'lixeira') this.router.navigate([], { relativeTo: this.rota });
  }
  private lerAberta() {
    const novas = this.aberta()?.mensagens.filter((m) => naoLida(m, this.uid)) ?? [];
    if (novas.length) this.marcar(novas, 'lidoPor', true);
  }
  visivel(m: Mensagem, ultima: boolean) { return this.dobradas()[m.id] ?? ultima; }
  dobrar(m: Mensagem, ultima: boolean) { const v = !this.visivel(m, ultima); this.dobradas.update((d) => ({ ...d, [m.id]: v })); }

  // ---------- Textos ----------
  private nome(u: string) { return u === this.uid ? 'mim' : this.pessoas().find((p) => p.uid === u)?.nome ?? '—'; }
  nomes(m: Mensagem) {
    const n = m.para.map((u) => this.nome(u));
    return n.length > 3 ? `${n.slice(0, 2).join(', ')} e mais ${n.length - 2}` : n.join(', ');
  }
  gente(c: Conversa) {
    if (this.pasta() === 'enviadas' || c.mensagens.every((m) => m.de === this.uid)) return `Para: ${this.nomes(c.mensagens.filter((m) => m.de === this.uid).at(-1)!)}`;
    return [...new Set(c.mensagens.map((m) => (m.de === this.uid ? 'eu' : m.deNome)))].join(', ');
  }
  cor(u: string) { return CORES[[...u].reduce((s, l) => s + l.charCodeAt(0), 0) % CORES.length]; }
  conta(p: Pasta) {
    if (p === 'entrada') return this.servico.naoLidas();
    return p === 'rascunhos' ? this.servico.rascunhos().length : 0;
  }
  tem(m: Mensagem, marca: Marca) { return marcada(m, marca, this.uid); }
  daEntrada = (c: Conversa) => c.mensagens.some((m) => naEntrada(m, this.uid));
  arquivada = (c: Conversa) => c.mensagens.some((m) => marcada(m, 'arquivadoPor', this.uid));
  temAnexo = (c: Conversa) => c.mensagens.some((m) => m.anexos?.length);
  temRecebida = (c: Conversa) => c.mensagens.some((m) => recebida(m, this.uid));
  variosPara(m: Mensagem) { return m.de !== this.uid && destinatarios(m, this.uid, true).some((u) => u !== m.de && this.contatos().some((c) => c.uid === u)); }

  // ---------- Selecionar ----------
  limpar() { this.sel.set(new Set()); }
  selecionar(id: string) { this.sel.update((s) => { const n = new Set(s); if (!n.delete(id)) n.add(id); return n; }); }
  selecionarTudo() { this.sel.set(new Set(this.escolhidas().length === this.lista().length ? [] : this.lista().map((c) => c.id))); }

  // ---------- Marcar ----------
  /** Muda na tela na hora; se o banco recusar, desfaz. */
  async marcar(ms: Mensagem[], marca: Marca, por: boolean): Promise<boolean> {
    const ids = new Set(ms.filter((m) => this.tem(m, marca) !== por).map((m) => m.id));
    if (!ids.size) return true;
    const aplicar = (sim: boolean) => {
      this.mensagens.update((l) => l.map((m) => (ids.has(m.id) ? { ...m, [marca]: [...(m[marca] ?? []).filter((u) => u !== this.uid), ...(sim ? [this.uid] : [])] } : m)));
      this.servico.contar(this.mensagens());
    };
    aplicar(por);
    try { await this.servico.marcar([...ids], marca, por); return true; } catch (e) { aplicar(!por); this.erro.set(textoErro(e)); return false; }
  }
  private async mover(cs: Conversa[], marca: 'arquivadoPor' | 'lixoPor', por: boolean, uma: string, varias: string) {
    const ms = cs.flatMap((c) => c.mensagens).filter((m) => (marca === 'lixoPor' || recebida(m, this.uid)) && this.tem(m, marca) !== por);
    this.erro.set('');
    this.limpar();
    if (this.conversaId()) await this.voltar();
    if (await this.marcar(ms, marca, por)) this.avisar(cs.length === 1 ? uma : `${cs.length} ${varias}`, () => this.marcar(ms.map((m) => this.mensagens().find((x) => x.id === m.id) ?? m), marca, !por));
  }
  arquivar(cs: Conversa[]) { return this.mover(cs, 'arquivadoPor', true, 'Conversa arquivada.', 'conversas arquivadas.'); }
  desarquivar(cs: Conversa[]) { return this.mover(cs, 'arquivadoPor', false, 'Conversa na entrada.', 'conversas na entrada.'); }
  excluir(cs: Conversa[]) { return this.mover(cs, 'lixoPor', true, 'Conversa na lixeira.', 'conversas na lixeira.'); }
  restaurar(cs: Conversa[]) { return this.mover(cs, 'lixoPor', false, 'Conversa restaurada.', 'conversas restauradas.'); }
  estrelar(c: Conversa) { return this.marcar(c.estrela ? c.mensagens : [c.ultima], 'estrelaPor', !c.estrela); }
  alternarLidas(cs: Conversa[]) {
    const ler = cs.some((c) => c.naoLida);
    this.limpar();
    return this.marcar(cs.flatMap((c) => (ler ? c.mensagens : c.mensagens.filter((m) => recebida(m, this.uid)).slice(-1))).filter((m) => recebida(m, this.uid)), 'lidoPor', ler);
  }
  async lerDepois(c: Conversa) { await this.voltar(); await this.marcar(c.mensagens.filter((m) => recebida(m, this.uid)).slice(-1), 'lidoPor', false); }

  private avisar(texto: string, desfazer?: () => void) {
    clearTimeout(this.relogio);
    this.recado.set({ texto, desfazer });
    this.relogio = setTimeout(() => this.recado.set(null), 7000);
  }
  desfazer() { const t = this.recado(); this.recado.set(null); t?.desfazer?.(); }

  // ---------- Escrever ----------
  private abrirJanela(r: Partial<Rascunho>) { this.escrevendo.set({ id: '', uid: this.uid, para: [], assunto: '', corpo: '', conversa: null, respondeA: null, atualizadoEm: '', ...r }); }
  escrever() { this.abrirJanela({}); }
  responder(m: Mensagem, todos: boolean) {
    const para = destinatarios(m, this.uid, todos).filter((u) => u === m.de || this.contatos().some((c) => c.uid === u));
    this.abrirJanela({ para, assunto: `Re: ${semPrefixo(m.assunto)}`.slice(0, 150), conversa: idConversa(m), respondeA: m.de === this.uid ? null : m.de });
  }
  encaminhar(m: Mensagem) {
    this.abrirJanela({ assunto: `Enc: ${semPrefixo(m.assunto)}`.slice(0, 150), corpo: `\n\n---------- E-mail encaminhado ----------\nDe: ${m.deNome}\nData: ${dataHora(m.criadoEm)}\nAssunto: ${m.assunto}\n\n${m.corpo}`.slice(0, 5000), anexos: fichasCertas(m.anexos) });
  }
  async descartar(r: Rascunho) {
    try { await this.servico.apagarRascunho(r.id); this.avisar('Rascunho descartado.'); } catch (e) { this.erro.set(textoErro(e)); }
  }
  async fechou(como: 'enviada' | 'salva' | 'descartada' | 'vazia') {
    this.escrevendo.set(null);
    if (como === 'salva') this.avisar('Rascunho salvo.');
    if (como === 'descartada') this.avisar('Rascunho descartado.');
    if (como === 'enviada') { this.avisar('E-mail enviado.'); await this.carregar(); }
  }
}
