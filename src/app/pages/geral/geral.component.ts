import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { PlanoService } from '../../core/plano.service';
import { Evento, Perfil, Plano } from '../../core/models';
import { descreverCargo } from '../../data/regioes';
import { ETAPAS } from '../planejamento/etapas';
import { VazioComponent } from '../../ui/vazio.component';
import { IcoComponent } from '../../ui/ico.component';

interface Linha {
  perfil: Perfil;
  plano?: Plano;
  eventos: number;
  progresso: number;
}

/** Página do administrador (papel 'geral'): lista todos os distritos/regiões. */
@Component({
  selector: 'app-geral',
  standalone: true,
  imports: [RouterLink, FormsModule, VazioComponent, IcoComponent],
  template: `
  <div class="container pagina">
    <div class="cab-pg"><img src="ilustra/ponte.svg" alt="" width="200" height="160"><div>
      <div class="kicker" style="--c:var(--roxo)">Administrador · Coordenação geral</div>
      <h1>Distritos e regiões</h1>
      <p class="suave" style="margin:4px 0 0">Toque em um distrito/região para ver o perfil, o planejamento e a agenda do coordenador.</p>
    </div></div>

    <div class="grid g3" style="margin-bottom:18px">
      <div class="numero" style="--c:#142652"><b>{{ linhas().length }}</b><span>coordenadores cadastrados</span></div>
      <div class="numero" style="--c:#2E7D4B"><b>{{ concluidos() }}</b><span>planejamentos concluídos</span></div>
      <div class="numero" style="--c:#1F7A93"><b>{{ totalEventos() }}</b><span>datas no calendário</span></div>
    </div>

    <label class="campo" style="max-width:420px"><span>Buscar</span>
      <input [ngModel]="busca()" (ngModelChange)="busca.set($event)" placeholder="Nome, usuário ou distrito/região"></label>

    @if (carregando()) { <p class="suave">Carregando…</p> }
    <div class="grid g3">
      @for (l of filtradas(); track l.perfil.uid) {
        <a class="card topo" [routerLink]="['/administrador', l.perfil.uid]" style="--c:var(--azul);text-decoration:none;color:inherit">
          <div class="kicker">{{ cargo(l.perfil) }}</div>
          <h3 style="margin:2px 0 4px">{{ l.plano?.distrito || l.perfil.distrito }}</h3>
          <p class="pequeno" style="margin:0 0 10px"><app-ico nome="user" />{{ l.perfil.nome }} · <span class="suave">&#64;{{ l.perfil.username }}</span></p>
          <div class="barra" style="--c:var(--verde)"><i [style.width.%]="l.progresso"></i></div>
          <p class="pequeno suave" style="margin:6px 0 0">{{ l.progresso }}% do planejamento · <app-ico nome="calendar-days" />{{ l.eventos }} datas</p>
        </a>
      } @empty {
        @if (!carregando()) { <app-vazio arte="ponte">Nenhum coordenador encontrado.</app-vazio> }
      }
    </div>
  </div>`,
})
export class GeralComponent implements OnInit {
  private planos = inject(PlanoService);

  readonly cargo = descreverCargo;
  linhas = signal<Linha[]>([]);
  carregando = signal(true);
  busca = signal('');

  filtradas = computed(() => {
    const q = this.busca().trim().toLowerCase();
    if (!q) return this.linhas();
    return this.linhas().filter((l) =>
      [l.perfil.nome, l.perfil.username, l.perfil.distrito, l.plano?.distrito ?? ''].some((x) => x.toLowerCase().includes(q)),
    );
  });
  concluidos = computed(() => this.linhas().filter((l) => l.progresso === 100).length);
  totalEventos = computed(() => this.linhas().reduce((s, l) => s + l.eventos, 0));

  async ngOnInit() {
    const [perfis, planos, eventos] = await Promise.all([
      this.planos.listarPerfis(),
      this.planos.listarPlanos(),
      this.planos.listarTodosEventos(),
    ]);
    const cont: Record<string, number> = {};
    eventos.forEach((e: Evento) => (cont[e.uid] = (cont[e.uid] ?? 0) + 1));
    this.linhas.set(
      perfis
        .filter((p) => p.status !== 'pendente')
        .map((perfil) => {
          const plano = planos[perfil.uid];
          const feitas = plano?.etapasConcluidas.length ?? 0;
          return { perfil, plano, eventos: cont[perfil.uid] ?? 0, progresso: Math.round((feitas / ETAPAS.length) * 100) };
        })
        .sort((a, b) => (a.plano?.distrito || a.perfil.distrito).localeCompare(b.plano?.distrito || b.perfil.distrito)),
    );
    this.carregando.set(false);
  }
}
