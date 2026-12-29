import { Component, OnInit, inject, signal } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { textoErro } from '../../core/erros';
import { Cartao, ExcelenteService } from '../../core/excelente.service';
import { BONUS_CAP, LEVELS, MAIN_COUNT, MAIN_TOTAL, REQUIREMENTS } from '../../regras/excelente';
import { IcoComponent } from '../../ui/ico.component';

/** Cartão Regional Excelente: placar, nível, requisitos, bônus e placar das regiões. */
@Component({
  selector: 'app-excelente',
  standalone: true,
  imports: [RouterLink, DecimalPipe, IcoComponent],
  styles: [`.reqs { display: grid; gap: 12px; grid-template-columns: repeat(auto-fill, minmax(230px, 1fr)); margin-bottom: 24px; } .req { text-decoration: none; color: inherit; display: flex; flex-direction: column; gap: 8px; padding: 14px; } .cod { width: 38px; height: 38px; font-size: .95rem; }`],
  template: `
  <section class="hero"><div class="container">
    <h1>Coordenador Excelente</h1>
    <p>Expedição 2027</p>
  </div></section>
  <div class="container pagina">
    <div class="acoes-linha" style="justify-content:space-between;margin-bottom:16px"><p style="margin:0;flex:1 1 300px">Cada requisito é cumprido com postagens. Os pontos entram quando a coordenação geral dá o visto.</p><a class="btn" routerLink="/excelente/postagens"><app-ico nome="camera" />Ver postagens</a></div>
    @if (erro()) { <div class="erro" role="alert">{{ erro() }}</div> }
    @if (cargo === 'distrital') { <div class="faixa" style="--c:#1F5FA6"><span class="ico"><app-ico nome="compass" /></span><span>O Cartão Distrital Excelente chega em breve. Enquanto isso, acompanhe, curta e comente as postagens dos regionais.</span></div> }
    @if (cartao(); as c) {
      <div class="grid g4" style="margin-bottom:24px">
        <div class="card topo" style="--c:var(--azul)"><span class="kicker">Requisitos</span><h2 style="margin:4px 0">{{ c.main | number }} <small class="pequeno suave">/ {{ total | number }} pts</small></h2><span class="pequeno suave">{{ c.done }} de {{ qtd }} cumpridos</span></div>
        <div class="card topo" style="--c:#8A6510"><span class="kicker">Bônus</span><h2 style="margin:4px 0">{{ c.bonus }} <small class="pequeno suave">/ {{ teto }} pts</small></h2><span class="pequeno suave">Total: {{ c.total | number }} pts</span></div>
        <div class="card patch"><span class="kicker">Nível</span><h3 style="margin:6px 0">{{ c.levelName }}</h3><span class="pequeno suave">{{ c.nextLevel ? 'Faltam ' + c.toNext + ' pts para ' + c.nextLevel : 'Nível máximo!' }}</span></div>
        <div class="card topo" style="--c:var(--laranja)"><span class="kicker">Aguardando visto</span><h2 style="margin:4px 0">{{ c.aguardando }}</h2><span class="pequeno suave">postagens</span></div>
      </div>
    }
    <div class="duas">
      <div>
        @for (g of grupos; track g.titulo) {
          <h3>{{ g.titulo }}</h3>
          <div class="reqs">
            @for (r of g.lista; track r.id) {
              <a class="card req" [routerLink]="['/excelente/requisito', r.id]">
                <span class="acoes-linha" style="gap:10px;flex-wrap:nowrap"><span class="prio-num cod selo" [style.--c]="g.cor">{{ r.code }}</span><b>{{ r.name }}</b></span>
                @if (feito(r.id); as x) {
                  <span class="barra" [style.--c]="x.done ? '#2E7D4B' : g.cor"><i [style.width.%]="(x.earned / r.points) * 100"></i></span>
                  <span class="pequeno suave">@if (x.done) { <app-ico nome="circle-check" /> }{{ x.earned }}/{{ r.points }} pts</span>
                } @else { <span class="pequeno suave">{{ r.points }} pts</span> }
              </a>
            }
          </div>
        }
      </div>
      <div>
        <div class="card" style="margin-bottom:16px"><h3><app-ico nome="trophy" />Placar das regiões</h3>
          @for (r of placar(); track r.regiao; let i = $index) { <div class="linha-item acoes-linha"><b>{{ i + 1 }}º</b><span style="flex:1">{{ r.nome }}</span><b>{{ r.pontos | number }}</b></div> }
        </div>
        <div class="card"><h3><app-ico nome="footprints" />Jornada</h3><p class="pequeno suave">O nível conta só os requisitos. O bônus vale no placar e no Excelente com Honra.</p>
          @for (l of niveis; track l.id) { <div class="linha-item"><b [style.color]="cartao()?.level === l.id ? 'var(--azul)' : ''">@if (cartao()?.level === l.id) { <app-ico nome="map-pin" /> }{{ l.name }}</b><br><span class="pequeno suave">{{ l.desc }}</span></div> }
        </div>
      </div>
    </div>
  </div>`,
})
export class ExcelenteComponent implements OnInit {
  private servico = inject(ExcelenteService);
  readonly cargo = inject(AuthService).eu()!.cargo;
  readonly total = MAIN_TOTAL;
  readonly teto = BONUS_CAP;
  readonly qtd = MAIN_COUNT;
  readonly niveis = LEVELS;
  readonly grupos = [
    { titulo: 'Missões principais · 1 a 10', cor: '#1F5FA6', lista: REQUIREMENTS.filter((r) => !r.bonus) },
    { titulo: `Missões bônus · até ${BONUS_CAP} pts no placar`, cor: '#8A6510', lista: REQUIREMENTS.filter((r) => r.bonus) },
  ];
  cartao = signal<Cartao | null>(null);
  placar = signal<{ regiao: string; nome: string; pontos: number }[]>([]);
  erro = signal('');

  async ngOnInit() {
    try {
      const [c, p] = await Promise.all([this.servico.cartao(), this.servico.placar()]);
      this.cartao.set(c);
      this.placar.set(p);
    } catch (e) { this.erro.set(textoErro(e)); }
  }
  feito(id: number) { return this.cartao()?.requirements.find((r) => r.id === id); }
}
