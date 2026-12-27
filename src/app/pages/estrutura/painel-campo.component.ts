import { Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { environment } from '../../../environments/environment';
import { AuthService } from '../../core/auth.service';
import { Relato, ResumoRegional } from '../../core/campo.service';
import { textoErro } from '../../core/erros';
import { ROTULO_CARGO } from '../../core/escopo';
import { Clube, Contato, Objetivo } from '../../core/models';
import { ObjetivosService } from '../../core/objetivos.service';
import { VAGAS } from '../../data/regioes';
import { FAIXAS, Medida, SITUACOES, VISITAS_POR_CLUBE, chaveClube, lerPrazo, situacaoObjetivo } from '../../regras/campo';
import { brDay, dayKey } from '../../regras/datas';
import { FotoComponent } from '../../ui/foto.component';
import { IcoComponent } from '../../ui/ico.component';

/** Métricas e objetivos da região ou do distrito aberto no mapa. */
@Component({
  selector: 'app-painel-campo',
  standalone: true,
  imports: [DecimalPipe, RouterLink, FotoComponent, IcoComponent],
  styles: [`
    :host { display: block; }
    header { display: flex; align-items: center; gap: 14px; margin-bottom: 14px; }
    header h3 { margin: 0; font-size: 1.25rem; }
    .avatar { flex: none; display: grid; place-items: center; width: 60px; height: 60px; border: 3px solid #fff; border-radius: 50%; background: var(--azul-base); color: #fff; font: 800 1.4rem/1 var(--fonte-titulo); box-shadow: 0 0 0 4px var(--anel); }
    .visitas b.n { font: 800 2rem/1 var(--fonte-titulo); }
    .nums { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin: 14px 0 18px; }
    .nums div { padding: 10px 12px; border: 1px solid var(--linha); border-radius: var(--raio-card); font-size: .8rem; line-height: 1.3; color: var(--suave); }
    .nums b { display: block; font: 800 1.2rem/1.2 var(--fonte-titulo); color: var(--texto); font-variant-numeric: tabular-nums; }
    h4 { margin: 18px 0 4px; font-size: 1rem; }
    .lin { display: flex; align-items: center; gap: 10px; width: 100%; min-height: 52px; padding: 8px 4px; border: 0; border-bottom: 1px solid var(--linha); background: none; font: inherit; font-size: var(--t-14); line-height: 1.35; color: var(--texto); text-align: left; }
    button.lin { cursor: pointer; } button.lin:hover { background: var(--fundo); }
    .lin > span:first-child { flex: 1; min-width: 0; overflow-wrap: anywhere; }
    .lin .suave { display: block; }
    .obj { padding: 10px 0; border-bottom: 1px solid var(--linha); font-size: var(--t-14); }
    .obj .barra { height: 8px; margin: 6px 0 4px; }
    .obj .cab { display: flex; flex-wrap: wrap; gap: 4px 8px; justify-content: space-between; }`],
  template: `
  <section class="card" [attr.aria-label]="'Métricas: ' + nome()">
    <header>
      <span class="avatar" aria-hidden="true" [style.--anel]="faixas[m().faixa].anel">@if (lider(); as l) { <app-foto [uid]="l.uid" [nome]="l.nome" /> } @else { <app-ico nome="user" style="margin:0" /> }</span>
      <div><h3>{{ nome() }}</h3><span class="pequeno suave">{{ lider()?.nome ?? (ehRegiao() ? 'Sem regional' : 'Sem distrital') }}</span></div>
    </header>

    <div class="visitas">
      <div class="acoes-linha" style="justify-content:space-between"><b class="n">{{ m().pct === null ? '—' : m().pct + '%' }}</b><span class="tag" [style.--c]="faixas[m().faixa].cor">{{ faixas[m().faixa].nome }}</span></div>
      <div class="barra" style="margin:8px 0 6px" [style.--c]="faixas[m().faixa].cor"><i [style.width.%]="m().pct ?? 0"></i></div>
      <p class="pequeno suave" style="margin:0">
        @if (m().faixa === 'semDados') { As visitas ainda não carregaram. } @else if (m().meta) { {{ m().feitas }} de {{ m().meta }} visitas de {{ ehRegiao() ? 'regional' : 'distrital' }} em {{ ano }} (meta: {{ porClube }} por clube). } @else { Cadastre os clubes para calcular a meta de visitas. }
        @if (resumo(); as r) { @if (ehRegiao()) { {{ r.comunidade }} na Comunidade e {{ r.cartao }} com visto no Excelente; vale o maior número. } }
      </p>
    </div>

    <div class="nums">
      <div><b>{{ meus().length }}</b>{{ meus().length === 1 ? 'clube' : 'clubes' }}</div>
      <div><b>{{ visitas() ? visitados() + ' de ' + meus().length : '—' }}</b>clubes já visitados</div>
      @if (ehRegiao()) {
        <div><b>{{ comDistrital() }} de {{ distritos().length }}</b>distritos com coordenador</div>
        <div><b>{{ resumo() ? (resumo()!.pontos | number) + ' pts' : '—' }}</b>no Cartão Excelente</div>
      } @else {
        <div><b>{{ comDiretor() }} de {{ meus().length }}</b>clubes com diretor no site</div>
      }
      @if (objetivos(); as l) { <div><b>{{ cumpridos() }} de {{ l.length }}</b>objetivos cumpridos</div> }
    </div>
    @if (erroVisitas()) { <div class="erro" role="alert">{{ erroVisitas() }}</div> }

    @if (ehRegiao()) {
      <h4>Distritos</h4>
      @for (d of distritos(); track d.id) {
        <button type="button" class="lin" (click)="abrir.emit(d.id)"><span><b>{{ d.nome }}</b><span class="suave">{{ d.quem || 'Sem distrital' }} · {{ d.clubes }} {{ d.clubes === 1 ? 'clube' : 'clubes' }}</span></span>
          <span class="tag" [style.--c]="faixas[d.m.faixa].cor" [title]="faixas[d.m.faixa].nome">{{ d.m.faixa === 'semDados' ? '—' : d.m.pct === null ? 'Sem clubes' : d.m.pct + '% das visitas' }}</span></button>
      }
    } @else {
      <h4>Clubes</h4>
      @for (c of listaClubes(); track c.id) {
        <div class="lin"><span><b>{{ c.nome }}</b><span class="suave">{{ !visitas() ? 'Visitas não carregadas' : c.ultima ? 'Última visita: ' + dia(c.ultima) : 'Nenhuma visita em ' + ano }}</span></span>
          <span class="tag" [style.--c]="faixas[c.faixa].cor">{{ visitas() ? c.n + (c.n === 1 ? ' visita' : ' visitas') : '—' }}</span></div>
      } @empty { <p class="pequeno suave">Nenhum clube cadastrado neste distrito.</p> }
      @if (cadastra) { <a class="btn peq sec" style="margin-top:10px" routerLink="/estrutura" [queryParams]="{ distrito: id() }">+ Cadastrar clube</a> }
    }

    <h4>Objetivos</h4>
    @if (erro()) { <div class="erro" role="alert">{{ erro() }}</div> }
    @else if (carregando()) { <p class="pequeno suave" role="status">Carregando…</p> }
    @else if (objetivos()) {
      @for (o of objetivos()!; track o.id) {
        <div class="obj">
          <div class="cab"><b>{{ o.titulo }}</b><span class="tag" [style.--c]="situacoes[o.sit].cor">{{ situacoes[o.sit].nome }}</span></div>
          <div class="barra" [style.--c]="situacoes[o.sit].cor"><i [style.width.%]="o.pct"></i></div>
          <span class="suave">{{ o.atual }} de {{ o.alvo }} · {{ o.prazo ? 'Prazo: ' + o.prazo : 'Sem prazo' }}@if (!o.claro) { (contado até 31/12) }<br>{{ o.nome }} · {{ o.cargo }}</span>
        </div>
      } @empty { <p class="pequeno suave">Nenhum objetivo cadastrado ainda.</p> }
    } @else { <p class="pequeno suave">Os objetivos aparecem só para a linha de coordenação desta região.</p> }
  </section>`,
})
export class PainelCampoComponent {
  /** regiao-N ou distrito-nome */
  readonly id = input.required<string>();
  readonly clubes = input.required<Clube[]>();
  readonly pessoas = input.required<Contato[]>();
  /** Visitas da região; null enquanto carrega */
  readonly visitas = input.required<Relato[] | null>();
  readonly erroVisitas = input('');
  readonly resumo = input<ResumoRegional | undefined>();
  readonly medida = input.required<(id: string) => Medida>();
  readonly abrir = output<string>();

  private servico = inject(ObjetivosService);
  readonly cadastra = inject(AuthService).pode('clubes');
  readonly ano = environment.ano;
  readonly porClube = VISITAS_POR_CLUBE;
  readonly faixas = FAIXAS;
  readonly situacoes = SITUACOES;
  readonly dia = brDay;

  private vaga = computed(() => VAGAS.find((v) => v.id === this.id())!);
  nome = computed(() => this.vaga().nome);
  ehRegiao = computed(() => this.vaga().tipo === 'regional');
  regiao = computed(() => `regiao-${this.vaga().regiao}`);
  m = computed(() => this.medida()(this.id()));
  lider = computed(() => this.quem(this.id()));
  meus = computed(() => this.clubes().filter((c) => (this.ehRegiao() ? c.regiao : c.distritoId) === this.id()));

  private porClubeFeitas = computed(() => {
    const m = new Map<string, { n: number; ultima: string }>();
    for (const { visita: v } of this.visitas() ?? []) {
      if (!v) continue;
      const k = chaveClube(v.clube), a = m.get(k);
      m.set(k, { n: (a?.n ?? 0) + 1, ultima: a && a.ultima > v.data ? a.ultima : v.data });
    }
    return m;
  });
  visitados = computed(() => this.meus().filter((c) => this.porClubeFeitas().has(chaveClube(c.nome))).length);
  listaClubes = computed(() => this.meus().map((c) => {
    const v = this.porClubeFeitas().get(chaveClube(c.nome));
    const n = v?.n ?? 0;
    return { id: c.id, nome: c.nome, n, ultima: v?.ultima, faixa: !this.visitas() ? 'semDados' as const : n >= VISITAS_POR_CLUBE ? 'verde' as const : n ? 'amarelo' as const : 'vermelho' as const };
  }));
  distritos = computed(() => VAGAS.filter((v) => v.tipo === 'distrital' && v.regiao === this.vaga().regiao)
    .map((v) => ({ id: v.id, nome: v.rotulo, quem: this.quem(v.id)?.nome, clubes: this.clubes().filter((c) => c.distritoId === v.id).length, m: this.medida()(v.id) })));
  comDistrital = computed(() => this.distritos().filter((d) => d.quem).length);
  comDiretor = computed(() => this.meus().filter((c) => this.pessoas().some((p) => p.ativo && p.cargo === 'diretor' && p.clubeId === c.id)).length);

  /** Da região toda; null = sem permissão para ver */
  private todos = signal<Objetivo[] | null>(null);
  carregando = signal(true);
  erro = signal('');
  objetivos = computed(() => {
    const hoje = dayKey(new Date());
    const ordem = ['regiao', 'distrito', 'clube'];
    return this.todos()?.filter((o) => this.ehRegiao() || o.distritoId === this.id()).map((o) => ({
      ...o, sit: situacaoObjetivo(o, hoje, this.ano), pct: o.alvo > 0 ? Math.min(100, (o.atual / o.alvo) * 100) : 0, claro: lerPrazo(o.prazo, this.ano).claro,
      cargo: { campo: ROTULO_CARGO.geral, regiao: ROTULO_CARGO.regional, distrito: ROTULO_CARGO.distrital, clube: ROTULO_CARGO.diretor }[o.nivel],
    })).sort((a, b) => ordem.indexOf(a.nivel) - ordem.indexOf(b.nivel) || a.nome.localeCompare(b.nome) || a.titulo.localeCompare(b.titulo)) ?? null;
  });
  cumpridos = computed(() => this.objetivos()?.filter((o) => o.sit === 'cumprido').length ?? 0);
  private pedido = 0;

  constructor() {
    // Só busca de novo ao trocar de região: abrir um distrito dela aproveita os mesmos dados.
    effect(() => { const r = this.regiao(); untracked(() => this.carregar(r)); }, { allowSignalWrites: true });
  }
  private async carregar(regiao: string) {
    const n = ++this.pedido;
    this.carregando.set(true);
    this.erro.set('');
    this.todos.set(null);
    try {
      const l = await this.servico.daRegiao(regiao);
      if (n === this.pedido) this.todos.set(l);
    } catch (e) { if (n === this.pedido) this.erro.set(textoErro(e)); }
    if (n === this.pedido) this.carregando.set(false);
  }
  private quem(id: string) { return liderDe(this.pessoas(), id); }
}

/** Quem coordena esta região ou distrito */
export const liderDe = (pessoas: Contato[], id: string) =>
  pessoas.find((p) => p.ativo && (id.startsWith('regiao-') ? p.cargo === 'regional' && p.regiao === id : p.cargo === 'distrital' && p.distritoId === id));
