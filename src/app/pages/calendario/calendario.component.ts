import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../../core/auth.service';
import { baixarArquivo, gerarIcs } from '../../core/calendario.util';
import { ContatosService } from '../../core/contatos.service';
import { textoErro } from '../../core/erros';
import { COR_NIVEL, NIVEL_DE, ROTULO_CARGO, ROTULO_NIVEL, acimaDe, podeAprovar } from '../../core/escopo';
import { DadosEvento, EventosService, eventoVazio, quando } from '../../core/eventos.service';
import { CATEGORIAS, Contato, Evento, Nivel } from '../../core/models';
import { PlanoService } from '../../core/plano.service';
import { REGIOES, VAGAS } from '../../data/regioes';
import { EVENT_COLORS, EVENT_COLOR_KEYS, EventColor } from '../../regras/cores';
import { conflitos } from '../../regras/conflitos';
import { addMonths, dayKey, daysBetween, monthKey } from '../../regras/datas';
import { SITUACAO } from '../../regras/situacao';
import { AnexosComponent } from '../anexos/anexos.component';
import { AgendaComponent } from './agenda.component';
import { IcoComponent } from '../../ui/ico.component';

const NOMES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
const TRAVA: Record<string, string> = {
  geral: 'Regiões, distritos e clubes não poderão marcar atividades nesta data.',
  regional: 'Os distritos e clubes da sua região não poderão marcar atividades nesta data.',
  distrital: 'Os clubes do seu distrito não poderão marcar atividades nesta data.',
};

