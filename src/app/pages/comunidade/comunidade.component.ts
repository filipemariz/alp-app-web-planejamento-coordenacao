import { Component, ElementRef, HostListener, OnInit, inject, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { ComunidadeService, PAGINA_FEED } from '../../core/comunidade.service';
import { textoErro } from '../../core/erros';
import { Postagem } from '../../core/excelente.service';
import { IcoComponent } from '../../ui/ico.component';
import { VazioComponent } from '../../ui/vazio.component';
import { ClipeComponent } from './clipe.component';
import { NovaVisitaComponent } from './nova-visita.component';

/** Feed em tela cheia, uma postagem por vez: Coordenador Excelente e visitas a clubes. */
@Component({
  selector: 'app-comunidade',
  standalone: true,
  imports: [RouterLink, IcoComponent, VazioComponent, ClipeComponent, NovaVisitaComponent],
  styles: [`
    /* A publicação ocupa tudo: no celular, entre a barra do topo e a de baixo; no computador, ao lado do menu. */
    .palco { position: relative; height: calc(100dvh - 56px - 62px - env(safe-area-inset-bottom)); overflow: hidden; background: var(--azul-noite); }
    .rolo { height: 100%; overflow-y: auto; overscroll-behavior: contain; scroll-snap-type: y mandatory; scrollbar-width: none; outline-offset: -3px; }
    .rolo::-webkit-scrollbar { display: none; }
    .item { height: 100%; scroll-snap-align: start; scroll-snap-stop: always; }
    app-clipe { height: 100%; }
    .posta app-clipe { --pilha: 56px; }
    .sem { display: grid; place-content: center; height: 100%; padding: 24px; text-align: center; background: var(--fundo); }
    .falha { position: absolute; z-index: 6; left: 12px; right: 12px; top: 12px; }
    /* Botões da página: discretos, no canto. */
    .controles { position: absolute; z-index: 3; right: 10px; bottom: 14px; display: flex; flex-direction: column; gap: 8px; }
    .redondo { display: grid; place-items: center; width: 44px; height: 44px; padding: 0; border: 0; border-radius: 50%; background: rgba(18, 58, 104, .6); color: #fff; cursor: pointer; }
    .redondo:hover { background: rgba(18, 58, 104, .9); } .redondo:disabled { opacity: .4; }
    .redondo app-ico { margin: 0; width: 22px; height: 22px; }
    .redondo svg { width: 22px; height: 22px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
    .sobe, .desce { display: none; } .sobe { transform: scaleY(-1); }
    @media (min-width: 900px) {
      .palco { height: 100dvh; }
      .controles { right: 22px; bottom: 20px; }
    }
    @media (min-width: 900px) and (min-height: 600px) { .sobe, .desce { display: grid; } .posta app-clipe { --pilha: 160px; } app-clipe { --pilha: 108px; } }`],
  template: `
  <div class="palco" [class.posta]="cargo !== 'diretor'">
    <h1 class="so-leitor">Comunidade</h1>
    <div class="rolo" #rolo tabindex="0" role="feed" aria-label="Publicações" [attr.aria-busy]="carregando()" (scroll)="aoRolar()" (wheel)="roda($event)">
      @for (p of posts(); track p.id) { <div class="item"><app-clipe [p]="p" (mudou)="atualizar(p.id)" (apagada)="retirar(p.id)" /></div> }
      @if (!posts().length) {
        <div class="sem">@if (carregando()) { <p class="suave" role="status">Carregando…</p> } @else if (!erro()) { <app-vazio arte="sombrinha">Nenhuma publicação ainda.</app-vazio> }</div>
      }
    </div>
    @if (erro()) { <div class="erro falha" role="alert">{{ erro() }} <button type="button" class="btn peq sec" (click)="carregar(posts().length > 0)">Tentar de novo</button></div> }
    <div class="controles">
      <button type="button" class="redondo sobe" aria-label="Publicação anterior" [disabled]="atual() === 0" (click)="ir(-1)"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg></button>
      <button type="button" class="redondo desce" aria-label="Próxima publicação" [disabled]="atual() >= posts().length - 1" (click)="ir(1)"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg></button>
      @if (cargo !== 'diretor') { <button type="button" class="redondo" aria-label="Postar" title="Postar" (click)="postando.set(true)"><app-ico nome="plus" folha="icones-comunidade" /></button> }
    </div>
  </div>

  @if (postando()) {
    <!-- Só fecha em Cancelar, para um toque fora não apagar o que foi escrito. -->
    <div class="modal-fundo"><div class="modal" role="dialog" aria-modal="true" aria-label="Postar visita">
      <h2>Postar visita</h2>
      @if (cargo === 'regional') { <p class="pequeno">Quer registrar um requisito? <a routerLink="/excelente">Postar no Excelente</a></p> }
      <app-nova-visita (publicada)="aoPublicar()" (cancelar)="postando.set(false)" />
    </div></div>
  }`,
})
export class ComunidadeComponent implements OnInit {
  private servico = inject(ComunidadeService);
  readonly cargo = inject(AuthService).eu()!.cargo;
  private rolo = viewChild.required<ElementRef<HTMLElement>>('rolo');
  /** Posição da publicação à mostra */
  atual = signal(0);
  posts = signal<Postagem[]>([]);
  postando = signal(false);
  carregando = signal(true);
  temMais = signal(false);
  erro = signal('');
  private pedido = 0;

  ngOnInit() { return this.carregar(); }

  /** As publicações seguintes chegam antes de a pessoa alcançar o fim. */
  aoRolar() {
    const el = this.rolo().nativeElement;
    this.atual.set(Math.round(el.scrollTop / (el.clientHeight || 1)));
    if (this.temMais() && !this.carregando() && !this.erro() && this.atual() >= this.posts().length - 3) this.carregar(true);
  }
  private ultimaRoda = 0;
  private ultimoPasso = 0;
  /** Um giro da roda (ou um gesto no touchpad) passa uma publicação. O resto do mesmo gesto é ignorado. */
  roda(e: WheelEvent) {
    if (e.ctrlKey || Math.abs(e.deltaX) > Math.abs(e.deltaY) || (e.target as HTMLElement).closest('.folha')) return;
    e.preventDefault();
    const agora = performance.now(), mesmoGesto = agora - this.ultimaRoda < 120;
    this.ultimaRoda = agora;
    if (Math.abs(e.deltaY) < 4 || agora - this.ultimoPasso < (mesmoGesto ? 900 : 350)) return;
    this.ultimoPasso = agora;
    this.ir(e.deltaY > 0 ? 1 : -1);
  }
  ir(lado: 1 | -1) {
    const el = this.rolo().nativeElement;
    el.scrollTo({ top: (this.atual() + lado) * el.clientHeight, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }
  @HostListener('document:keydown', ['$event']) tecla(e: KeyboardEvent) {
    const lado = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
    if (!lado || this.postando() || (e.target !== document.body && e.target !== this.rolo().nativeElement)) return;
    e.preventDefault();
    this.ir(lado);
  }
  async carregar(mais = false) {
    const n = ++this.pedido;
    this.carregando.set(true);
    this.erro.set('');
    try {
      const l = await this.servico.feed(mais ? this.posts().at(-1)?.criadoEm : undefined);
      if (n !== this.pedido) return;
      this.posts.update((a) => (mais ? [...a, ...l] : l));
      this.temMais.set(l.length === PAGINA_FEED);
    } catch (e) { if (n === this.pedido) this.erro.set(textoErro(e)); }
    if (n === this.pedido) this.carregando.set(false);
  }
  /** Relê uma postagem só, sem perder o lugar na lista. */
  async atualizar(id: string) {
    try {
      const p = await this.servico.abrir(id);
      if (p) this.posts.update((l) => l.map((x) => (x.id === id ? p : x)));
    } catch (e) { this.erro.set(textoErro(e)); }
  }
  retirar(id: string) {
    this.posts.update((l) => l.filter((p) => p.id !== id));
  }
  async aoPublicar() {
    this.postando.set(false);
    await this.carregar();
    // Depois de desenhar: o navegador seguraria a publicação que estava à mostra.
    setTimeout(() => { this.rolo().nativeElement.scrollTop = 0; });
  }
}
