import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { PlanoService } from '../../core/plano.service';
import { Evento, Plano } from '../../core/models';
import { ETAPAS } from '../planejamento/etapas';
import { LEMA, ORG } from '../../data/cartilha';
import { formatarData } from '../../core/calendario.util';
import { ContatosService } from '../../core/contatos.service';
import { textoErro } from '../../core/erros';
import { EventosService, quando } from '../../core/eventos.service';
import { MensagensService } from '../../core/mensagens.service';
import { Clube, Objetivo } from '../../core/models';
import { ObjetivosService } from '../../core/objetivos.service';
import { addMonths, dayKey, monthKey } from '../../regras/datas';
import { SITUACAO } from '../../regras/situacao';
import { NoticiasComponent } from './noticias.component';
import { ProximasVisitasComponent } from './proximas-visitas.component';
import { MapaComponent } from '../estrutura/mapa.component';
import { VazioComponent } from '../../ui/vazio.component';
import { IcoComponent } from '../../ui/ico.component';

@Component({
  selector: 'app-inicio',
  standalone: true,
  imports: [RouterLink, NoticiasComponent, ProximasVisitasComponent, MapaComponent, VazioComponent, IcoComponent],
  styles: [`.destaque { display: grid; gap: 20px 28px; margin-bottom: 28px; } @media (min-width: 1000px) { .destaque { grid-template-columns: minmax(0, 1fr) 300px; } }`],
  template: `
  <section class="hero">
    <div class="container">
      <div class="kicker" style="color:var(--amarelo)">{{ org }}</div>
      <h1>Olá, {{ primeiroNome() }}! <span>Vamos planejar 2027?</span></h1>
      <p style="max-width:420px;opacity:.95">Leia a cartilha, preencha o planejamento do seu distrito/região e monte o calendário com as datas que vocês definirem.</p>
      <div class="acoes-linha">
        <a class="btn amarelo" routerLink="/planejamento"><app-ico nome="target" />Continuar planejamento</a>
        <a class="btn sec" routerLink="/cartilha"><app-ico nome="book-open" />Ler a cartilha</a>
      </div>
    </div>
  </section>

  <div class="container pagina">
    <div class="destaque"><app-noticias /><app-proximas-visitas /></div>
    <div class="grid g3">
      <div class="card topo" style="--c:var(--azul)">
        <div class="kicker">Seu progresso</div>
        <h2 style="margin:4px 0">{{ concluidas() }} de {{ etapas.length }} etapas</h2>
        <div class="barra" style="--c:var(--verde)"><i [style.width.%]="progresso()"></i></div>
        <p class="pequeno suave" style="margin-top:8px">{{ plano()?.distrito || perfilDistrito() }}</p>
      </div>
      <div class="card topo" style="--c:var(--roxo)">
        <div class="kicker">Calendário</div>
        <h2 style="margin:4px 0">{{ eventos().length }} datas</h2>
        <p class="pequeno suave">definidas para 2027</p>
        <a class="btn peq sec" routerLink="/calendario">Abrir calendário</a>
      </div>
      <div class="card topo" style="--c:var(--vermelho)">
        <div class="kicker">Próximas datas</div>
        @for (e of proximos(); track e.id) {
          <p class="pequeno" style="margin:6px 0"><b>{{ fmt(e.data) }}</b> · {{ e.titulo }}</p>
        } @empty {
          <app-vazio arte="jangada">Nenhuma data ainda.</app-vazio>
        }
      </div>
    </div>

    @if (erro()) { <div class="erro" role="alert" style="margin-top:16px">{{ erro() }}</div> }
    <div class="mural" style="margin-top:16px">
      @if (cargo() !== 'diretor') {
        <div class="card topo" style="--c:var(--laranja)">
          <div class="kicker">Para você aprovar ({{ pendentes().length }})</div>
          @for (e of pendentes().slice(0, 5); track e.id) {
            <div class="linha-item"><b>{{ e.titulo }}</b><br><span class="pequeno suave">{{ e.donoNome }} · {{ quando(e) }}</span>
              <div class="acoes-linha" style="margin-top:8px"><button class="btn peq verde" [disabled]="ocupado()" (click)="decidir(e, 'aprovado')">Aprovar</button><button class="btn peq perigo" [disabled]="ocupado()" (click)="decidir(e, 'recusado')">Recusar</button></div></div>
          } @empty { <p class="pequeno suave">Nada pendente.</p> }
        </div>
      }
      <div class="card topo" style="--c:var(--azul)">
        <div class="kicker">Agenda da coordenação</div>
        @for (e of agenda(); track e.id) { <div class="linha-item"><b>{{ e.titulo }}</b><br><span class="pequeno suave">{{ quando(e) }} · {{ e.donoNome || e.distrito }}</span> @if (e.status !== 'aprovado') { <span class="tag" [style.--c]="situacao[e.status!].cor">{{ situacao[e.status!].nome }}</span> }</div> }
        @empty { <p class="pequeno suave">Nada até daqui a dois meses.</p> }
        <a class="btn peq sec" style="margin-top:8px" routerLink="/calendario">Abrir calendário</a>
      </div>
      <div class="card topo" style="--c:var(--roxo)">
        <div class="kicker">E-mail</div><h2 style="margin:4px 0">{{ msgs.naoLidas() }} {{ msgs.naoLidas() === 1 ? 'não lido' : 'não lidos' }}</h2><a class="btn peq sec" routerLink="/email">Abrir e-mail</a>
      </div>
      <div class="card topo" style="--c:var(--verde)">
        <div class="kicker">Meus objetivos 2027</div>
        @for (o of objetivos().slice(0, 4); track o.id) { <div class="linha-item"><span class="pequeno"><b>{{ o.titulo }}</b> · {{ o.atual }} de {{ o.alvo }}</span><div class="barra" style="--c:var(--verde);margin-top:6px"><i [style.width.%]="o.alvo ? (o.atual / o.alvo) * 100 : 0"></i></div></div> }
        @empty { <p class="pequeno suave">Nenhum objetivo ainda.</p> }
        <a class="btn peq sec" style="margin-top:8px" routerLink="/objetivos">Ver objetivos</a>
      </div>
    </div>

    <h3 style="margin-top:28px">Etapas do planejamento</h3>
    <div class="grid g4">
      @for (e of etapas; track e.id; let i = $index) {
        <a class="card tinta" [style.--c]="e.cor" routerLink="/planejamento" [queryParams]="{ etapa: i }" style="text-decoration:none;color:inherit">
          <span class="ico-etapa"><app-ico [nome]="feito(e.id) ? 'circle-check' : e.ico" /></span>
          <b>{{ i + 1 }}. {{ e.nome }}</b>
        </a>
      }
    </div>

    @if (cargo() && cargo() !== 'diretor') {
      <h3 style="margin-top:28px">Nosso campo</h3>
      <app-mapa [clubes]="clubes()" [altura]="400" />
    }

    <div class="faixa areia" style="--c:var(--ouro-texto);margin-top:28px"><span class="ico"><app-ico nome="tent" /></span><b>{{ lema }}</b></div>
  </div>`,
})
export class InicioComponent implements OnInit {
  private auth = inject(AuthService);
  private planos = inject(PlanoService);
  private servico = inject(EventosService);
  private objs = inject(ObjetivosService);
  private contatos = inject(ContatosService);
  readonly msgs = inject(MensagensService);
  readonly cargo = computed(() => this.auth.eu()?.cargo);
  readonly situacao = SITUACAO;
  readonly quando = quando;
  pendentes = signal<Evento[]>([]);
  agenda = signal<Evento[]>([]);
  objetivos = signal<Objetivo[]>([]);
  clubes = signal<Clube[]>([]);
  erro = signal('');
  ocupado = signal(false);
  readonly etapas = ETAPAS;
  readonly lema = LEMA;
  readonly org = ORG;