@Component({
  selector: 'app-calendario',
  standalone: true,
  imports: [FormsModule, AgendaComponent, AnexosComponent, IcoComponent],
  styles: [`
    .barra-cal { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin-bottom: 10px; }
    .barra-cal h2 { margin: 0 auto 0 4px; }
    .filtros { display: flex; flex-wrap: wrap; gap: 4px 16px; align-items: center; margin-bottom: 12px; font-size: .88rem; }
    .filtros label { display: flex; gap: 6px; align-items: center; cursor: pointer; }
    .filtros i { width: 12px; height: 12px; border-radius: 4px; }
    .filtros select { width: auto; min-height: 38px; padding: 6px 10px; }
    .mes-g { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); border: 1px solid var(--linha); border-radius: var(--raio-card); overflow: hidden; background: #fff; }
    .sem { text-align: center; font-size: .72rem; font-weight: 700; text-transform: uppercase; color: var(--suave); padding: 8px 0; border-bottom: 1px solid var(--linha); }
    .cel { min-height: 110px; border-right: 1px solid var(--linha); border-bottom: 1px solid var(--linha); padding: 4px; cursor: pointer; }
    .cel.fora { background: #F7F8FA; color: #62717D; }
    .num { border: 0; background: none; font: inherit; font-size: .82rem; font-weight: 700; color: inherit; width: 28px; height: 28px; border-radius: 50%; cursor: pointer; display: block; margin: 0 auto 2px; }
    .num.hoje { background: var(--azul); color: #fff; }
    .pt { display: block; width: 100%; border: 1.5px solid var(--ec); background: var(--ec); color: var(--ef); border-radius: 6px; font: inherit; font-size: .72rem; line-height: 1.3; padding: 1px 5px; margin-bottom: 3px; text-align: left; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; cursor: pointer; }
    .pt.espera { background: #fff; color: color-mix(in srgb, var(--ec) 85%, black); border-style: dashed; }
    .pt app-ico { width: 11px; height: 11px; margin-right: 3px; vertical-align: -1px; }
    .mais { border: 0; background: none; font: inherit; font-size: .74rem; font-weight: 700; color: var(--azul); cursor: pointer; }
    .dot { display: inline-block; width: 12px; height: 12px; border-radius: 4px; flex: none; }
    .cores { display: flex; flex-wrap: wrap; gap: 8px; margin: 4px 0 12px; }
    .cores button { width: 30px; height: 30px; border-radius: 50%; border: 2px solid transparent; box-shadow: inset 0 0 0 2px #fff; cursor: pointer; color: #fff; font-weight: 800; }
    .cores button.on { border-color: #16202A; }
    .item-m { display: flex; gap: 10px; align-items: center; width: 100%; border: 0; border-bottom: 1px solid var(--linha); background: none; font: inherit; text-align: left; padding: 12px 4px; cursor: pointer; }
    .caixa { border: 1px solid var(--linha); border-radius: var(--raio-card); padding: 10px 14px; margin-bottom: 12px; }
  `],
  template: `
  <div class="container pagina">
    <div class="cab-pg"><img src="ilustra/jangada.svg" alt="" width="200" height="160">
      <div>
        <div class="kicker" style="--c:var(--roxo)">Calendário</div>
        <h1 style="margin:0">{{ auth.perfil()?.distrito || 'Meu calendário' }}</h1>
      </div>
      <button class="btn nao-imprimir" (click)="abrirNovo('')">+ Nova data</button>
    </div>

    <div class="guias nao-imprimir">
      <button [class.atual]="visao() === 'mes'" (click)="visao.set('mes')">Calendário completo</button>
      <button [class.atual]="visao() === 'minha'" (click)="visao.set('minha')">Minhas datas ({{ meus().length }})</button>
    </div>
    @if (aviso()) { <div class="ok" role="status" style="margin-bottom:12px">{{ aviso() }}</div> }
    @if (erroLista()) { <div class="erro" role="alert">{{ erroLista() }}</div> }

    @if (visao() === 'mes') {
      <div class="barra-cal nao-imprimir">
        <button class="btn peq sec" (click)="irHoje()">Hoje</button>
        <button class="btn peq sec" aria-label="Mês anterior" (click)="mover(-1)">‹</button>
        <button class="btn peq sec" aria-label="Próximo mês" (click)="mover(1)">›</button>
        <h2>{{ nomes[ym().m - 1] }} de {{ ym().y }}</h2>
        @if (carregando()) { <span class="suave pequeno">Carregando…</span> }
      </div>
      <div class="filtros nao-imprimir">
        @for (n of niveis; track n) {
          <label><input type="checkbox" [checked]="!ocultos().includes(n)" (change)="alternar(n)"><i [style.background]="corNivel[n]"></i>{{ rotulo[n] }}</label>
        }
        @if (unidades.length) {
          <select [ngModel]="unidade()" (ngModelChange)="unidade.set($event)" aria-label="Filtrar">
            <option value="">{{ eu().cargo === 'geral' ? 'Todas as regiões' : 'Todos os distritos' }}</option>
            @for (u of unidades; track u.id) { <option [value]="u.id">{{ u.nome }}</option> }
          </select>
        }
      </div>
      <div class="so-desk">
        <div class="mes-g">
          @for (s of semana; track s) { <div class="sem">{{ s }}</div> }
          @for (c of celulas(); track c.key) {
            <div class="cel" [class.fora]="!c.dentro" (click)="abrirNovo(c.key)">
              <button class="num" [class.hoje]="c.key === hoje" [attr.aria-label]="'Nova data em ' + c.key" (click)="$event.stopPropagation(); abrirNovo(c.key)">{{ c.num }}</button>
              @for (e of c.eventos.slice(0, 3); track e.id) {
                <button class="pt" [class.espera]="e.status !== 'aprovado'" [style.--ec]="fundo(e)" [style.--ef]="frente(e)" [title]="e.titulo" (click)="$event.stopPropagation(); ver(e)">
                  @if (e.travar) { <app-ico nome="lock" />}@if (e.diaInteiro === false && e.data === c.key) { <b>{{ e.horaInicio }}</b> } {{ e.titulo }}</button>
              }
              @if (c.eventos.length > 3) { <button class="mais" (click)="$event.stopPropagation(); doDia.set(c)">+{{ c.eventos.length - 3 }} mais</button> }
            </div>
          }
        </div>
      </div>
      <div class="so-mob">
        <div class="card" style="padding:4px 12px">
          @for (e of doMes(); track e.id) {
            <button class="item-m" (click)="ver(e)"><span class="dot" [style.background]="fundo(e)"></span>
              <span style="flex:1;min-width:0"><b>{{ e.titulo }}</b><br><span class="pequeno suave">{{ quando(e) }} · {{ e.donoNome || e.distrito }}@if (e.status !== 'aprovado') { · {{ situacao[e.status!].nome }} }</span></span>
              @if (e.travar) { <span title="Agenda travada"><app-ico nome="lock" /></span> }</button>
          } @empty { <p class="suave pequeno" style="margin:12px 0">Nenhuma data neste mês.</p> }
        </div>
      </div>
      <p class="suave pequeno" style="margin-top:10px">Contorno tracejado: aguardando aprovação. <app-ico nome="lock" />data travada para os níveis abaixo.</p>
    } @else {
      <div class="acoes-linha nao-imprimir" style="margin-bottom:12px">
        <button class="btn peq sec" (click)="exportar()" [disabled]="!meus().length"><app-ico nome="download" />Google Agenda / celular (.ics)</button>
        <button class="btn peq sec" (click)="imprimir()"><app-ico nome="printer" />Imprimir</button>
      </div>
      <app-agenda [eventos]="meus()" (novo)="abrirNovo($event)" (abrir)="ver($event)" />
    }
  </div>

  @if (doDia(); as c) {
    <div class="modal-fundo" (click)="doDia.set(null)"><div class="modal" role="dialog" aria-modal="true" (click)="$event.stopPropagation()">
      <h2>Dia {{ c.num }}</h2>
      @for (e of c.eventos; track e.id) { <button class="item-m" (click)="doDia.set(null); ver(e)"><span class="dot" [style.background]="fundo(e)"></span><b>{{ e.titulo }}</b></button> }
      <button class="btn sec" style="margin-top:14px" (click)="doDia.set(null)">Fechar</button>
    </div></div>
  }

  @if (aberto(); as e) {
    <div class="modal-fundo" (click)="aberto.set(null)">
      <div class="modal" role="dialog" aria-modal="true" aria-label="Detalhes da data" (click)="$event.stopPropagation()">
        <div>
          @if (e.nivel) { <span class="tag" [style.--c]="corNivel[e.nivel]">{{ rotulo[e.nivel] }}</span> }
          <span class="tag" [style.--c]="situacao[e.status!].cor">{{ situacao[e.status!].nome }}</span>
          @if (e.travar) { <span class="tag"><app-ico nome="lock" />Agenda travada</span> }
        </div>
        <h2 style="margin:10px 0 4px">{{ e.titulo }}</h2>
        <p class="suave" style="margin:0">{{ quando(e) }}@if (e.local) { · <app-ico nome="map-pin" />{{ e.local }} }@if (e.responsavel) { · <app-ico nome="user" />{{ e.responsavel }} }</p>
        <p class="suave pequeno">Criado por {{ e.donoNome || e.distrito }}</p>
        @if (e.descricao) { <p class="quebra">{{ e.descricao }}</p> }
        @if (e.notaRevisao) { <div class="faixa" style="--c:#8A6510;margin:10px 0"><span><b>Comentário do superior:</b> {{ e.notaRevisao }}</span></div> }
        @if (erro()) { <div class="erro" role="alert">{{ erro() }}</div> }
        @if (meuEvento(e) || eu().cargo === 'geral') {
          <div class="cores" role="group" aria-label="Cor">
            @for (c of cores; track c.key) { <button [class.on]="(e.cor ?? null) === c.key" [style.background]="c.bg || corNivel[e.nivel ?? 'distrito']" [attr.aria-label]="c.label" [title]="c.label" (click)="pintar(e, c.key)">{{ (e.cor ?? null) === c.key ? '✓' : '' }}</button> }
          </div>
        }
        @if (respostas(e).length) { <p class="pequeno">@for (r of respostas(e); track r.nome) { <app-ico [nome]="r.sim ? 'circle-check' : 'circle-x'" />{{ r.nome }}{{ r.sim ? ' (vai)' : ' (não vai)' }}&nbsp;&nbsp; }</p> }
        @if (possoDecidir(e)) {
          <label class="campo"><span>Comentário (opcional)</span><textarea rows="2" maxlength="1000" [(ngModel)]="nota"></textarea></label>
          <div class="acoes-linha" style="margin-bottom:12px">
            <button class="btn peq verde" [disabled]="salvando()" (click)="decidir(e, 'aprovado')">Aprovar</button>
            <button class="btn peq sec" [disabled]="salvando()" (click)="decidir(e, 'ajustes')">Pedir ajuste</button>
            <button class="btn peq perigo" [disabled]="salvando()" (click)="decidir(e, 'recusado')">Recusar</button>
          </div>
        }
        @if (convidado(e)) {
          <div class="acoes-linha" style="margin-bottom:12px">
            <button class="btn peq" [disabled]="salvando()" (click)="responder(e, 'sim')">Confirmar presença</button>
            <button class="btn peq sec" [disabled]="salvando()" (click)="responder(e, 'nao')">Não poderei ir</button>
          </div>
        }
        @if (meuEvento(e)) {
          <h3 style="margin:10px 0 0"><app-ico nome="paperclip" />Fotos e arquivos</h3>
          <app-anexos [uid]="e.uid" [ref]="'evento:' + e.id" [origem]="e.titulo" />
        }
        <div class="acoes-linha" style="justify-content:space-between;margin-top:14px">
          @if (meuEvento(e) || eu().cargo === 'geral') { <button class="btn perigo" [disabled]="salvando()" (click)="cancelar(e)">Cancelar data</button> } @else { <span></span> }
          <div class="acoes-linha">
            <button class="btn sec" (click)="aberto.set(null)">Fechar</button>
            @if (meuEvento(e)) { <button class="btn" (click)="editar(e)">Editar</button> }
          </div>
        </div>
      </div>
    </div>
  }

  @if (form(); as f) {
    <div class="modal-fundo">
      <div class="modal" role="dialog" aria-modal="true" [attr.aria-label]="f.id ? 'Editar data' : 'Nova data'">
        <h2>{{ f.id ? 'Editar data' : 'Nova data' }}</h2>
        <label class="campo"><span>Atividade / evento</span><input [(ngModel)]="f.titulo" maxlength="200" placeholder="Ex.: Visita aos clubes em risco"></label>
        <div class="grid g2">
          <label class="campo"><span>Início</span><input type="date" min="2026-01-01" max="2035-12-31" [(ngModel)]="f.data" (ngModelChange)="ajustarFim(f)"></label>
          <label class="campo"><span>Fim</span><input type="date" [min]="f.data" max="2035-12-31" [(ngModel)]="f.dataFim"></label>
        </div>
        <label class="marcar"><input type="checkbox" [(ngModel)]="f.diaInteiro"> Dia inteiro</label>
        @if (!f.diaInteiro) {
          <div class="grid g2">
            <label class="campo"><span>Começa às</span><input type="time" [(ngModel)]="f.horaInicio"></label>
            <label class="campo"><span>Termina às</span><input type="time" [(ngModel)]="f.horaFim"></label>
          </div>
        }
        @if (eu().cargo !== 'diretor') {
          <div class="caixa">
            <label class="marcar" style="margin:0"><input type="checkbox" [(ngModel)]="f.travar"> <b><app-ico nome="lock" />Travar a agenda</b></label>
            <span class="pequeno suave">{{ f.travar ? trava[eu().cargo] : 'Sem travar, os níveis abaixo só recebem um aviso.' }}</span>
          </div>
        }
        <div class="grid g2">
          <label class="campo"><span>Tipo</span><select [(ngModel)]="f.categoria">@for (c of categorias; track c.id) { <option [value]="c.id">{{ c.nome }}</option> }</select></label>
          <label class="campo"><span>Local</span><input [(ngModel)]="f.local" maxlength="200"></label>
        </div>
        <label class="campo"><span>Responsável</span><input [(ngModel)]="f.responsavel" maxlength="200"></label>
        <label class="campo"><span>Descrição</span><textarea rows="3" maxlength="2000" [(ngModel)]="f.descricao"></textarea></label>
        <span class="pequeno"><b>Cor</b></span>
        <div class="cores" role="group" aria-label="Cor">
          @for (c of cores; track c.key) { <button [class.on]="f.cor === c.key" [style.background]="c.bg || corNivel[meuNivel()]" [attr.aria-label]="c.label" [title]="c.label" (click)="f.cor = c.key">{{ f.cor === c.key ? '✓' : '' }}</button> }
        </div>
        @if (acima().length) {
          <div class="caixa"><b class="pequeno">Convidar superiores</b>
            @for (c of acima(); track c.uid) { <label class="marcar"><input type="checkbox" [checked]="f.convidados.includes(c.uid)" (change)="convidar(f, c.uid)"> {{ c.nome }} · {{ cargos[c.cargo] }}</label> }
          </div>
        }
        @if (!f.id) { <p class="pequeno suave"><app-ico nome="paperclip" />Para anexar fotos e arquivos, salve e abra a data.</p> }
        @if (previa(f); as b) { <div class="erro" role="alert"><b>Data bloqueada.</b> {{ b }}</div> }
        @if (erro()) { <div class="erro" role="alert">{{ erro() }}</div> }
        <div class="acoes-linha" style="justify-content:flex-end;margin-top:8px">
          <button class="btn sec" (click)="form.set(null)">Cancelar</button>
          <button class="btn" [disabled]="salvando() || !!previa(f)" (click)="gravar(f)">{{ salvando() ? 'Salvando…' : eu().cargo === 'geral' ? 'Salvar' : 'Salvar e pedir aprovação' }}</button>
        </div>
      </div>
    </div>
  }`,
})
export class CalendarioComponent implements OnInit {
  readonly auth = inject(AuthService);
  private servico = inject(EventosService);
  private planos = inject(PlanoService);
  private contatos = inject(ContatosService);

