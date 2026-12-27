import { ChangeDetectorRef, Component, ElementRef, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { Curso, CursosService, porTrilha } from '../../core/cursos.service';
import { textoErro } from '../../core/erros';
import { EXEMPLOS } from '../../data/cursos';
import { CODIGO_VIDEO } from '../../regras/youtube';
import { IcoComponent } from '../../ui/ico.component';
import { CapaComponent } from './capa.component';
import { FileiraComponent } from './fileira.component';

/** Estudos: catálogo de cursos com um destaque no topo e uma fileira por trilha. */
@Component({
  selector: 'app-estudos',
  standalone: true,
  imports: [RouterLink, IcoComponent, CapaComponent, FileiraComponent],
  styles: [`
    :host { --noite: var(--azul-noite); --margem: 16px; }
    .tela { position: relative; min-height: calc(100dvh - 56px); padding-bottom: 96px; overflow: hidden; background: var(--noite); color: #fff; }
    .destaque { position: relative; isolation: isolate; display: flex; flex-direction: column; justify-content: flex-end; min-height: 440px; padding: 210px var(--margem) 28px; }
    .fundo { position: absolute; z-index: -1; inset: 0 0 auto; height: 300px; overflow: hidden; }
    .fundo { --capa-pos: 50% 0; }
    .fundo::after { content: ''; position: absolute; inset: 0; background: linear-gradient(180deg, rgba(18, 58, 104, .1), rgba(18, 58, 104, .3) 50%, var(--noite)); }
    .curta { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 4; overflow: hidden; }
    .kicker { color: var(--ambar-base); }
    .tela h1, dialog h2, dialog h3 { color: #fff; }
    .destaque h1 { max-width: 13ch; margin: 6px 0 10px; font-size: clamp(2rem, 5vw, 3.6rem); line-height: 1.05; }
    .destaque p { max-width: 46ch; margin: 0 0 18px; color: #E3E9F4; }
    .meta { display: flex; flex-wrap: wrap; gap: 4px 14px; margin-bottom: 10px; font-size: var(--t-14); font-weight: 600; color: #D5DDEC; }
    .etiqueta { padding: 0 8px; border: 1px solid rgba(255, 255, 255, .5); border-radius: 4px; }
    .claro { background: #fff; color: var(--azul-noite); padding: 12px 24px; font-weight: 700; }
    .claro:hover { background: #D5DDEC; }
    .trilhas { display: grid; gap: 10px; }
    .nada { display: grid; place-content: center; min-height: 70vh; padding: 24px; text-align: center; color: #D5DDEC; }
    .nada h1 { color: #fff; }
    .gerir { position: absolute; z-index: 4; top: 14px; right: var(--margem); background: rgba(18, 58, 104, .82); }
    .gerir:hover { background: var(--noite); }

    dialog { width: min(760px, calc(100vw - 24px)); max-width: none; max-height: calc(100dvh - 32px); padding: 0; overflow: auto; overscroll-behavior: contain; border: 0; border-radius: var(--raio-card); background: #1B4F8A; color: #fff; box-shadow: 0 24px 70px rgba(0, 0, 0, .7); }
    dialog::backdrop { background: rgba(10, 32, 58, .72); }
    .topo { position: relative; aspect-ratio: 16 / 8; overflow: hidden; }
    .topo::after { content: ''; position: absolute; inset: 0; background: linear-gradient(180deg, transparent 35%, #1B4F8A); }
    .fechar { position: absolute; z-index: 2; top: 12px; right: 12px; display: grid; place-items: center; width: 44px; height: 44px; padding: 0; border: 0; border-radius: 50%; background: rgba(18, 58, 104, .85); color: #fff; cursor: pointer; }
    .fechar app-ico { margin: 0; }
    .fechar:hover { background: var(--noite); }
    .corpo { position: relative; padding: 0 clamp(18px, 4vw, 36px) 30px; margin-top: -36px; }
    .corpo h2 { font-size: clamp(1.5rem, 4vw, 2.1rem); }
    .corpo h3 { margin: 24px 0 4px; }
    ol { margin: 0; padding: 0; list-style: none; counter-reset: aula; }
    li { display: flex; align-items: center; gap: 16px; padding: 16px 4px; border-bottom: 1px solid rgba(255, 255, 255, .14); counter-increment: aula; }
    li::before { content: counter(aula); width: 1.4em; font: 700 1.25rem/1 var(--fonte-titulo); color: #D5DDEC; text-align: center; }
    li.tem { padding: 0; } li.tem::before { margin-left: 4px; }
    li.toca { background: rgba(255, 255, 255, .1); }
    .aula { flex: 1; display: flex; align-items: center; gap: 12px; min-height: 56px; padding: 10px 4px 10px 0; border: 0; background: none; color: #fff; font: inherit; text-align: left; cursor: pointer; }
    .aula:hover b { text-decoration: underline; }
    .aula svg { flex: none; width: 22px; height: 22px; fill: currentColor; }
    .video { display: block; width: 100%; aspect-ratio: 16 / 9; border: 0; background: #000; }
    .corpo.com-video { margin-top: 0; padding-top: 20px; }
    li b { flex: 1; font-weight: 600; } li span { font-size: var(--t-14); color: #DCE6F4; }

    @media (min-width: 900px) {
      :host { --margem: 48px; }
      .tela { min-height: 100dvh; padding-bottom: 40px; }
      .destaque { justify-content: center; min-height: min(66vh, 620px); padding: 56px var(--margem) 64px; }
      .fundo { left: 34%; height: 100%; }
      .fundo::after { background: linear-gradient(90deg, var(--noite), rgba(18, 58, 104, .55) 32%, transparent 62%), linear-gradient(180deg, transparent 62%, var(--noite)); }
      .destaque p { font-size: 1.1rem; }
    }`],
  template: `
  <div class="tela">
    @if (gerencia) { <a class="btn peq gerir" routerLink="/estudos/cursos"><app-ico nome="pencil" />Gerenciar cursos</a> }
    @if (destaque(); as d) {
      <section class="destaque" aria-label="Curso em destaque">
        <div class="fundo"><app-capa [curso]="d" /></div>
        <span class="kicker">Estudos</span>
        <h1>{{ d.titulo }}</h1>
        <div class="meta">@if (d.exemplo) { <span class="etiqueta">Exemplo</span> }<span>{{ resumo(d) }}</span>@if (d.publico) { <span>{{ d.publico }}</span> }</div>
        <p class="curta">{{ d.descricao }}</p>
        <div><button type="button" class="btn claro" aria-haspopup="dialog" (click)="abrir(d)"><app-ico nome="info" />Ver curso</button></div>
      </section>
      <div class="trilhas">@for (t of trilhas(); track t.nome) { <app-fileira [trilha]="t" (abrir)="abrir($event)" /> }</div>
    } @else {
      <div class="nada"><h1>Estudos</h1>
        @if (erro()) { <div class="erro" role="alert">{{ erro() }}</div><button type="button" class="btn sec" (click)="carregar()">Tentar de novo</button> } @else { <p role="status">Carregando…</p> }</div>
    }
  </div>

  <dialog #janela aria-labelledby="titulo-curso" (click)="aoTocar($event)" (close)="curso.set(null); tocando.set(null)">
    @if (curso(); as c) {
      <button type="button" class="fechar" autofocus aria-label="Fechar" (click)="janela.close()"><app-ico nome="x" /></button>
      @if (video(); as v) { <iframe class="video" [src]="v" [title]="'Vídeo: ' + c.aulas[tocando()!].titulo" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe> }
      @else { <div class="topo"><app-capa [curso]="c" /></div> }
      <div class="corpo" [class.com-video]="video()">
        <h2 id="titulo-curso">{{ c.titulo }}</h2>
        <div class="meta">@if (c.exemplo) { <span class="etiqueta">Exemplo</span> }<span>{{ resumo(c) }}</span>@if (c.publico) { <span>{{ c.publico }}</span> }</div>
        <p class="quebra">{{ c.descricao }}</p>
        <h3>Aulas</h3>
        <ol>@for (a of c.aulas; track $index) {
          @if (a.video) { <li class="tem" [class.toca]="tocando() === $index"><button type="button" class="aula" [attr.aria-current]="tocando() === $index" (click)="tocar($index)"><b>{{ a.titulo }}</b>@if (a.minutos) { <span>{{ a.minutos }} min</span> }<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4v16l13-8z" /></svg></button></li> }
          @else { <li><b>{{ a.titulo }}</b><span>{{ c.exemplo ? '' : 'Em breve' }}</span></li> }
        } @empty { <p>As aulas ainda não foram publicadas.</p> }</ol>
      </div>
    }
  </dialog>`,
})
export class EstudosComponent implements OnInit {
  private servico = inject(CursosService);
  curso = signal<Curso | null>(null);
  private seguro = inject(DomSanitizer);
  readonly gerencia = inject(AuthService).pode('cursos');
  private cursos = signal<Curso[]>([]);
  readonly trilhas = computed(() => porTrilha(this.cursos()));
  readonly destaque = computed<Curso | undefined>(() => this.cursos().find((c) => c.destaque) ?? this.cursos()[0]);
  erro = signal('');
  /** Posição da aula que está tocando */
  tocando = signal<number | null>(null);
  readonly video = computed<SafeResourceUrl | null>(() => {
    const v = this.curso()?.aulas[this.tocando() ?? -1]?.video;
    // O código é conferido aqui de novo: só um vídeo do YouTube pode entrar na página.
    return v && CODIGO_VIDEO.test(v) ? this.seguro.bypassSecurityTrustResourceUrl(`https://www.youtube-nocookie.com/embed/${v}?autoplay=1&rel=0`) : null;
  });
  private tela = inject(ChangeDetectorRef);
  private janela = viewChild.required<ElementRef<HTMLDialogElement>>('janela');

  ngOnInit() { return this.carregar(); }
  async carregar() {
    this.erro.set('');
    try {
      const l = await this.servico.listar();
      this.cursos.set(l.length ? l : EXEMPLOS);
    } catch (e) { this.erro.set(textoErro(e)); }
  }
  tocar(i: number) { this.tocando.set(i); this.janela().nativeElement.scrollTo({ top: 0 }); }

  resumo(c: Curso) {
    const min = c.aulas.reduce((s, a) => s + (a.minutos ?? 0), 0);
    return `${c.aulas.length} ${c.aulas.length === 1 ? 'aula' : 'aulas'}${min ? ` · ${min} min` : ''}`;
  }
  abrir(c: Curso) {
    this.curso.set(c);
    // Desenha antes de abrir, para o foco ir ao botão Fechar.
    this.tela.detectChanges();
    this.janela().nativeElement.showModal();
  }
  /** Toque fora da janela: o alvo é o próprio dialog, não o conteúdo. */
  aoTocar(e: MouseEvent) { if (e.target === this.janela().nativeElement) this.janela().nativeElement.close(); }
}
