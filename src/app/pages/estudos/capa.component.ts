import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { Curso, CursosService } from '../../core/cursos.service';

const CEU = '#E3EEFA', AREIA = '#F3E8C8';
/** Desenhos de public/ilustra e a cor que completa o fundo de cada um */
const DESENHOS: Record<string, string> = {
  farol: '#C9D7F1', 'marco-zero': CEU, ponte: CEU, cordel: AREIA, casario: CEU, arvore: CEU, capivara: CEU,
  mandacaru: AREIA, jangada: CEU, sombrinha: '#FBF1D3', moringa: AREIA,
};
const NOMES = Object.keys(DESENHOS);
/** Curso sem capa: sempre o mesmo desenho para o mesmo curso. */
const sorteio = (id: string) => NOMES[[...id].reduce((s, l) => s + l.charCodeAt(0), 0) % NOMES.length];

/** Capa do curso: a foto enviada ou um desenho do site. Ocupa todo o espaço de quem a usa. */
@Component({
  selector: 'app-capa',
  standalone: true,
  host: { '[style.background]': 'url() ? null : fundo()' },
  styles: [`
    :host { position: absolute; inset: 0; display: block; overflow: hidden; }
    img { width: 100%; height: 100%; object-fit: cover; }
    /* Os desenhos são ovais: ampliados, preenchem o quadro. */
    .desenho { object-position: var(--capa-pos, 50% 50%); transform: scale(1.22); transform-origin: var(--capa-pos, 50% 50%); }`],
  template: `
    @if (url(); as u) { <img [src]="u" alt=""> }
    @else if (!esperando()) { <img class="desenho" [src]="'ilustra/' + arte() + '.svg'" alt=""> }`,
})
export class CapaComponent {
  private servico = inject(CursosService);
  readonly curso = input.required<Pick<Curso, 'id' | 'foto' | 'arte'>>();
  readonly arte = computed(() => this.curso().arte ?? sorteio(this.curso().id));
  readonly fundo = computed(() => (this.esperando() ? 'var(--azul-escuro)' : DESENHOS[this.arte()]));
  url = signal<string | undefined>(undefined);
  esperando = signal(false);

  constructor() {
    effect((limpar) => {
      const foto = this.curso().foto;
      let vale = true;
      limpar(() => { vale = false; });
      this.url.set(undefined);
      this.esperando.set(!!foto);
      if (!foto) return;
      this.servico.capa(foto).catch((e) => { console.error('Capa não carregada.', e); return undefined; })
        .then((u) => { if (vale) { this.url.set(u); this.esperando.set(false); } });
    }, { allowSignalWrites: true });
  }
}