  readonly eu = computed(() => this.auth.eu()!);
  readonly meuNivel = computed(() => NIVEL_DE[this.eu().cargo]);
  readonly nomes = NOMES;
  readonly semana = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
  readonly niveis: Nivel[] = ['campo', 'regiao', 'distrito', 'clube'];
  readonly rotulo = ROTULO_NIVEL;
  readonly corNivel = COR_NIVEL;
  readonly cargos = ROTULO_CARGO;
  readonly situacao = SITUACAO;
  readonly categorias = CATEGORIAS;
  readonly trava = TRAVA;
  readonly quando = quando;
  readonly cores: { key: EventColor | null; label: string; bg: string }[] = [
    { key: null, label: 'Cor do nível', bg: '' }, ...EVENT_COLOR_KEYS.map((k) => ({ key: k, label: EVENT_COLORS[k].label, bg: EVENT_COLORS[k].bg })),
  ];
  readonly hoje = dayKey(new Date());
  readonly unidades = this.eu().cargo === 'geral'
    ? REGIOES.map((r) => ({ id: `regiao-${r.numero}`, nome: `Região ${r.numero}` }))
    : this.eu().cargo === 'regional' ? VAGAS.filter((v) => v.tipo === 'distrital' && `regiao-${v.regiao}` === this.eu().regiao).map((v) => ({ id: v.id, nome: v.nome })) : [];

