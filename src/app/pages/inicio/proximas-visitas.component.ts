import { Component, HostListener, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MESES } from '../../core/calendario.util';
import { ComunidadeService } from '../../core/comunidade.service';
import { textoErro } from '../../core/erros';
import { Postagem } from '../../core/excelente.service';
import { PostagemComponent } from '../excelente/postagem.component';

/** Visitas a clubes já marcadas na Comunidade, da mais próxima para a mais distante. */
@Component({
  selector: 'app-proximas-visitas',
  standalone: true,
  imports: [RouterLink, PostagemComponent],
  styles: [`
    :host { display: block; min-width: 0; }
    ul { display: grid; gap: 2px; list-style: none; margin: 0; padding: 0; }
    .proxima { display: flex; align-items: center; gap: 12px; width: 100%; min-height: 54px; padding: 6px; border: 0; border-radius: 8px; background: none; font: 500 var(--t-14)/1.3 var(--fonte-corpo); color: var(--texto); text-align: left; cursor: pointer; }
    .proxima:hover { background: #fff; }
    .roda { flex: none; display: grid; place-content: center; width: 42px; height: 42px; border-radius: 50%; background: var(--azul-escuro); color: #fff; text-align: center; box-shadow: 0 0 0 2px var(--ouro-base); }
    .roda b { font: 800 1rem/1 var(--fonte-titulo); } .roda small { font-size: .62rem; line-height: 1.1; text-transform: uppercase; }
    .proxima span:last-child { min-width: 0; overflow-wrap: anywhere; }
    .modal { padding: 12px; }`],
  template: `
  <h2 class="kicker">Próximas visitas</h2>
  @if (lista().length) {
    <ul>@for (p of lista().slice(0, 4); track p.id) { <li><button type="button" class="proxima" (click)="aberta.set(p)"><span class="roda"><b>{{ +p.visita!.data.slice(8) }}</b><small>{{ mes(p) }}</small></span><span><b>{{ p.visita!.clube }}</b><br><span class="suave">{{ p.nome }}</span></span></button></li> }</ul>
  } @else { <p class="pequeno suave">{{ erro() || 'Nenhuma visita marcada.' }}</p> }
  <a class="btn peq sec" style="margin-top:8px" routerLink="/comunidade">Ver a Comunidade</a>
  @if (aberta(); as p) {
    <div class="modal-fundo" (click)="aberta.set(null)"><div class="modal" role="dialog" aria-modal="true" aria-label="Visita agendada" (click)="$event.stopPropagation()">
      <app-postagem [p]="p" (apagada)="tirar(p.id)" /><button type="button" class="btn sec bloco" (click)="aberta.set(null)">Fechar</button>
    </div></div>
  }`,
})
export class ProximasVisitasComponent implements OnInit {
  private servico = inject(ComunidadeService);
  lista = signal<Postagem[]>([]);
  aberta = signal<Postagem | null>(null);
  erro = signal('');
  ngOnInit() { this.servico.proximas().then((l) => this.lista.set(l)).catch((e) => this.erro.set(textoErro(e))); }
  @HostListener('document:keydown.escape') aoEsc() { this.aberta.set(null); }
  tirar(id: string) { this.aberta.set(null); this.lista.update((l) => l.filter((p) => p.id !== id)); }
  mes(p: Postagem) { return MESES[Number(p.visita!.data.slice(5, 7)) - 1].slice(0, 3); }
}
