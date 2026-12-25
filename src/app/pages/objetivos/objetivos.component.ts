import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { textoErro } from '../../core/erros';
import { COR_NIVEL, ROTULO_NIVEL, podeAprovar } from '../../core/escopo';
import { Objetivo, PlanoAnual } from '../../core/models';
import { DadosObjetivo, ObjetivosService } from '../../core/objetivos.service';
import { MISSAO, VISAO } from '../../data/cartilha';
import { VazioComponent } from '../../ui/vazio.component';
import { IcoComponent } from '../../ui/ico.component';

const STATUS: Record<PlanoAnual['status'], { nome: string; cor: string }> = {
  rascunho: { nome: 'Rascunho', cor: '#4A5B68' }, enviado: { nome: 'Aguardando aprovação', cor: '#8A6510' }, aprovado: { nome: 'Aprovado', cor: '#2E7D4B' }, ajustes: { nome: 'Ajustes pedidos', cor: '#9A4F2C' },
};
type Guia = 'meus' | 'superiores' | 'liderados';

@Component({
  selector: 'app-objetivos',
  standalone: true,
  imports: [FormsModule, RouterLink, VazioComponent, IcoComponent],
  template: `
  <div class="container pagina">
    <div class="cab-pg"><img src="ilustra/mandacaru.svg" alt="" width="200" height="160">
      <div><div class="kicker" style="--c:var(--verde)">Planejamento 2027</div><h1 style="margin:0">Objetivos e aprovação</h1></div>
      @if (guia() === 'meus') { <button class="btn" (click)="editar(null)">+ Novo objetivo</button> }
    </div>
    <div class="guias">
      <button [class.atual]="guia() === 'meus'" (click)="abrir('meus')">Meus objetivos</button>
      @if (eu.cargo !== 'geral') { <button [class.atual]="guia() === 'superiores'" (click)="abrir('superiores')">Dos superiores</button> }
      @if (eu.cargo !== 'diretor') { <button [class.atual]="guia() === 'liderados'" (click)="abrir('liderados')">Dos liderados</button> }
    </div>
    @if (erro() && !form) { <div class="erro" role="alert">{{ erro() }}</div> }
    @if (ok()) { <div class="ok" role="status" style="margin-bottom:12px">{{ ok() }}</div> }

    @if (guia() === 'meus') {
      <div class="card topo" style="--c:var(--azul);margin-bottom:16px">
        <div class="acoes-linha" style="justify-content:space-between"><h3 style="margin:0"><app-ico nome="compass" />Missão e visão</h3><span class="tag" [style.--c]="status[plano()?.status ?? 'rascunho'].cor">{{ status[plano()?.status ?? 'rascunho'].nome }}</span></div>
        @if (plano()?.nota) { <div class="faixa" style="--c:#8A6510"><span><b>Comentário do superior:</b> {{ plano()!.nota }}</span></div> }
        <div class="grid g2" style="margin-top:10px">
          <label class="campo"><span>Missão</span><textarea rows="5" maxlength="2000" [(ngModel)]="missao"></textarea></label>
          <label class="campo"><span>Visão até o fim do ano</span><textarea rows="5" maxlength="2000" [(ngModel)]="visao"></textarea></label>
        </div>
        <div class="acoes-linha">
          <button class="btn sec" [disabled]="ocupado()" (click)="salvarPlano()"><app-ico nome="save" />Salvar</button>
          @if (plano() && plano()!.status !== 'enviado' && plano()!.status !== 'aprovado') { <button class="btn verde" [disabled]="ocupado()" (click)="enviarPlano()">{{ eu.cargo === 'geral' ? 'Publicar' : 'Enviar para aprovação' }}</button> }
          @if (!missao && !visao) { <button class="btn sec" (click)="missao = missaoProposta; visao = visaoProposta">Usar a proposta da cartilha</button> }
        </div>
        <p class="pequeno suave" style="margin:10px 0 0">SWOT, prioridades e 5W2H continuam em <a routerLink="/planejamento">Meu planejamento</a>.</p>
      </div>
    }
    @if (guia() === 'liderados') {
      <div class="card" style="margin-bottom:16px"><h3>Planejamentos enviados</h3>
        @for (p of planos(); track p.uid) {
          <div class="linha-item">
            <div class="acoes-linha" style="justify-content:space-between"><b>{{ p.nome }}</b><span class="tag" [style.--c]="status[p.status].cor">{{ status[p.status].nome }}</span></div>
            @if (p.missao) { <p class="pequeno quebra" style="margin:6px 0"><b>Missão:</b> {{ p.missao }}</p> }
            @if (p.visao) { <p class="pequeno quebra" style="margin:6px 0"><b>Visão:</b> {{ p.visao }}</p> }
            @if (p.status === 'enviado' && posso(p)) {
              <div class="acoes-linha"><input style="flex:1;min-width:180px" placeholder="Comentário (opcional)" maxlength="1000" [(ngModel)]="notas[p.uid]">
                <button class="btn peq verde" [disabled]="ocupado()" (click)="decidir(p, 'aprovado')">Aprovar</button><button class="btn peq sec" [disabled]="ocupado()" (click)="decidir(p, 'ajustes')">Pedir ajustes</button></div>
            }
          </div>
        } @empty { <p class="suave">{{ carregando() ? 'Carregando…' : 'Nenhum liderado começou ainda.' }}</p> }
      </div>
    }

    <div class="card"><h3>{{ guia() === 'meus' ? 'Meus objetivos' : guia() === 'superiores' ? 'Objetivos dos níveis acima' : 'Objetivos dos liderados' }}</h3>
      @for (o of lista(); track o.id) {
        <div class="linha-item">
          <div class="acoes-linha"><b style="flex:1;min-width:180px">{{ o.titulo }}</b>
            @if (guia() !== 'meus') { <span class="tag" [style.--c]="cor[o.nivel]">{{ rotulo[o.nivel] }} · {{ o.nome }}</span> }
            <span class="pequeno suave">{{ o.atual }} de {{ o.alvo }} · {{ pct(o) }}%</span></div>
          <p class="pequeno suave" style="margin:4px 0 8px">{{ resumo(o) }}</p>
          <div class="barra" style="--c:var(--verde)"><i [style.width.%]="pct(o)"></i></div>
          @if (guia() === 'meus') {
            <div class="acoes-linha" style="margin-top:10px"><button class="btn peq sec" [disabled]="ocupado()" (click)="avancar(o)">+1 realizado</button><button class="btn peq sec" (click)="editar(o)">Editar</button><button class="btn peq perigo" [disabled]="ocupado()" (click)="excluir(o)">Excluir</button></div>
          }
        </div>
      } @empty { @if (carregando()) { <p class="suave" style="margin:14px 0">Carregando…</p> } @else { <app-vazio arte="mandacaru">Nenhum objetivo ainda.</app-vazio> } }
    </div>
  </div>

  @if (form; as f) {
    <div class="modal-fundo"><div class="modal" role="dialog" aria-modal="true" aria-label="Objetivo">
      <h2>{{ f.id ? 'Editar objetivo' : 'Novo objetivo' }}</h2>
      <label class="campo"><span>Objetivo</span><input maxlength="150" [(ngModel)]="f.titulo"></label>
      @if (alinhar().length) { <label class="campo"><span>Alinhado ao objetivo de cima</span><select [(ngModel)]="f.alinhadoA"><option value="">Nenhum</option>@for (a of alinhar(); track a) { <option [value]="a">{{ a }}</option> }</select></label> }
      <label class="campo"><span>Meta mensurável</span><input maxlength="300" [(ngModel)]="f.meta"></label>
      <div class="grid g2">
        <label class="campo"><span>Indicador</span><input maxlength="200" [(ngModel)]="f.indicador"></label>
        <label class="campo"><span>Prazo</span><input maxlength="50" [(ngModel)]="f.prazo" placeholder="Ex.: junho"></label>
        <label class="campo"><span>Alvo</span><input type="number" min="0" [(ngModel)]="f.alvo"></label>
        <label class="campo"><span>Realizado</span><input type="number" min="0" [(ngModel)]="f.atual"></label>
      </div>
      @if (erro()) { <div class="erro" role="alert">{{ erro() }}</div> }
      <div class="acoes-linha" style="justify-content:flex-end"><button class="btn sec" (click)="form = null; erro.set('')">Cancelar</button><button class="btn" [disabled]="ocupado()" (click)="gravar(f)">Salvar</button></div>
    </div></div>
  }`,
})
export class ObjetivosComponent implements OnInit {
  readonly eu = inject(AuthService).eu()!;
  private servico = inject(ObjetivosService);
  readonly status = STATUS;
  readonly rotulo = ROTULO_NIVEL;
  readonly cor = COR_NIVEL;
  readonly missaoProposta = MISSAO;
  readonly visaoProposta = VISAO;