  visao = signal<'mes' | 'minha'>('mes');
  ym = signal(this.mesInicial());
  eventos = signal<Evento[]>([]);
  meus = signal<Evento[]>([]);
  pessoas = signal<Contato[]>([]);
  ocultos = signal<Nivel[]>([]);
  unidade = signal('');
  carregando = signal(true);
  erroLista = signal('');
  aviso = signal('');
  aberto = signal<Evento | null>(null);
  doDia = signal<{ num: number; eventos: Evento[] } | null>(null);
  form = signal<DadosEvento | null>(null);
  salvando = signal(false);
  erro = signal('');
  nota = '';
  private original?: Evento;
  private pedido = 0;

  acima = computed(() => this.pessoas().filter((c) => c.ativo && acimaDe(c, this.eu())));
  visiveis = computed(() => this.eventos().filter((e) => {
    if (e.status === 'recusado' && e.uid !== this.eu().uid) return false;
    if (e.nivel && this.ocultos().includes(e.nivel)) return false;
    const u = this.eu().cargo === 'geral' ? e.regiao : e.distritoId;
    return !this.unidade() || !u || u === this.unidade();
  }));
  doMes = computed(() => { const k = monthKey(this.ym().y, this.ym().m); return this.visiveis().filter((e) => e.dias!.some((d) => d.startsWith(k))); });
  celulas = computed(() => {
    const { y, m } = this.ym();
    const inicio = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
    const total = Math.ceil((inicio + new Date(Date.UTC(y, m, 0)).getUTCDate()) / 7) * 7;
    return Array.from({ length: total }, (_, i) => {
      const d = new Date(Date.UTC(y, m - 1, 1 - inicio + i));
      const key = d.toISOString().slice(0, 10);
      const eventos = this.visiveis().filter((e) => e.dias!.includes(key)).sort((a, b) => this.niveis.indexOf(a.nivel ?? 'clube') - this.niveis.indexOf(b.nivel ?? 'clube'));
      return { key, num: d.getUTCDate(), dentro: d.getUTCMonth() === m - 1, eventos };
    });
  });

