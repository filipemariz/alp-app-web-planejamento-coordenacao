import { Component, ElementRef, OnDestroy, OnInit, computed, effect, inject, signal, untracked, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { ChatService, Destino, Fala, MAX_FALA } from '../../core/chat.service';
import { ContatosService } from '../../core/contatos.service';
import { textoErro } from '../../core/erros';
import { ROTULO_CARGO, nomeDistrito, nomeRegiao } from '../../core/escopo';
import { Contato } from '../../core/models';
import { brDay, dayKey } from '../../regras/datas';
import { AnexarComponent } from '../../ui/anexar.component';
import { ArquivosComponent } from '../../ui/arquivos.component';
import { FotoComponent } from '../../ui/foto.component';
import { IcoComponent } from '../../ui/ico.component';

const POR_VEZ = 50;
/** Falas seguidas da mesma pessoa, dentro deste tempo, ficam juntas */
const JUNTAS = 5 * 60_000;
const HORA = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Recife' });

/** Chat no estilo do Slack: canais e mensagens diretas à esquerda, conversa à direita. Só mensagens e arquivos, sem ligações. */
@Component({
  selector: 'app-chat',
  standalone: true,
  imports: [FormsModule, FotoComponent, IcoComponent, AnexarComponent, ArquivosComponent],
  styles: [`
    .tela { display: grid; grid-template: minmax(0, 1fr) / minmax(0, 1fr); height: calc(100dvh - 56px - 62px - env(safe-area-inset-bottom)); background: #fff; }
    .lista { min-height: 0; padding: 14px 8px 20px; overflow-y: auto; background: var(--azul-escuro); color: #E3EEFA; scrollbar-width: thin; scrollbar-color: rgba(255, 255, 255, .3) transparent; }
    .lista h1 { margin: 0 8px 12px; font-size: 1.25rem; color: #fff; }
    .busca { position: relative; margin: 0 4px 14px; }
    .busca app-ico { position: absolute; left: 12px; top: 13px; margin: 0; color: #E3EEFA; }
    .busca input { min-height: 42px; padding-left: 38px; border-color: rgba(255, 255, 255, .3); background: rgba(255, 255, 255, .08); color: #fff; } .busca input::placeholder { color: #D5E3F5; }
    .lista h2 { margin: 14px 8px 4px; font: 700 var(--t-12)/1.4 var(--fonte-corpo); color: #D5E3F5; }
    .ir { display: flex; align-items: center; gap: 10px; width: 100%; min-height: 40px; padding: 5px 10px; border: 0; border-radius: 6px; background: none; font: 400 .94rem/1.3 var(--fonte-corpo); color: inherit; text-align: left; cursor: pointer; }
    .ir:hover { background: rgba(255, 255, 255, .09); }
    .ir .rot { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .ir .cerq { flex: none; width: 24px; font-size: 1.1rem; text-align: center; opacity: .8; }
    .ir.nova { color: #fff; font-weight: 800; }
    .ir.atual { background: var(--azul-medio); color: #fff; }
    .avatar { flex: none; display: grid; place-items: center; width: 38px; height: 38px; overflow: hidden; border-radius: var(--raio-card); background: var(--azul-base); color: #fff; font: 800 1rem/1 var(--fonte-titulo); }
    .ir .avatar { width: 24px; height: 24px; border-radius: 5px; background: var(--azul-medio); font-size: .75rem; }

    .conversa { display: flex; flex-direction: column; min-width: 0; min-height: 0; }
    .alto { display: flex; align-items: center; gap: 10px; min-height: 60px; padding: 8px 18px 8px 10px; border-bottom: 1px solid var(--linha); }
    .alto h2 { min-width: 0; margin: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 1.1rem; }
    .alto small { display: block; overflow: hidden; text-overflow: ellipsis; font: 400 var(--t-12)/1.3 var(--fonte-corpo); color: var(--suave); }
    .icone { flex: none; display: grid; place-items: center; width: 44px; height: 44px; padding: 0; border: 0; border-radius: var(--raio-card); background: none; color: var(--suave); cursor: pointer; } .icone:hover { background: var(--fundo); color: var(--azul-escuro); } .icone app-ico { margin: 0; width: 20px; height: 20px; }
    .falas { flex: 1; min-height: 0; padding: 12px 0; overflow-y: auto; overscroll-behavior: contain; outline-offset: -3px; }
    .comeco { padding: 20px 20px 8px; } .comeco h3 { margin: 0 0 4px; }
    .dia { display: flex; align-items: center; gap: 12px; margin: 14px 20px; font: 700 var(--t-12)/1 var(--fonte-corpo); color: var(--suave); } .dia::before, .dia::after { content: ''; flex: 1; border-top: 1px solid var(--linha); }
    .fala { display: grid; grid-template-columns: 38px minmax(0, 1fr); gap: 0 12px; padding: 7px 20px 3px; font-size: .95rem; line-height: 1.45; }
    .fala.junto { padding-top: 1px; } .fala:hover { background: var(--fundo); }
    .fala .quem { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0 8px; } .fala time { font-size: var(--t-12); color: var(--suave); }
    .fala .lado { font-size: .68rem; line-height: 1.4rem; color: var(--suave); text-align: right; opacity: 0; } .fala:hover .lado { opacity: 1; }
    .fala.enviando { opacity: .6; }
    .fala .corpo { grid-column: 2; min-width: 0; }
    .compor { margin: 0 14px 14px; padding: 4px 6px 4px 12px; border: 1px solid #8794A8; border-radius: var(--raio-card); }
    .compor:focus-within { border-color: var(--azul-base); box-shadow: 0 0 0 1px var(--azul-base); }
    .compor textarea { display: block; min-height: 40px; max-height: 40dvh; padding: 9px 0; border: 0; background: none; resize: none; field-sizing: content; } .compor textarea:focus { box-shadow: none; outline: none; }
    .pe { display: flex; align-items: center; gap: 4px; margin-left: -8px; } .pe .dica { flex: 1; min-width: 0; font-size: var(--t-12); color: var(--suave); }
    .pe .btn { min-height: 40px; }
    .vazia { display: grid; place-content: center; padding: 24px; text-align: center; }
    @media (max-width: 899px) { .tela.aberta .lista, .tela:not(.aberta) .conversa { display: none; } .ir { min-height: 46px; } .fala { padding-inline: 12px; } .dia { margin-inline: 12px; } .compor { margin: 0 8px 8px; } }
    @media (min-width: 900px) { .tela { grid-template-columns: 250px minmax(0, 1fr); height: 100dvh; } .volta { display: none; } .alto { padding-left: 20px; } }`],
  template: `
  <div class="tela" [class.aberta]="destino()">
    <aside class="lista" aria-label="Canais e pessoas">
      <h1>Chat</h1>
      <div class="busca"><app-ico nome="search" /><input type="search" aria-label="Buscar canal ou pessoa" placeholder="Buscar" [ngModel]="busca()" (ngModelChange)="busca.set($event)"></div>
      @if (canais().length) {
        <h2>Canais</h2>
        @for (c of canais(); track c.id) {
          <button type="button" class="ir" [class.atual]="ehAtual('canal', c.id)" [class.nova]="servico.canalNovo(c.id)" [attr.aria-current]="ehAtual('canal', c.id) ? 'true' : null" (click)="ir('canal', c.id)"><span class="cerq" aria-hidden="true">#</span><span class="rot">{{ c.nome }}</span>@if (servico.canalNovo(c.id)) { <span class="novos">Nova</span> }</button>
        }
      }
      @if (diretas().length) {
        <h2>Mensagens diretas</h2>
        @for (x of diretas(); track x.p.uid) {
          <button type="button" class="ir" [class.atual]="ehAtual('pessoa', x.p.uid)" [class.nova]="x.nova" [attr.aria-current]="ehAtual('pessoa', x.p.uid) ? 'true' : null" [title]="funcao(x.p)" (click)="ir('pessoa', x.p.uid)"><span class="avatar" aria-hidden="true"><app-foto [uid]="x.p.uid" [nome]="x.p.nome" /></span><span class="rot">{{ x.p.nome }}</span>@if (x.nova) { <span class="novos">Nova</span> }</button>
        }
      }
      @if (outros().length) {
        <h2>Pessoas</h2>
        @for (p of outros(); track p.uid) {
          <button type="button" class="ir" [class.atual]="ehAtual('pessoa', p.uid)" [title]="funcao(p)" (click)="ir('pessoa', p.uid)"><span class="avatar" aria-hidden="true"><app-foto [uid]="p.uid" [nome]="p.nome" /></span><span class="rot">{{ p.nome }}</span></button>
        }
      }
      @if (busca().trim() && !canais().length && !diretas().length && !outros().length) { <p class="pequeno" style="margin:12px 8px">Nada encontrado.</p> }
    </aside>

    <section class="conversa" [attr.aria-label]="titulo()" (dragover)="$event.preventDefault()" (drop)="anexar()?.soltar($event)">
      @if (destino(); as d) {
        <div class="alto">
          <button type="button" class="icone volta" aria-label="Voltar para a lista" (click)="fechar()"><app-ico nome="arrow-left" folha="icones-correio" /></button>
          @if (outro(); as o) { <span class="avatar" aria-hidden="true"><app-foto [uid]="o.uid" [nome]="o.nome" /></span> }
          <h2>{{ titulo() }}<small>{{ subtitulo() }}</small></h2>
        </div>
        <div class="falas" #trilho role="log" aria-label="Mensagens" tabindex="0">
          @if (falas().length >= quantas()) { <p class="centro"><button type="button" class="btn peq sec" (click)="maisAntigas()">Ver mensagens anteriores</button></p> }
          @else if (!carregando()) { <div class="comeco"><h3>{{ titulo() }}</h3><p class="suave" style="margin:0">{{ d.tipo === 'canal' ? 'Este é o começo do canal. Quem participa: ' + subtitulo() + '.' : 'Este é o começo da conversa. Só vocês dois veem as mensagens.' }}</p></div> }
          @for (l of linhas(); track l.f.id) {
            @if (l.dia) { <div class="dia">{{ l.dia }}</div> }
            <div class="fala" [class.junto]="l.junto" [class.enviando]="l.f.enviando">
              @if (l.junto) { <span class="lado" aria-hidden="true">{{ l.hora }}</span> }
              @else { <span class="avatar" aria-hidden="true"><app-foto [uid]="l.f.de" [nome]="nome(l.f.de)" /></span> }
              <div class="corpo">
                @if (!l.junto) { <div class="quem"><b>{{ nome(l.f.de) }}</b><time>{{ l.f.enviando ? 'Enviando…' : l.hora }}</time></div> }
                @if (l.f.texto) { <span class="quebra">{{ l.f.texto }}</span> }
                @if (l.f.anexos?.length) { <app-arquivos [lista]="l.f.anexos!" [meus]="l.f.de === uid" /> }
              </div>
            </div>
          }
          @if (carregando() && !falas().length) { <p class="suave centro" role="status">Carregando…</p> }
          @if (visto()) { <p class="pequeno suave" style="margin:4px 20px;text-align:right">Vista</p> }
        </div>
        @if (erro()) { <div class="erro" role="alert" style="margin:0 14px 8px">{{ erro() }}</div> }
        @if (d.tipo === 'canal' || outro()?.ativo) {
          <form class="compor" (ngSubmit)="enviar()">
            <textarea #campo name="texto" rows="1" [maxlength]="max" [attr.aria-label]="'Mensagem para ' + titulo()" [placeholder]="'Mensagem para ' + titulo()" [(ngModel)]="texto" (keydown.enter)="noEnter($event)" (paste)="anexar()?.colar($event)"></textarea>
            <app-anexar [(arquivos)]="arquivos" (falhou)="falha.set($event)" />
            <div class="pe">
              <button type="button" class="icone" aria-label="Anexar imagem, PDF, Word ou Excel" title="Anexar imagem, PDF, Word ou Excel" [disabled]="enviando()" (click)="anexar()?.abrir()"><app-ico nome="paperclip" /></button>
              <span class="dica" role="status">{{ enviando() ? 'Enviando arquivos…' : '' }}</span>
              <button class="btn peq" [disabled]="enviando() || !(texto.trim() || arquivos().length)"><app-ico nome="send" folha="icones-correio" />Enviar</button>
            </div>
          </form>
        } @else if (outro()) { <p class="pequeno suave centro" style="padding:12px;margin:0">Esta pessoa não tem mais acesso ao site.</p> }
      } @else { <div class="vazia suave" style="flex:1">Escolha um canal ou uma pessoa.</div> }
    </section>
  </div>`,
})
export class ChatComponent implements OnInit, OnDestroy {
  readonly servico = inject(ChatService);
  private contatos = inject(ContatosService);
  private router = inject(Router);
  private rota = inject(ActivatedRoute);
  readonly uid = inject(AuthService).eu()!.uid;
  readonly max = MAX_FALA;
  private trilho = viewChild<ElementRef<HTMLElement>>('trilho');
  private campo = viewChild<ElementRef<HTMLTextAreaElement>>('campo');
  readonly anexar = viewChild(AnexarComponent);

  private pessoas = signal<Contato[]>([]);
  busca = signal('');
  destino = signal<Destino | null>(null);
  falas = signal<Fala[]>([]);
  quantas = signal(POR_VEZ);
  carregando = signal(false);
  enviando = signal(false);
  arquivos = signal<File[]>([]);
  falha = signal('');
  erro = computed(() => this.falha() || (this.servico.erro() ? textoErro(this.servico.erro()) : ''));
  texto = '';
  private naAba = signal(!document.hidden);
  private parar?: () => void;
  private marcado = '';
  /** O que foi escrito e ainda não enviado, por conversa */
  private guardados = new Map<string, { texto: string; arquivos: File[] }>();

  private achou = (s: string) => limpo(s).includes(limpo(this.busca()));
  canais = computed(() => this.servico.canais().filter((c) => this.achou(c.nome)));
  diretas = computed(() => this.servico.chats().flatMap((c) => {
    const p = this.pessoas().find((x) => x.uid !== this.uid && c.pessoas.includes(x.uid));
    return p && this.achou(p.nome) ? [{ p, nova: this.servico.novo(c) }] : [];
  }));
  outros = computed(() => {
    const com = new Set(this.servico.chats().flatMap((c) => c.pessoas));
    return this.pessoas().filter((p) => p.ativo && p.uid !== this.uid && !com.has(p.uid) && this.achou(p.nome));
  });
  outro = computed(() => { const d = this.destino(); return d?.tipo === 'pessoa' ? this.pessoas().find((p) => p.uid === d.id) : undefined; });
  private canal = computed(() => { const d = this.destino(); return d?.tipo === 'canal' ? this.servico.canais().find((c) => c.id === d.id) : undefined; });
  titulo = computed(() => (this.canal() ? `#${this.canal()!.nome}` : this.outro()?.nome ?? 'Conversa'));
  subtitulo = computed(() => this.canal()?.descricao ?? (this.outro() ? this.funcao(this.outro()!) : ''));
  linhas = computed(() => {
    const hoje = dayKey(new Date()), ontem = dayKey(new Date(Date.now() - 86_400_000));
    let antes: { de: string; em: number; dia: string } | null = null;
    return this.falas().map((f) => {
      const em = f.criadoEm.toMillis(), dia = dayKey(new Date(em));
      const outroDia = antes?.dia !== dia;
      const junto = !outroDia && antes!.de === f.de && em - antes!.em < JUNTAS;
      antes = { de: f.de, em, dia };
      return { f, junto, hora: HORA.format(em), dia: outroDia ? (dia === hoje ? 'Hoje' : dia === ontem ? 'Ontem' : brDay(dia)) : '' };
    });
  });
  visto = computed(() => {
    const d = this.destino(), c = d?.tipo === 'pessoa' ? this.servico.conversa(d.id) : undefined;
    return !!c && c.ultimaDe === this.uid && (c.lidoEm[d!.id]?.toMillis() ?? 0) >= c.ultimaEm.toMillis();
  });

  constructor() {
    // A conversa fica no endereço, para o botão voltar do celular funcionar.
    this.rota.queryParamMap.pipe(takeUntilDestroyed()).subscribe((q) => {
      const canal = q.get('canal'), com = q.get('com');
      if (canal && this.servico.canais().some((c) => c.id === canal)) this.mostrar({ tipo: 'canal', id: canal });
      else if (com) this.mostrar({ tipo: 'pessoa', id: com });
      else if (matchMedia('(min-width: 900px)').matches) this.mostrar({ tipo: 'canal', id: 'geral' });
      else this.mostrar(null);
    });
    // Só conta como lida com a conversa aberta e a aba do navegador à mostra. Uma gravação por mensagem recebida.
    effect(() => {
      const d = this.destino(), marca = d ? this.servico.porLer(d) : '';
      if (!d || !marca || !this.naAba() || marca === this.marcado) return;
      this.marcado = marca;
      untracked(() => this.servico.marcarLido(d).catch((e) => console.error('Leitura não marcada.', e)));
    });
  }
  private aoMudarAba = () => this.naAba.set(!document.hidden);
  ngOnInit() {
    document.addEventListener('visibilitychange', this.aoMudarAba);
    this.contatos.listar().then((l) => this.pessoas.set(l)).catch((e) => this.falha.set(textoErro(e)));
  }
  ngOnDestroy() { this.parar?.(); document.removeEventListener('visibilitychange', this.aoMudarAba); }

  ehAtual(tipo: Destino['tipo'], id: string) { const d = this.destino(); return d?.tipo === tipo && d.id === id; }
  ir(tipo: Destino['tipo'], id: string) { return this.router.navigate([], { relativeTo: this.rota, queryParams: tipo === 'canal' ? { canal: id } : { com: id } }); }
  fechar() { return this.router.navigate([], { relativeTo: this.rota }); }

  private mostrar(d: Destino | null) {
    const antes = this.destino();
    if (antes) this.guardados.set(chave(antes), { texto: this.texto, arquivos: this.arquivos() });
    const g = d && this.guardados.get(chave(d));
    this.parar?.();
    this.destino.set(d);
    this.falas.set([]);
    this.falha.set('');
    this.texto = g?.texto ?? '';
    this.arquivos.set(g?.arquivos ?? []);
    this.quantas.set(POR_VEZ);
    if (!d) return;
    this.ouvir(d);
    if (matchMedia('(min-width: 900px)').matches) setTimeout(() => this.campo()?.nativeElement.focus());
  }
  maisAntigas() { this.quantas.update((n) => n + POR_VEZ); this.ouvir(this.destino()!, true); }

  private ouvir(d: Destino, antigas = false) {
    this.parar?.();
    this.carregando.set(true);
    let ultima = this.falas().at(-1)?.id;
    this.parar = this.servico.ouvir(d, this.quantas(), (l) => {
      const t = this.trilho()?.nativeElement;
      const doFim = t ? t.scrollHeight - t.scrollTop : 0;
      const noFim = !t || doFim - t.clientHeight < 80;
      const nova = l.at(-1);
      this.falas.set(l);
      this.carregando.set(false);
      // Quem está lendo mensagens antigas não é puxado para baixo quando chega uma nova.
      if (nova && nova.id !== ultima && (noFim || nova.de === this.uid)) this.descer();
      // Ao trazer as anteriores, a leitura continua no mesmo ponto.
      else if (antigas && t) { antigas = false; setTimeout(() => { t.scrollTop = t.scrollHeight - doFim; }); }
      ultima = nova?.id;
    }, (e) => { this.carregando.set(false); this.falha.set(textoErro(e)); });
  }
  private descer() { setTimeout(() => { const t = this.trilho()?.nativeElement; if (t) t.scrollTop = t.scrollHeight; }); }

  /** Enter envia; Shift+Enter pula linha. Durante a composição de acentos, o Enter é do teclado. */
  noEnter(ev: Event) {
    const e = ev as KeyboardEvent;
    if (e.shiftKey || e.isComposing) return;
    e.preventDefault();
    this.enviar();
  }
  async enviar() {
    const d = this.destino(), texto = this.texto, arquivos = this.arquivos();
    if (!d || this.enviando() || !(texto.trim() || arquivos.length)) return;
    this.texto = '';
    this.arquivos.set([]);
    this.falha.set('');
    // Só com arquivos vale esperar: texto puro aparece na hora.
    this.enviando.set(arquivos.length > 0);
    try { await this.servico.enviar(d, texto, arquivos); } catch (e) {
      // Devolve o que foi escrito, para tentar de novo.
      if (this.ehAtual(d.tipo, d.id)) { this.texto ||= texto; if (!this.arquivos().length) this.arquivos.set(arquivos); this.falha.set(textoErro(e)); }
      else this.guardados.set(chave(d), { texto, arquivos });
    }
    this.enviando.set(false);
  }

  nome(u: string) { return this.pessoas().find((p) => p.uid === u)?.nome ?? '…'; }
  funcao(c: Contato) { return [ROTULO_CARGO[c.cargo], c.cargo === 'regional' ? nomeRegiao(c.regiao) : nomeDistrito(c.distritoId)].filter(Boolean).join(' · '); }
}

const chave = (d: Destino) => `${d.tipo}:${d.id}`;
const limpo = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