  guia = signal<Guia>('meus');
  plano = signal<PlanoAnual | null>(null);
  planos = signal<PlanoAnual[]>([]);
  lista = signal<Objetivo[]>([]);
  alinhar = signal<string[]>([]);
  carregando = signal(true);
  ocupado = signal(false);
  erro = signal('');
  ok = signal('');
  missao = '';
  visao = '';
  notas: Record<string, string> = {};
  form: DadosObjetivo | null = null;

  async ngOnInit() {
    await this.abrir('meus');
    if (this.eu.cargo !== 'geral') this.servico.objetivos('superiores').then((l) => this.alinhar.set(l.map((o) => o.titulo))).catch(() => undefined);
  }
  async abrir(g: Guia) {
    this.guia.set(g);
    this.ok.set('');
    this.erro.set('');
    this.lista.set([]);
    await this.recarregar(true);
  }
  private async recarregar(textos = false) {
    const g = this.guia();
    this.carregando.set(true);
    try {
      const [l, p, ps] = await Promise.all([this.servico.objetivos(g), g === 'meus' ? this.servico.meuPlano() : null, g === 'liderados' ? this.servico.planosDosLiderados() : []]);
      if (g !== this.guia()) return;
      this.lista.set(l);
      this.planos.set(ps);
      if (g === 'meus') {
        this.plano.set(p);
        if (textos && p) { this.missao = p.missao; this.visao = p.visao; }
      }
    } catch (e) { this.erro.set(textoErro(e)); }
    this.carregando.set(false);
  }
  private async executar(fn: () => Promise<unknown>, msg: string): Promise<boolean> {
    this.erro.set('');
    this.ok.set('');
    this.ocupado.set(true);
    let certo = true;
    try { await fn(); this.ok.set(msg); await this.recarregar(); } catch (e) { certo = false; this.erro.set(textoErro(e)); }
    this.ocupado.set(false);
    return certo;
  }
  salvarPlano() { return this.executar(() => this.servico.salvarPlano(this.missao, this.visao, this.plano()), 'Missão e visão salvas.'); }
  /** Grava o que está na tela antes de enviar, para o superior ler a versão certa. */
  enviarPlano() {
    return this.executar(async () => {
      await this.servico.salvarPlano(this.missao, this.visao, this.plano());
      await this.servico.enviarPlano({ ...this.plano()!, missao: this.missao.trim(), visao: this.visao.trim() });
    }, this.eu.cargo === 'geral' ? 'Planejamento publicado.' : 'Planejamento enviado para aprovação.');
  }
  posso(p: PlanoAnual) { return podeAprovar(this.eu, p.uid, p); }
  decidir(p: PlanoAnual, s: 'aprovado' | 'ajustes') { return this.executar(() => this.servico.decidirPlano(p, s, this.notas[p.uid] ?? ''), s === 'aprovado' ? 'Planejamento aprovado.' : 'Ajustes pedidos.'); }
  pct(o: Objetivo) { return o.alvo > 0 ? Math.min(100, Math.round((o.atual / o.alvo) * 100)) : 0; }
  resumo(o: Objetivo) { return [o.meta, o.indicador, o.prazo, o.alinhadoA && `Alinhado a: ${o.alinhadoA}`].filter(Boolean).join(' · '); }
  editar(o: Objetivo | null) {
    this.erro.set('');
    this.form = o ? this.dados(o) : { titulo: '', meta: '', indicador: '', prazo: '', alvo: 1, atual: 0, alinhadoA: '' };
  }
  private dados({ id, titulo, meta, indicador, prazo, alvo, atual, alinhadoA }: Objetivo): DadosObjetivo { return { id, titulo, meta, indicador, prazo, alvo, atual, alinhadoA }; }
  async gravar(f: DadosObjetivo) { if (await this.executar(() => this.servico.salvarObjetivo(f), 'Objetivo salvo.')) this.form = null; }
  avancar(o: Objetivo) { return this.executar(() => this.servico.salvarObjetivo({ ...this.dados(o), atual: o.atual + 1 }), 'Avanço registrado.'); }
  excluir(o: Objetivo) { if (confirm(`Excluir “${o.titulo}”?`)) this.executar(() => this.servico.excluirObjetivo(o.id), 'Objetivo excluído.'); }
}