  async ngOnInit() {
    this.contatos.listar().then((l) => this.pessoas.set(l)).catch(() => undefined);
    await this.recarregar();
  }

  /** Antes de 2027 começa em janeiro de 2027, que é o ano do planejamento. */
  private mesInicial() {
    const [y, m] = dayKey(new Date()).split('-').map(Number);
    return y < 2027 ? { y: 2027, m: 1 } : { y, m };
  }

  async recarregar() {
    const n = ++this.pedido;
    this.carregando.set(true);
    this.erroLista.set('');
    try {
      const { y, m } = this.ym();
      const meses = [-1, 0, 1].map((d) => addMonths(y, m, d)).map((x) => monthKey(x.y, x.m));
      const [todos, meus] = await Promise.all([this.servico.listar(meses), this.planos.listarEventos(this.eu().uid)]);
      if (n !== this.pedido) return;
      this.eventos.set(todos);
      this.meus.set(meus);
    } catch (e) {
      if (n === this.pedido) this.erroLista.set(textoErro(e));
    }
    if (n === this.pedido) this.carregando.set(false);
  }

  mover(d: number) { this.ym.set(addMonths(this.ym().y, this.ym().m, d)); this.recarregar(); }
  irHoje() { const [y, m] = this.hoje.split('-').map(Number); this.ym.set({ y, m }); this.recarregar(); }
  alternar(n: Nivel) { this.ocultos.update((l) => (l.includes(n) ? l.filter((x) => x !== n) : [...l, n])); }
  fundo(e: Evento) { return EVENT_COLORS[e.cor as EventColor]?.bg ?? COR_NIVEL[e.nivel ?? 'distrito']; }
  frente(e: Evento) { return EVENT_COLORS[e.cor as EventColor]?.fg ?? '#fff'; }
  meuEvento(e: Evento) { return e.uid === this.eu().uid; }
  possoDecidir(e: Evento) { return (e.status === 'pendente' || e.status === 'ajustes') && podeAprovar(this.eu(), e.uid, e); }
  convidado(e: Evento) { return !this.meuEvento(e) && !!e.convidados?.includes(this.eu().uid); }
  respostas(e: Evento) { return Object.entries(e.respostas ?? {}).map(([u, r]) => ({ nome: this.pessoas().find((p) => p.uid === u)?.nome ?? '—', sim: r === 'sim' })); }

