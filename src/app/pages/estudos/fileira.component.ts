import { AfterViewInit, Component, ElementRef, HostListener, input, output, signal, viewChild } from '@angular/core';
import { Curso, Trilha } from '../../core/cursos.service';
import { CapaComponent } from './capa.component';

/** Uma trilha: título e capas que correm de lado. */
@Component({
  selector: 'app-fileira',
  standalone: true,
  imports: [CapaComponent],
  styles: [`
    :host { display: block; position: relative; }
    h2 { margin: 0; padding: 0 var(--margem); font-size: clamp(1.05rem, 1.6vw, 1.35rem); font-weight: 700; color: #fff; }
    .janela { position: relative; }
    /* A folga em cima e embaixo dá lugar à capa que cresce. */
    .rolo { display: flex; gap: 8px; margin: 0; padding: 14px var(--margem) 26px; list-style: none; overflow-x: auto; scroll-snap-type: x proximity; scroll-padding: 0 var(--margem); scrollbar-width: none; }
    .rolo::-webkit-scrollbar { display: none; }
    li { flex: none; width: clamp(210px, 23.5%, 330px); scroll-snap-align: start; }
    .capa { position: relative; display: block; width: 100%; aspect-ratio: 16 / 9; padding: 0; overflow: hidden; border: 0; border-radius: 6px; background: var(--azul-escuro); color: #fff; font: inherit; text-align: left; cursor: pointer; transition: transform .25s ease, box-shadow .25s ease; }
    .capa::after { content: ''; position: absolute; inset: -1px; background: linear-gradient(180deg, rgba(12, 40, 73, 0) 28%, rgba(12, 40, 73, .72) 66%, rgba(12, 40, 73, .95)); }
    .espera { position: absolute; inset: 0; }
    .texto { position: absolute; z-index: 1; left: 12px; right: 12px; bottom: 10px; }
    .texto b { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; font: 800 1rem/1.2 var(--fonte-titulo); }
    .texto span { display: block; margin-top: 3px; font-size: var(--t-12); color: #D5DDEC; }
    .etiqueta { position: absolute; z-index: 1; top: 8px; left: 8px; padding: 2px 8px; border-radius: 4px; background: rgba(12, 40, 73, .82); font-size: var(--t-12); font-weight: 600; }
    .capa:focus-visible { outline-color: #fff; }
    .seta { position: absolute; z-index: 3; top: 14px; bottom: 26px; display: none; place-items: center; width: var(--margem); padding: 0; border: 0; background: rgba(18, 58, 104, .72); color: #fff; cursor: pointer; opacity: 0; transition: opacity .2s; }
    .seta svg { width: 30px; height: 30px; fill: none; stroke: currentColor; stroke-width: 2.4; stroke-linecap: round; stroke-linejoin: round; }
    .volta { left: 0; } .vai { right: 0; }
    @media (hover: hover) {
      .capa:hover { z-index: 2; transform: scale(1.07); box-shadow: 0 10px 28px rgba(0, 0, 0, .6); }
      .seta { display: grid; } .janela:hover .seta { opacity: 1; } .seta:hover { background: rgba(18, 58, 104, .92); }
    }`],
  template: `
  <section [attr.aria-label]="trilha().nome">
    <h2>{{ trilha().nome }}</h2>
    <div class="janela">
      <ul class="rolo" #rolo (scroll)="medir()">
        @for (c of trilha().cursos; track c.id) {
          <li><button type="button" class="capa" aria-haspopup="dialog" (click)="abrir.emit(c)">
            <!-- A foto só é baixada quando a capa chega à tela. -->
            @defer (on viewport) { <app-capa [curso]="c" /> } @placeholder { <span class="espera"></span> }
            @if (c.exemplo) { <span class="etiqueta">Exemplo</span> }
            <span class="texto"><b>{{ c.titulo }}</b><span>{{ c.aulas.length }} {{ c.aulas.length === 1 ? 'aula' : 'aulas' }}</span></span>
          </button></li>
        }
      </ul>
      <!-- Só para o mouse: no toque se desliza e, no teclado, o Tab já traz cada capa. -->
      @if (temAntes()) { <button type="button" class="seta volta" tabindex="-1" aria-hidden="true" (click)="passar(-1)"><svg viewBox="0 0 24 24"><path d="m15 6-6 6 6 6" /></svg></button> }
      @if (temDepois()) { <button type="button" class="seta vai" tabindex="-1" aria-hidden="true" (click)="passar(1)"><svg viewBox="0 0 24 24"><path d="m9 6 6 6-6 6" /></svg></button> }
    </div>
  </section>`,
})
export class FileiraComponent implements AfterViewInit {
  readonly trilha = input.required<Trilha>();
  readonly abrir = output<Curso>();
  private rolo = viewChild.required<ElementRef<HTMLElement>>('rolo');
  temAntes = signal(false);
  temDepois = signal(false);

  ngAfterViewInit() { setTimeout(() => this.medir()); }
  @HostListener('window:resize') medir() {
    const el = this.rolo().nativeElement;
    this.temAntes.set(el.scrollLeft > 4);
    this.temDepois.set(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  }
  passar(lado: 1 | -1) {
    const el = this.rolo().nativeElement;
    el.scrollBy({ left: lado * el.clientWidth * 0.8, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }
}