  plano = signal<Plano | null>(null);
  eventos = signal<Evento[]>([]);

  primeiroNome = computed(() => (this.auth.perfil()?.nome ?? '').split(' ')[0]);
  perfilDistrito = computed(() => this.auth.perfil()?.distrito ?? '');
  concluidas = computed(() => this.plano()?.etapasConcluidas.length ?? 0);
  progresso = computed(() => Math.round((this.concluidas() / ETAPAS.length) * 100));
  proximos = computed(() => {
    const hoje = dayKey(new Date());
    return this.eventos().filter((e) => e.data >= hoje).slice(0, 4);
  });

  async ngOnInit() {
    const uid = this.auth.user()?.uid;
    if (!uid) return;
    this.coordenacao();
    const [p, evs] = await Promise.all([this.planos.carregar(uid), this.planos.listarEventos(uid)]);
    this.plano.set(p);
    this.eventos.set(evs);
  }

  /** Cada bloco carrega sozinho: se um falhar, os outros aparecem. */
  private coordenacao() {
    const hoje = dayKey(new Date());
    const [y, m] = hoje.split('-').map(Number);
    const seg = addMonths(y, m, 1), ter = addMonths(y, m, 2);
    this.servico.listar([monthKey(y, m), monthKey(seg.y, seg.m), monthKey(ter.y, ter.m)])
      .then((l) => this.agenda.set(l.filter((e) => e.dataFim! >= hoje && e.status !== 'recusado').slice(0, 5))).catch((e) => this.erro.set(textoErro(e)));
    this.servico.pendentes().then((l) => this.pendentes.set(l)).catch((e) => this.erro.set(textoErro(e)));
    this.objs.objetivos('meus').then((l) => this.objetivos.set(l)).catch((e) => this.erro.set(textoErro(e)));
    this.contatos.clubes().then((l) => this.clubes.set(l)).catch(() => undefined);
  }

  async decidir(e: Evento, s: 'aprovado' | 'recusado') {
    this.erro.set('');
    this.ocupado.set(true);
    try {
      await this.servico.decidir(e, s);
      this.pendentes.update((l) => l.filter((x) => x.id !== e.id));
    } catch (x) { this.erro.set(textoErro(x)); }
    this.ocupado.set(false);
  }

  feito(id: string) {
    return this.plano()?.etapasConcluidas.includes(id) ?? false;
  }
  fmt(d: string) {
    return formatarData(d);
  }
}