  ver(e: Evento) {
    this.erro.set('');
    this.nota = '';
    this.aberto.set({ ...e, dias: e.dias ?? [e.data], status: e.status ?? 'aprovado' });
  }
  abrirNovo(data: string) {
    this.erro.set('');
    this.original = undefined;
    this.form.set(eventoVazio(data));
  }
  editar(e: Evento) {
    this.original = e;
    this.aberto.set(null);
    this.erro.set('');
    this.form.set({
      ...eventoVazio(e.data), id: e.id, titulo: e.titulo, dataFim: e.dataFim ?? e.data, diaInteiro: e.diaInteiro ?? true, horaInicio: e.horaInicio || '08:00', horaFim: e.horaFim || '10:00',
      local: e.local, responsavel: e.responsavel, descricao: e.descricao ?? '', categoria: e.categoria, travar: !!e.travar, cor: e.cor ?? null, convidados: [...(e.convidados ?? [])],
    });
  }
  ajustarFim(f: DadosEvento) { if (!f.dataFim || f.dataFim < f.data) f.dataFim = f.data; }
  convidar(f: DadosEvento, uid: string) { f.convidados = f.convidados.includes(uid) ? f.convidados.filter((u) => u !== uid) : [...f.convidados, uid]; }

  /** Confere com o que já está na tela; ao salvar, o serviço confere de novo no banco. */
  previa(f: DadosEvento): string {
    if (!f.data || f.dataFim < f.data) return '';
    const b = conflitos(this.eu(), daysBetween(f.data, f.dataFim), this.eventos(), f.id).bloqueios;
    return b.length ? `Já existe evento de nível superior: ${b.map((x) => `${x.titulo} (${quando(x)})`).join('; ')}.` : '';
  }

