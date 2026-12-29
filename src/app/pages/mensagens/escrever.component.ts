import { AfterViewInit, Component, ElementRef, OnDestroy, OnInit, computed, inject, input, output, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { textoErro } from '../../core/erros';
import { ROTULO_CARGO } from '../../core/escopo';
import { MensagensService } from '../../core/mensagens.service';
import { Arquivo, Contato, Rascunho } from '../../core/models';
import { AnexarComponent } from '../../ui/anexar.component';
import { combina } from '../../regras/conversas';
import { IcoComponent } from '../../ui/ico.component';

/** Janela de escrever: destinatários com sugestões e rascunho salvo sozinho. */
@Component({
  selector: 'app-escrever',
  standalone: true,
  imports: [FormsModule, IcoComponent, AnexarComponent],
  styles: [`
    .janela { position: fixed; inset: 0; z-index: 65; display: flex; flex-direction: column; background: #fff; }
    .topo { display: flex; align-items: center; gap: 4px; padding: 4px 6px 4px 16px; background: var(--azul-escuro); color: #fff; border-bottom: 3px solid var(--verde-base); }
    .topo b { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font: 700 var(--t-14)/1.3 var(--fonte-titulo); }
    .topo button { width: 40px; height: 40px; border: 0; border-radius: var(--raio-campo); background: none; color: #fff; cursor: pointer; }
    .topo button:hover { background: rgba(255, 255, 255, .14); }
    .topo app-ico { margin: 0; }
    .minimizar { display: none; }
    .corpo { flex: 1; min-height: 0; display: flex; flex-direction: column; padding: 0 16px; overflow: auto; }
    .para { position: relative; display: flex; flex-wrap: wrap; align-items: center; gap: 6px; padding: 6px 0; border-bottom: 1px solid var(--linha); }
    .pessoa { display: inline-flex; align-items: center; max-width: 100%; border-radius: var(--raio-pilula); background: var(--azul-claro); color: var(--azul-escuro); font-size: var(--t-14); padding-left: 12px; }
    .pessoa button { border: 0; background: none; color: inherit; width: 32px; height: 32px; cursor: pointer; border-radius: 50%; }
    .pessoa button:hover { background: #C6D6F1; }
    input, textarea { border: 0; border-radius: 0; padding: 10px 0; }
    input:focus, textarea:focus { box-shadow: none; }
    .para:focus-within, .assunto:focus { border-color: var(--azul-base); box-shadow: 0 1px 0 var(--azul-base); }
    .para input { flex: 1; width: auto; min-width: 130px; padding: 4px 0; min-height: 36px; }
    .assunto { border-bottom: 1px solid var(--linha); flex: none; }
    textarea { flex: 1; min-height: 140px; resize: none; }
    .sugestoes { position: absolute; z-index: 2; left: 0; right: 0; top: 100%; max-height: 264px; overflow: auto; background: #fff; border: 1px solid var(--linha); border-radius: 0 0 var(--raio-card) var(--raio-card); box-shadow: var(--sombra-2); }
    .sugestoes button { display: block; width: 100%; min-height: 44px; padding: 8px 14px; border: 0; background: none; font: inherit; font-size: var(--t-14); text-align: left; cursor: pointer; color: var(--texto); }
    .sugestoes button:hover, .sugestoes button:focus-visible { background: var(--azul-claro); }
    .pe { display: flex; align-items: center; gap: 10px; padding: 10px 16px calc(10px + env(safe-area-inset-bottom)); }
    .clipe { display: grid; place-items: center; width: 44px; height: 44px; border: 0; border-radius: 50%; background: none; color: var(--suave); cursor: pointer; } .clipe:hover { background: var(--fundo); } .clipe app-ico { margin: 0; width: 20px; height: 20px; }
    .repassados { display: flex; flex-wrap: wrap; gap: 6px; list-style: none; margin: 0; padding: 6px 0 0; } .repassados li { display: inline-flex; align-items: center; max-width: 100%; padding-left: 10px; border-radius: var(--raio-card); background: var(--azul-claro); font-size: var(--t-14); } .repassados span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .repassados button { width: 36px; height: 36px; border: 0; background: none; cursor: pointer; }
    .pe .btn { border-radius: var(--raio-pilula); }
    @media (min-width: 900px) {
      .janela { inset: auto 24px 0 auto; width: 520px; height: min(560px, calc(100vh - 40px)); border-radius: 12px 12px 0 0; overflow: hidden; box-shadow: var(--sombra-2); }
      .janela.mini { height: auto; width: 300px; }
      .mini .corpo, .mini .pe { display: none; }
      .minimizar { display: block; }
    }
  `],
  template: `
  <section class="janela" [class.mini]="mini()" role="dialog" [attr.aria-label]="titulo()" (keydown.escape)="fechar()" (keydown.control.enter)="enviar()" (keydown.meta.enter)="enviar()" (paste)="anexar().colar($event)" (dragover)="$event.preventDefault()" (drop)="anexar().soltar($event)">
    <div class="topo"><b>{{ titulo() }}</b>
      <button type="button" class="minimizar" [attr.aria-label]="mini() ? 'Abrir janela' : 'Minimizar'" [attr.aria-expanded]="!mini()" (click)="mini.set(!mini())"><app-ico nome="minus" folha="icones-correio" /></button>
      <button type="button" aria-label="Salvar e fechar" title="Salvar e fechar" [disabled]="enviando()" (click)="fechar()"><app-ico nome="x" /></button>
    </div>
    <div class="corpo">
      <div class="para" (focusout)="saiu($event)">
        <span class="suave pequeno">Para</span>
        @for (u of para(); track u) { <span class="pessoa">{{ nome(u) }}<button type="button" [attr.aria-label]="'Tirar ' + nome(u)" (click)="tirar(u)">✕</button></span> }
        <input #campoPara aria-label="Adicionar destinatário" autocomplete="off" [placeholder]="para().length ? '' : 'Nome ou função'" [ngModel]="termo()" (ngModelChange)="termo.set($event); aberta.set(true)" (focus)="aberta.set(true)" (click)="aberta.set(true)" (keydown.enter)="primeiro($event)" (keydown.backspace)="voltar()">
        @if (aberta()) {
          <div class="sugestoes">
            @if (!termo().trim() && faltam().length > 1) { <button type="button" (click)="incluir(faltam())"><b>Todos</b>&ngsp;<span class="suave">· {{ faltam().length }} pessoas da sua linha</span></button> }
            @for (c of sugestoes(); track c.uid) { <button type="button" (click)="incluir([c])"><b>{{ c.nome }}</b>&ngsp;<span class="suave">· {{ cargos[c.cargo] }}</span></button> }
            @empty { <p class="suave pequeno" style="margin:12px 14px">{{ termo().trim() ? 'Ninguém com esse nome na sua linha.' : 'Não há mais ninguém na sua linha.' }}</p> }
          </div>
        }
      </div>
      <input class="assunto" aria-label="Assunto" placeholder="Assunto" maxlength="150" [(ngModel)]="assunto" (ngModelChange)="mudou()">
      <textarea #texto aria-label="Texto do e-mail" placeholder="Escreva seu e-mail" maxlength="5000" [(ngModel)]="corpo" (ngModelChange)="mudou()"></textarea>
      @if (repassados().length) { <ul class="repassados" aria-label="Arquivos encaminhados">@for (a of repassados(); track a.id) { <li><span>{{ a.nome }}</span><button type="button" [attr.aria-label]="'Tirar ' + a.nome" (click)="tirarRepassado(a.id)">✕</button></li> }</ul> }
      <app-anexar [(arquivos)]="arquivos" (falhou)="erro.set($event)" />
      @if (arquivos().length) { <p class="pequeno suave" style="margin:0 0 6px">Os arquivos não ficam no rascunho.</p> }
      @if (erro()) { <div class="erro" role="alert">{{ erro() }}</div> }
    </div>
    <div class="pe">
      <button type="button" class="btn" [disabled]="enviando()" (click)="enviar()">{{ enviando() ? 'Enviando…' : 'Enviar' }}</button>
      <button type="button" class="clipe" aria-label="Anexar imagem, PDF, Word ou Excel" title="Anexar imagem, PDF, Word ou Excel" [disabled]="enviando()" (click)="anexar().abrir()"><app-ico nome="paperclip" /></button>
      <span class="pequeno suave" style="flex:1" role="status">{{ aviso() }}</span>
      <button type="button" class="btn fantasma peq" [disabled]="enviando()" (click)="descartar()"><app-ico nome="trash" folha="icones-correio" />Descartar</button>
    </div>
  </section>`,
})
export class EscreverComponent implements OnInit, AfterViewInit, OnDestroy {
  private servico = inject(MensagensService);
  readonly inicio = input.required<Rascunho>();
  /** Quem pode receber: a linha de coordenação */
  readonly contatos = input.required<Contato[]>();
  /** Todos do campo, só para mostrar os nomes */
  readonly pessoas = input.required<Contato[]>();
  readonly fechou = output<'enviada' | 'salva' | 'descartada' | 'vazia'>();
  readonly cargos = ROTULO_CARGO;
  private campoPara = viewChild.required<ElementRef<HTMLInputElement>>('campoPara');
  private texto = viewChild.required<ElementRef<HTMLTextAreaElement>>('texto');

  para = signal<string[]>([]);
  termo = signal('');
  aberta = signal(false);
  mini = signal(false);
  arquivos = signal<File[]>([]);
  /** Arquivos do e-mail que está sendo encaminhado */
  repassados = signal<Arquivo[]>([]);
  readonly anexar = viewChild.required(AnexarComponent);
  enviando = signal(false);
  erro = signal('');
  aviso = signal('');
  assunto = '';
  corpo = '';
  private id = '';
  private salvo = '';
  private relogio?: ReturnType<typeof setTimeout>;
  /** Gravações em ordem: evita criar dois rascunhos ou deixar um para trás ao enviar. */
  private fila: Promise<void> = Promise.resolve();
  private fim = false;

  titulo = computed(() => (this.inicio().conversa ? 'Responder' : 'Novo e-mail'));
  faltam = computed(() => this.contatos().filter((c) => !this.para().includes(c.uid)));
  sugestoes = computed(() => this.faltam().filter((c) => combina(this.termo(), c.nome, ROTULO_CARGO[c.cargo])));

  ngOnInit() {
    const r = this.inicio();
    this.id = r.id;
    this.para.set(r.para);
    this.assunto = r.assunto;
    this.corpo = r.corpo;
    this.repassados.set(r.anexos ?? []);
    this.salvo = this.retrato();
  }
  ngAfterViewInit() {
    // Sem abrir as sugestões por cima do texto ao responder.
    setTimeout(() => (this.para().length ? this.texto() : this.campoPara()).nativeElement.focus());
  }
  ngOnDestroy() {
    clearTimeout(this.relogio);
    if (!this.fim) this.salvar().catch((e) => console.error('Rascunho não salvo.', e));
  }

  nome(u: string) { return this.pessoas().find((p) => p.uid === u)?.nome ?? '—'; }
  incluir(cs: Contato[]) {
    this.para.update((l) => [...l, ...cs.map((c) => c.uid)]);
    this.termo.set('');
    this.mudou();
    this.campoPara().nativeElement.focus();
    this.aberta.set(false);
  }
  tirarRepassado(id: string) { this.repassados.update((l) => l.filter((a) => a.id !== id)); this.mudou(); }
  tirar(u: string) { this.para.update((l) => l.filter((x) => x !== u)); this.mudou(); this.campoPara().nativeElement.focus(); }
  primeiro(e: Event) {
    if ((e as KeyboardEvent).ctrlKey || (e as KeyboardEvent).metaKey) return;
    e.preventDefault();
    const c = this.sugestoes()[0];
    if (this.termo().trim() && c) this.incluir([c]);
  }
  voltar() { if (!this.termo() && this.para().length) this.tirar(this.para()[this.para().length - 1]); }
  saiu(e: FocusEvent) { if (!(e.currentTarget as HTMLElement).contains(e.relatedTarget as Node | null)) this.aberta.set(false); }

  mudou() {
    this.aviso.set('');
    clearTimeout(this.relogio);
    this.relogio = setTimeout(() => this.salvar().then(() => { if (this.id) this.aviso.set('Rascunho salvo'); }).catch(() => this.aviso.set('Rascunho não salvo')), 3000);
  }
  private retrato() { return JSON.stringify([this.para(), this.assunto, this.corpo, this.repassados().map((a) => a.id)]); }
  private vazio() { return !this.para().length && !this.assunto.trim() && !this.corpo.trim(); }
  private salvar(): Promise<void> {
    const passo = async () => {
      const agora = this.retrato();
      if (agora === this.salvo || (this.vazio() && !this.id)) return;
      this.id = await this.servico.salvarRascunho({ ...this.inicio(), id: this.id, para: this.para(), assunto: this.assunto, corpo: this.corpo, anexos: this.repassados() });
      this.salvo = agora;
    };
    const feito = this.fila.then(passo);
    this.fila = feito.catch(() => undefined);
    return feito;
  }
  private async tirarRascunho() {
    clearTimeout(this.relogio);
    await this.fila;
    if (this.id) await this.servico.apagarRascunho(this.id);
  }

  async fechar() {
    if (this.enviando()) return;
    clearTimeout(this.relogio);
    try {
      if (this.vazio()) await this.tirarRascunho(); else await this.salvar();
      this.fim = true;
      this.fechou.emit(this.id && !this.vazio() ? 'salva' : 'vazia');
    } catch (e) { this.erro.set(`O rascunho não foi salvo. ${textoErro(e)}`); }
  }
  async descartar() {
    try {
      await this.tirarRascunho();
      this.fim = true;
      this.fechou.emit('descartada');
    } catch (e) { this.erro.set(textoErro(e)); }
  }
  async enviar() {
    if (this.enviando()) return;
    clearTimeout(this.relogio);
    this.enviando.set(true);
    this.erro.set('');
    try {
      await this.servico.escrever({ para: this.para(), assunto: this.assunto, corpo: this.corpo, conversa: this.inicio().conversa, respondeA: this.inicio().respondeA, anexos: this.repassados() }, this.arquivos());
      this.fim = true;
      // A mensagem já foi: um rascunho que sobrar não pode parecer erro de envio.
      await this.tirarRascunho().catch((e) => console.error('Rascunho não apagado.', e));
      this.fechou.emit('enviada');
    } catch (e) { this.erro.set(textoErro(e)); }
    this.enviando.set(false);
  }
}
