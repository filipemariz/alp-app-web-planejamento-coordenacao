import { Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { textoErro } from '../../core/erros';
import { FotoPerfilService } from '../../core/foto-perfil.service';
import { PlanoService } from '../../core/plano.service';
import { Evento, MetaDistrito, Perfil, Plano } from '../../core/models';
import { INDICADORES, W2H } from '../../data/cartilha';
import { descreverCargo } from '../../data/regioes';
import { ETAPAS } from '../planejamento/etapas';
import { AgendaComponent } from '../calendario/agenda.component';
import { AnexosComponent } from '../anexos/anexos.component';
import { baixarArquivo, gerarIcs } from '../../core/calendario.util';
import { VazioComponent } from '../../ui/vazio.component';
import { FotoComponent } from '../../ui/foto.component';
import { IcoComponent } from '../../ui/ico.component';

/** Perfil de um coordenador visto pelo administrador (somente leitura). */
@Component({
  selector: 'app-geral-perfil',
  standalone: true,
  imports: [RouterLink, AgendaComponent, AnexosComponent, VazioComponent, FotoComponent, IcoComponent],
  styles: [`.cab-pg > .avatar { flex: none; min-width: 0; display: grid; place-items: center; width: 72px; height: 72px; border: 3px solid #fff; border-radius: 50%; background: var(--azul-escuro); color: #fff; font: 800 1.8rem/1 var(--fonte-titulo); }`],
  template: `
  <div class="container pagina">

    @if (perfil(); as pf) {
      <div class="cab-pg">
        <div class="avatar" aria-hidden="true"><app-foto [uid]="pf.uid" [nome]="pf.nome" /></div>
        <div><div class="kicker">{{ cargo(pf) }}</div>
        <h1 style="margin:2px 0">{{ plano()?.distrito || pf.distrito }}</h1>
        <p style="margin:0"><app-ico nome="user" />{{ pf.nome }} · &#64;{{ pf.username }}</p></div>
      </div>
    <a routerLink="/administrador" class="btn peq sec nao-imprimir" style="margin-bottom:16px">← Todos os distritos/regiões</a>

      <div class="acoes-linha nao-imprimir" style="margin-bottom:12px">
        <button class="btn" [class.sec]="aba() !== 'agenda'" (click)="aba.set('agenda')"><app-ico nome="calendar-days" />Agenda ({{ eventos().length }})</button>
        <button class="btn" [class.sec]="aba() !== 'plano'" (click)="aba.set('plano')"><app-ico nome="target" />Planejamento</button>
        <button class="btn" [class.sec]="aba() !== 'arquivos'" (click)="aba.set('arquivos')"><app-ico nome="paperclip" />Arquivos</button>
        <button class="btn sec" (click)="exportar(pf)" [disabled]="!eventos().length"><app-ico nome="download" />.ics</button>
        <button class="btn sec" (click)="imprimir()"><app-ico nome="printer" />Imprimir</button>
        @if (fotos.url(pf.uid)) {
          @if (confirmando()) { <button class="btn perigo" (click)="removerFoto(pf.uid)">Sim, remover a foto</button><button class="btn sec" (click)="confirmando.set(false)">Não</button> }
          @else { <button class="btn perigo" (click)="confirmando.set(true)">Remover foto</button> }
        }
      </div>
      @if (erroFoto()) { <div class="erro" role="alert">{{ erroFoto() }}</div> }

      @if (aba() === 'agenda') {
        <app-agenda [eventos]="eventos()" [editavel]="false" />
      } @else if (aba() === 'arquivos') {
        <div class="card"><app-anexos [uid]="pf.uid" [editavel]="false" /></div>
      } @else {
        @if (plano(); as p) {
          <div class="card topo" style="--c:var(--verde);margin-bottom:14px">
            <div class="kicker">Etapas concluídas</div>
            @for (e of etapas; track e.id) {
              <span class="chip" [style.--c]="p.etapasConcluidas.includes(e.id) ? '#2E7D4B' : '#62717D'">{{ e.nome }}</span>
            }
          </div>
          @if (p.missaoAjustes) { <div class="card" style="margin-bottom:14px"><h3><app-ico nome="compass" />Ajustes à missão e visão</h3><p style="white-space:pre-line;margin:0">{{ p.missaoAjustes }}</p></div> }

          <h3><app-ico nome="search" />Matriz SWOT</h3>
          <div class="grid g2" style="margin-bottom:14px">
            @for (q of quadros; track q.k) {
              <div class="card tinta" [style.--c]="q.cor"><h3 style="margin:0 0 6px">{{ q.t }}</h3>
                <ul style="margin:0">@for (x of limpar(p.swot[q.k]); track $index) { <li>{{ x }}</li> } @empty { <li class="suave">—</li> }</ul></div>
            }
          </div>

          <h3><app-ico nome="target" />Prioridades</h3>
          <ol>@for (x of limpar(p.prioridades); track $index) { <li><b>{{ x }}</b></li> }</ol>

          <h3><app-ico nome="chart-column" />Metas</h3>
          <div class="tabela-wrap" style="margin-bottom:14px"><table class="tab">
            <tr><th>Indicador</th><th>Meta do campo</th><th>Meta do distrito/região</th><th>Junho</th><th>Dezembro</th></tr>
            @for (i of indicadores; track i.id) {
              <tr><td>{{ i.nome }}</td><td>{{ i.meta }}</td><td><b>{{ metaDe(p, i.id)?.meta || '—' }}</b></td><td>{{ metaDe(p, i.id)?.junho || '—' }}</td><td>{{ metaDe(p, i.id)?.dezembro || '—' }}</td></tr>
            }
          </table></div>

          <h3><app-ico nome="circle-check" />Plano de ação 5W2H</h3>
          @for (a of p.acoes; track $index; let n = $index) {
            @if (a.oque) {
              <div class="card topo" style="--c:#8A6510;margin-bottom:12px"><h3 style="margin:0 0 8px">Ação {{ n + 1 }}</h3>
                @for (w of w2h; track w.campo) {
                  <p style="margin:2px 0" class="pequeno"><b [style.color]="w.cor">{{ w.pt }}</b> {{ valor(a, w.campo) || '—' }}</p>
                }
              </div>
            }
          }

          <div class="card topo" style="--c:#9A4F2C">
            <h3><app-ico nome="handshake" />Pacto de compromisso</h3>
            @if (p.compromisso.aceito) { <p style="margin:0"><app-ico nome="circle-check" />Assinado por <b>{{ p.compromisso.nome }}</b> em {{ p.compromisso.data }}</p> }
            @else { <p class="suave" style="margin:0">Ainda não assinado.</p> }
          </div>
        } @else {
          <app-vazio arte="marco-zero">Este coordenador ainda não começou o planejamento.</app-vazio>
        }
      }
    } @else if (!carregando()) {
      <a routerLink="/administrador" class="btn peq sec">← Todos os distritos/regiões</a><p class="suave" style="margin-top:16px">Coordenador não encontrado.</p>
    }
  </div>`,
})
export class GeralPerfilComponent implements OnInit {
  readonly fotos = inject(FotoPerfilService);
  confirmando = signal(false);
  erroFoto = signal('');
  async removerFoto(uid: string) {
    this.confirmando.set(false);
    this.erroFoto.set('');
    try { await this.fotos.remover(uid); } catch (e) { this.erroFoto.set(textoErro(e)); }
  }
  private route = inject(ActivatedRoute);
  private planos = inject(PlanoService);

  readonly cargo = descreverCargo;
  readonly etapas = ETAPAS;
  readonly indicadores = INDICADORES;
  readonly w2h = W2H;
  readonly quadros = [
    { k: 'forcas' as const, t: 'Forças', cor: '#2E7D4B' },
    { k: 'fraquezas' as const, t: 'Fraquezas', cor: '#C83232' },
    { k: 'oportunidades' as const, t: 'Oportunidades', cor: '#1F5FA6' },
    { k: 'ameacas' as const, t: 'Ameaças', cor: '#8A6510' },
  ];

  perfil = signal<Perfil | null>(null);
  plano = signal<Plano | null>(null);
  eventos = signal<Evento[]>([]);
  carregando = signal(true);
  aba = signal<'agenda' | 'plano' | 'arquivos'>('agenda');

  async ngOnInit() {
    const uid = this.route.snapshot.paramMap.get('uid') ?? '';
    const [perfil, existe, evs] = await Promise.all([
      this.planos.carregarPerfil(uid),
      this.planos.temPlano(uid),
      this.planos.listarEventos(uid),
    ]);
    this.perfil.set(perfil);
    if (perfil) {
      this.plano.set(existe ? await this.planos.carregar(uid) : null);
      this.eventos.set(evs);
    }
    this.carregando.set(false);
  }

  /** Meta do indicador; pode não existir se o coordenador ainda não preencheu. */
  metaDe(p: Plano, id: string): MetaDistrito | undefined { return p.metas[id]; }
  limpar(l: string[]) { return l.filter((x) => x && x.trim()); }
  valor(a: object, c: string): string { return (a as Record<string, string>)[c] ?? ''; }
  imprimir() { window.print(); }
  exportar(pf: Perfil) {
    baixarArquivo(gerarIcs(this.eventos(), `Desbravadores 2027 - ${this.plano()?.distrito || pf.distrito}`), `agenda-${pf.username}-2027.ics`, 'text/calendar;charset=utf-8');
  }
}
