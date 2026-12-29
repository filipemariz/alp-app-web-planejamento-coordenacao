import { Component, HostListener, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MESES } from '../../core/calendario.util';
import { AuthService } from '../../core/auth.service';
import { PlanoService } from '../../core/plano.service';
import { Evento, Plano } from '../../core/models';
import { ETAPAS } from '../planejamento/etapas';
import { LEMA } from '../../data/cartilha';
import { ContatosService } from '../../core/contatos.service';
import { textoErro } from '../../core/erros';
import { EventosService, quando } from '../../core/eventos.service';
import { MensagensService } from '../../core/mensagens.service';
import { Clube, Objetivo } from '../../core/models';
import { ObjetivosService } from '../../core/objetivos.service';
import { addMonths, dayKey, monthKey } from '../../regras/datas';
import { SITUACAO } from '../../regras/situacao';
import { environment } from '../../../environments/environment';
import { NoticiasComponent } from './noticias.component';
import { MapaComponent } from '../estrutura/mapa.component';
import { ComunidadeService } from '../../core/comunidade.service';
import { Postagem } from '../../core/excelente.service';
import { PostagemComponent } from '../excelente/postagem.component';

@Component({
  selector: 'app-inicio',
  standalone: true,
  imports: [RouterLink, NoticiasComponent, PostagemComponent, MapaComponent],
  styles: [`
    .secoes { display: grid; gap: 44px; }
    .par { display: grid; gap: 44px 56px; align-items: start; }
    .par > * { min-width: 0; }
    .pilha { display: grid; gap: 32px; }
    @media (min-width: 1100px) { .par { grid-template-columns: 3fr 2fr; } }
    ol, ul { margin: 0; padding: 0; list-style: none; }
    /* Etapas: linhas no celular, colunas no computador */
    .etapa { display: flex; align-items: center; gap: 12px; min-height: 48px; border-bottom: 1px solid var(--linha); color: var(--texto); text-decoration: none; }
    .etapa:hover b { text-decoration: underline; }
    .etapa i { flex: none; width: 4px; height: 24px; background: var(--c); }
    .etapa b { flex: 1; font-weight: 500; }
    .etapa.atual b { font-weight: 700; }
    .etapa small { font-size: var(--t-14); font-weight: 600; color: var(--t); }
    @media (min-width: 900px) {
      .etapas { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 12px; margin-top: 22px; }
      .etapa { flex-direction: column; align-items: flex-start; gap: 4px; height: 100%; padding: 14px 4px 4px 0; border: 0; border-top: 4px solid var(--c); }
      .etapa i { display: none; }
      .etapa b { flex: none; font-size: .95rem; font-weight: 600; line-height: 1.3; }
    }
    table { width: 100%; border-collapse: collapse; }
    th { padding: 10px 12px 10px 0; font-size: .82rem; font-weight: 600; color: var(--suave); text-align: left; }
    td { padding: 13px 12px 13px 0; border-bottom: 1px solid var(--linha); vertical-align: top; overflow-wrap: anywhere; }
    .dia { width: 118px; font-weight: 700; color: var(--azul); font-variant-numeric: tabular-nums; }
    .de { width: 26%; padding-right: 0; font-size: var(--t-14); color: var(--suave); text-align: right; }
    .de.visita { color: var(--verde-patch); }
    .abre { min-height: 0; padding: 0; border: 0; background: none; font: inherit; color: var(--azul); text-align: left; text-decoration: underline; text-underline-offset: 3px; cursor: pointer; }
    .hora { display: block; font-size: var(--t-14); color: var(--suave); }
    @media (max-width: 639px) { .dia { width: 92px; } td, th { font-size: .94rem; } .de { width: 24%; } }
    .obj { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 24px; padding: 16px 0; border-bottom: 1px solid var(--linha); }
    .obj > span:first-child { flex: 1 1 200px; overflow-wrap: anywhere; }
    .obj .barra { flex: 1 1 140px; height: 8px; border-radius: 0; } .obj .barra i { border-radius: 0; }
    .obj b { flex: none; min-width: 76px; text-align: right; font-variant-numeric: tabular-nums; }
    .vazio { margin: 14px 0 0; color: var(--suave); }
    .lema { padding: 40px var(--e-4) 104px; border-top: 1px solid var(--linha); background: var(--fundo); text-align: center; font: 700 var(--t-20)/1.45 var(--fonte-titulo); color: var(--azul-escuro); text-wrap: balance; }
    @media (min-width: 900px) { .lema { padding-block: 44px; } }`],
  template: `
  <section class="hero">
    <div class="container"><h1>Planejamento Estratégico 2027</h1><p>{{ nome() }}{{ perfilDistrito() ? ', ' + perfilDistrito() : '' }}</p></div>
  </section>

  <div class="container pagina"><div class="secoes">
    @if (erro()) { <div class="erro" role="alert" style="margin:0">{{ erro() }}</div> }
    <section>
      <div class="cab-sec"><h2>Planejamento: {{ concluidas() }} de {{ etapas.length }} etapas concluídas</h2></div>
      <ol class="etapas">
        @for (e of etapas; track e.id; let i = $index) {
          <li><a class="etapa" [class.atual]="i === atual()" routerLink="/planejamento" [queryParams]="{ etapa: i }"
            [style.--c]="feito(e.id) ? 'var(--verde-base)' : i === atual() ? 'var(--ouro-base)' : 'var(--linha)'" [style.--t]="feito(e.id) ? 'var(--verde-patch)' : i === atual() ? 'var(--ouro-texto)' : 'var(--suave)'">
            <i aria-hidden="true"></i><b>{{ i + 1 }}. {{ e.nome }}</b><small>{{ feito(e.id) ? 'Concluída' : i === atual() ? 'Etapa atual' : 'A fazer' }}</small></a></li>
        }
      </ol>
      <div class="acoes-linha" style="margin-top:22px">
        @if (atual() >= 0) { <a class="btn" routerLink="/planejamento" [queryParams]="{ etapa: atual() }">Continuar em {{ etapas[atual()].nome }}</a> } @else { <a class="btn" routerLink="/planejamento">Ver planejamento</a> }
        <a class="btn contorno" routerLink="/cartilha">Ler a cartilha</a>
      </div>
    </section>

    <div class="par">
      <section>
        <div class="cab-sec"><h2>Próximas datas</h2><a routerLink="/calendario">Abrir calendário</a></div>
        @if (datas().length) {
          <table>
            <thead><tr><th scope="col">Data</th><th scope="col">Compromisso</th><th scope="col" class="de">Agenda</th></tr></thead>
            <tbody>
              @for (d of datas(); track d.id) {
                <tr><td class="dia">{{ d.dia }}</td>
                  <td>@if (d.visita; as p) { <button type="button" class="abre" (click)="aberta.set(p)">{{ d.titulo }}</button> } @else { {{ d.titulo }} }
                    @if (d.hora) { <span class="hora">{{ d.hora }}</span> } @if (d.status && d.status !== 'aprovado') { <span class="tag" style="margin:4px 0 0" [style.--c]="situacao[d.status].cor">{{ situacao[d.status].nome }}</span> }</td>
                  <td class="de" [class.visita]="d.visita">{{ d.de }}</td></tr>
              }
            </tbody>
          </table>
        } @else { <p class="vazio">Nenhuma data marcada ainda.</p> }
      </section>
      <div class="pilha">
        @if (cargo() !== 'diretor') {
          <section>
            <div class="cab-sec"><h2>Aguardando sua aprovação ({{ pendentes().length }})</h2></div>
            @for (e of pendentes().slice(0, 5); track e.id) {
              <div class="linha-item"><b>{{ e.titulo }}</b><br><span class="pequeno suave">{{ e.donoNome }} · {{ quando(e) }}</span>
                <div class="acoes-linha" style="margin-top:8px"><button type="button" class="btn" [disabled]="ocupado()" (click)="decidir(e, 'aprovado')">Aprovar</button><button type="button" class="btn contorno" [disabled]="ocupado()" (click)="decidir(e, 'recusado')">Recusar</button></div></div>
            } @empty { <p class="vazio">Nada pendente.</p> }
          </section>
        }
        <section><div class="cab-sec"><h2>E-mail</h2><a routerLink="/email">Abrir e-mail</a></div><p class="vazio" style="color:var(--texto)">{{ msgs.naoLidas() || 'Nenhuma' }} {{ msgs.naoLidas() > 1 ? 'mensagens não lidas' : 'mensagem não lida' }}</p></section>
      </div>
    </div>

    <div class="par">
      <section>
        <div class="cab-sec"><h2>Objetivos de 2027</h2><a routerLink="/objetivos">Ver todos</a></div>
        <ul>@for (o of objetivos().slice(0, 4); track o.id) { <li class="obj"><span>{{ o.titulo }}</span><span class="barra" style="--c:var(--verde)"><i [style.width.%]="o.alvo ? (o.atual / o.alvo) * 100 : 0"></i></span><b>{{ o.atual }} de {{ o.alvo }}</b></li> }</ul>
        @if (!objetivos().length) { <p class="vazio">Nenhum objetivo ainda.</p> }
      </section>
      <app-noticias />
    </div>
  </div></div>

  @if (cargo() && cargo() !== 'diretor') { <app-mapa [clubes]="clubes()" /> }
  <div class="lema">{{ lema }}</div>

  @if (aberta(); as p) {
    <div class="modal-fundo" (click)="aberta.set(null)"><div class="modal" role="dialog" aria-modal="true" aria-label="Visita agendada" (click)="$event.stopPropagation()">
      <app-postagem [p]="p" (apagada)="tirar(p.id)" /><button type="button" class="btn sec bloco" (click)="aberta.set(null)">Fechar</button>
    </div></div>
  }`,
})
export class InicioComponent implements OnInit {
  private auth = inject(AuthService);
  private planos = inject(PlanoService);
  private servico = inject(EventosService);
  private objs = inject(ObjetivosService);
  private contatos = inject(ContatosService);
  private comunidade = inject(ComunidadeService);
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

