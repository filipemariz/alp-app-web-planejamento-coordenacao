import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, input, output, signal } from '@angular/core';
import { CATEGORIAS, Evento, corCategoria } from '../../core/models';
import { dayKey } from '../../regras/datas';
import { CORES_MES, FASES, MESES, SEMANA, semanasDoMes } from '../../core/calendario.util';
import { IcoComponent } from '../../ui/ico.component';

/** Calendário 2027 reutilizável: usado pelo coordenador (editável) e pelo administrador (somente leitura). */
@Component({
  selector: 'app-agenda',
  standalone: true,
  template: `
  <div class="meses-tabs nao-imprimir">
    @for (m of meses; track m; let i = $index) {
      <button [style.--c]="cores[i]" [class.atual]="mes() === i" (click)="mes.set(i)">
        {{ m.slice(0, 3) }}@if (contagem()[i]) {<sup>{{ contagem()[i] }}</sup>}
      </button>
    }
    <button style="--c:#16202A" [class.atual]="mes() === -1" (click)="mes.set(-1)">Ano todo</button>
  </div>

  <div class="legenda nao-imprimir" style="margin:6px 0 14px">
    @for (c of categorias; track c.id) { <span [style.--ec]="c.cor"><i></i>{{ c.nome }}</span> }
  </div>

  @if (mes() >= 0) {
    <div class="mes" [style.--c]="cores[mes()]">
      <div class="mes-cab">
        <div><b>{{ meses[mes()] }}</b>&ngsp;<span style="opacity:.85">2027</span></div>
        <span class="pequeno" style="background:rgba(255,255,255,.2);border-radius:999px;padding:2px 10px"><app-ico nome="flag" />{{ fase(mes()) }}</span>
      </div>
      <!-- Grade mensal (tablet e computador) -->
      <div class="so-desk">
        <div class="grade">
          @for (s of semana; track s) { <div class="sem">{{ s }}</div> }
          @for (sem of semanas(); track $index) {
            @for (d of sem; track $index) {
              <div class="dia" [class.vazio]="!d.dia" [class.hoje]="d.iso === hoje" (click)="d.dia && editavel() && novo.emit(d.iso)">
                @if (d.dia) {
                  <span class="n">{{ d.dia }}</span>
                  @for (e of porData()[d.iso] ?? []; track e.id) {
                    <button class="ev" [style.--ec]="cor(e)" [title]="e.titulo" (click)="$event.stopPropagation(); abrir.emit(e)">{{ e.titulo }}</button>
                  }
                }
              </div>
            }
          }
        </div>
      </div>
      <!-- Lista (celular) -->
      <div class="so-mob" style="padding:12px">
        <ng-container *ngTemplateOutlet="lista; context: { $implicit: doMes() }" />
      </div>
    </div>
    <div class="so-desk" style="margin-top:16px">
      <h3>Datas de {{ meses[mes()] }}</h3>
      <ng-container *ngTemplateOutlet="lista; context: { $implicit: doMes() }" />
    </div>
  } @else {
    @for (m of meses; track m; let i = $index) {
      @if (contagem()[i]) {
        <h3 [style.color]="cores[i]" style="margin-top:18px">{{ m }}</h3>
        <ng-container *ngTemplateOutlet="lista; context: { $implicit: porMes()[i] }" />
      }
    }
    @if (!eventos().length) { <p class="suave">Nenhuma data cadastrada ainda.</p> }
  }

  <ng-template #lista let-evs>
    <div class="agenda">
      @for (e of evs; track e.id) {
        <div class="agenda-item" [style.--ec]="cor(e)">
          <div class="data"><b>{{ dia(e.data) }}</b><small>{{ diaSemana(e.data) }}</small></div>
          <div><h4>{{ e.titulo }}</h4>
            <p>{{ nomeCat(e) }}@if (e.dataFim && e.dataFim !== e.data) { · até {{ diaSemana(e.dataFim) }} {{ dia(e.dataFim) }} }@if (e.diaInteiro === false) { · {{ e.horaInicio }}–{{ e.horaFim }} }@if (e.status === 'pendente') { · <app-ico nome="hourglass" />aguardando aprovação }@if (e.status === 'ajustes') { · <app-ico nome="pencil" />ajustes pedidos }@if (e.local) { · <app-ico nome="map-pin" />{{ e.local }} }@if (e.responsavel) { · <app-ico nome="user" />{{ e.responsavel }} }</p></div>
          @if (editavel()) { <button class="btn peq sec nao-imprimir" (click)="abrir.emit(e)">Editar</button> }
          @else { <span></span> }
        </div>
      } @empty {
        <p class="suave pequeno">Nenhuma data neste mês.@if (editavel()) { Toque em <b>+ Nova data</b> para adicionar. }</p>
      }
    </div>
  </ng-template>
  `,
  imports: [NgTemplateOutlet, IcoComponent],
})
export class AgendaComponent {
  readonly eventos = input.required<Evento[]>();
  readonly editavel = input(true);
  readonly novo = output<string>();
  readonly abrir = output<Evento>();

  readonly meses = MESES;
  readonly cores = CORES_MES;
  readonly semana = SEMANA;
  readonly categorias = CATEGORIAS;
  readonly hoje = dayKey(new Date());

  mes = signal(Math.max(0, new Date().getFullYear() === 2027 ? new Date().getMonth() : 0));

  semanas = computed(() => semanasDoMes(2027, Math.max(0, this.mes())));
  porData = computed(() => {
    const m: Partial<Record<string, Evento[]>> = {};
    for (const e of this.eventos()) for (const d of e.dias ?? [e.data]) (m[d] ??= []).push(e);
    return m;
  });
  porMes = computed(() => {
    const out: Evento[][] = MESES.map(() => []);
    for (const e of this.eventos()) {
      const [a, mm] = e.data.split('-').map(Number);
      if (a === 2027) out[mm - 1].push(e);
    }
    return out;
  });
  contagem = computed(() => this.porMes().map((l) => l.length));
  doMes = computed(() => (this.mes() >= 0 ? this.porMes()[this.mes()] : []));

  fase(m: number) { return FASES[Math.floor(m / 3)]; }
  cor(e: Evento) { return corCategoria(e.categoria); }
  nomeCat(e: Evento) { return CATEGORIAS.find((c) => c.id === e.categoria)?.nome ?? ''; }
  dia(d: string) { return Number(d.slice(8, 10)); }
  diaSemana(d: string) {
    const [a, m, dd] = d.split('-').map(Number);
    return SEMANA[new Date(a, m - 1, dd).getDay()] + ' · ' + MESES[m - 1].slice(0, 3);
  }
}