  async gravar(f: DadosEvento) {
    await this.executar(async () => {
      const { avisos } = await this.servico.salvar(f, this.original);
      this.form.set(null);
      this.aviso.set((this.eu().cargo === 'geral' ? 'Data salva.' : 'Data salva e enviada para aprovação.')
        + (avisos.length ? ` Atenção: neste período também há ${avisos.map((a) => `“${a.titulo}” (${a.donoNome || a.distrito})`).join(', ')}.` : ''));
    });
  }
  async cancelar(e: Evento) {
    if (!confirm('Cancelar esta data? Os arquivos dela serão apagados.')) return;
    await this.executar(async () => { await this.servico.cancelar(e); this.aberto.set(null); this.aviso.set('Data cancelada.'); });
  }
  async decidir(e: Evento, s: 'aprovado' | 'recusado' | 'ajustes') {
    await this.executar(async () => { await this.servico.decidir(e, s, this.nota); this.aberto.set(null); this.aviso.set('Decisão enviada.'); });
  }
  async responder(e: Evento, r: 'sim' | 'nao') {
    await this.executar(async () => { await this.servico.responder(e, r); this.aberto.set(null); this.aviso.set('Resposta enviada.'); });
  }
  async pintar(e: Evento, cor: string | null) {
    await this.executar(async () => { await this.servico.mudarCor(e.id!, cor); this.aberto.set({ ...e, cor }); });
  }

  private async executar(fn: () => Promise<void>) {
    this.erro.set('');
    this.aviso.set('');
    this.salvando.set(true);
    try {
      await fn();
      this.recarregar();
    } catch (e) {
      this.erro.set(textoErro(e));
    }
    this.salvando.set(false);
  }

  exportar() {
    baixarArquivo(gerarIcs(this.meus(), `Desbravadores 2027 - ${this.auth.perfil()?.distrito ?? ''}`), 'calendario-desbravadores-2027.ics', 'text/calendar;charset=utf-8');
  }
  imprimir() { window.print(); }
}