  plano = signal<Plano | null>(null);
  eventos = signal<Evento[]>([]);

  visitas = signal<Postagem[]>([]);
  /** Visita aberta na janela */
  aberta = signal<Postagem | null>(null);

  nome = computed(() => this.auth.perfil()?.nome ?? '');
  perfilDistrito = computed(() => this.auth.perfil()?.distrito ?? '');
  concluidas = computed(() => this.etapas.filter((e) => this.feito(e.id)).length);
  /** Primeira etapa que falta; -1 quando está tudo pronto */
  atual = computed(() => this.etapas.findIndex((e) => !this.feito(e.id)));
  /** Minhas datas, as da coordenação e as visitas da Comunidade, em uma lista só */
  datas = computed(() => {
    const hoje = dayKey(new Date()), uid = this.auth.user()?.uid;
    const eventos = new Map([...this.agenda(), ...this.eventos()].map((e) => [e.id, e]));
    return [
      ...[...eventos.values()].filter((e) => (e.dataFim ?? e.data) >= hoje && e.status !== 'recusado' && e.status !== 'cancelado').map((e) => ({
        id: e.id!, data: e.data, dia: periodo(e.data, e.dataFim ?? e.data), titulo: e.titulo, status: e.status, visita: null as Postagem | null,
        hora: e.diaInteiro === false ? `${e.horaInicio} – ${e.horaFim}` : '', de: e.uid === uid ? 'Minha' : e.donoNome || e.distrito,
      })),
      ...this.visitas().map((p) => ({ id: p.id, data: p.visita!.data, dia: periodo(p.visita!.data, p.visita!.data), titulo: `Visita: ${p.visita!.clube}`, status: undefined, visita: p, hora: '', de: p.nome })),
    ].sort((a, b) => a.data.localeCompare(b.data)).slice(0, 8);
  });

  ngOnInit() {
    const uid = this.auth.user()?.uid;
    if (!uid) return;
    this.coordenacao();
    this.planos.carregar(uid).then((p) => this.plano.set(p)).catch((e) => this.erro.set(textoErro(e)));
    this.planos.listarEventos(uid).then((l) => this.eventos.set(l)).catch((e) => this.erro.set(textoErro(e)));
  }

  /** Cada bloco carrega sozinho: se um falhar, os outros aparecem. */
  private coordenacao() {
    const hoje = dayKey(new Date());
    const [y, m] = hoje.split('-').map(Number);
    const seg = addMonths(y, m, 1), ter = addMonths(y, m, 2);
    this.servico.listar([monthKey(y, m), monthKey(seg.y, seg.m), monthKey(ter.y, ter.m)])
      .then((l) => this.agenda.set(l)).catch((e) => this.erro.set(textoErro(e)));
    this.servico.pendentes().then((l) => this.pendentes.set(l)).catch((e) => this.erro.set(textoErro(e)));
    this.objs.objetivos('meus').then((l) => this.objetivos.set(l)).catch((e) => this.erro.set(textoErro(e)));
    this.comunidade.proximas().then((l) => this.visitas.set(l)).catch((e) => this.erro.set(textoErro(e)));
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
  @HostListener('document:keydown.escape') aoEsc() { this.aberta.set(null); }
  tirar(id: string) { this.aberta.set(null); this.visitas.update((l) => l.filter((p) => p.id !== id)); }
}

const mes = (d: string) => MESES[Number(d.slice(5, 7)) - 1].slice(0, 3).toLowerCase() + (d.startsWith(`${environment.ano}`) ? '' : ` ${d.slice(0, 4)}`);
/** "12 a 17 jan", "30 jan a 2 fev" ou "16 jan". O ano só aparece quando não é o do planejamento. */
const periodo = (a: string, b: string) => {
  const dia = (d: string) => Number(d.slice(8));
  return a === b ? `${dia(a)} ${mes(a)}` : mes(a) === mes(b) ? `${dia(a)} a ${dia(b)} ${mes(a)}` : `${dia(a)} ${mes(a)} a ${dia(b)} ${mes(b)}`;
};
