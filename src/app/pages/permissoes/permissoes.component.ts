import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../../core/auth.service';
import { textoErro } from '../../core/erros';
import { ROTULO_CARGO, nomeDistrito, nomeRegiao } from '../../core/escopo';
import { Cargo } from '../../core/models';
import { PermissoesService, PessoaPermissoes } from '../../core/permissoes.service';
import { PERMISSOES, Permissao } from '../../regras/permissoes';
import { VazioComponent } from '../../ui/vazio.component';

/** Quem pode fazer o quê. A geral libera a todos; o regional repassa o que recebeu aos distritais da região. */
@Component({
  selector: 'app-permissoes',
  standalone: true,
  imports: [FormsModule, VazioComponent],
  styles: [`
    .explica { display: grid; gap: 4px 20px; margin: 0; } .explica div { font-size: var(--t-14); } .explica dt { display: inline; font-weight: 700; } .explica dd { display: inline; margin: 0; color: var(--suave); }
    .opcoes { display: grid; gap: 8px; margin-top: 10px; }
    @media (min-width: 640px) { .opcoes, .explica { grid-template-columns: 1fr 1fr; } }
    @media (min-width: 900px) { .opcoes, .explica { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
    .chave { display: flex; align-items: center; gap: 12px; min-height: 52px; padding: 8px 12px; border: 0; border-radius: var(--raio-campo); background: none; color: var(--texto); font: inherit; text-align: left; cursor: pointer; }
    .chave:hover:not(:disabled) { background: var(--fundo); }
    .chave:disabled { cursor: not-allowed; }
    .chave b, .chave small { display: block; } .chave b { font-size: var(--t-14); font-weight: 600; } .chave small { font-size: var(--t-12); color: var(--suave); }
    .trilho { flex: none; width: 40px; height: 24px; padding: 3px; border-radius: 999px; background: var(--neutro-campo); transition: background .15s; }
    .trilho::before { content: ''; display: block; width: 18px; height: 18px; border-radius: 50%; background: #fff; transition: transform .15s; }
    [aria-checked=true] .trilho { background: var(--verde-base); } [aria-checked=true] .trilho::before { transform: translateX(16px); }
    [aria-busy=true] { opacity: .6; }`],
  template: `
  <div class="container pagina">
    <div class="cab-pg"><img src="ilustra/ponte.svg" alt="" width="200" height="160"><div><div class="kicker">{{ geral ? 'Coordenação geral' : regiao }}</div><h1>Permissões</h1></div></div>
    <p class="suave">{{ geral ? 'Libere tarefas da coordenação geral para outras pessoas. O regional pode repassar aos distritais da região dele o que você liberar aqui.' : 'Repasse aos distritais da sua região as tarefas que a coordenação geral liberou para você.' }} A pessoa vê a mudança quando abrir o site de novo.</p>
    @if (minhas.length) {
      <div class="card tinta" style="margin-bottom:16px"><dl class="explica">@for (p of minhas; track p.id) { <div><dt>{{ p.nome }}: </dt><dd>{{ p.explica }}</dd></div> }</dl></div>
    } @else { <div class="faixa">A coordenação geral ainda não liberou nenhuma tarefa para você repassar.</div> }
    @if (geral) {
      <div class="guias">@for (g of guias; track g.id) { <button type="button" [class.atual]="cargo() === g.id" [attr.aria-pressed]="cargo() === g.id" (click)="cargo.set(g.id)">{{ g.nome }}</button> }</div>
    }
    <input style="margin-bottom:12px" aria-label="Buscar pessoa" placeholder="Buscar por nome ou lugar" [ngModel]="busca()" (ngModelChange)="busca.set($event)">
    @if (erro()) { <div class="erro" role="alert">{{ erro() }}</div> }
    <div role="status">@if (ok()) { <div class="ok" style="margin-bottom:12px">{{ ok() }}</div> }</div>
    <div class="card">
      @for (x of visiveis(); track x.contato.uid) {
        <section class="linha-item" [attr.aria-label]="x.contato.nome">
          <b>{{ x.contato.nome }}</b><br><span class="pequeno suave">{{ cargos[x.contato.cargo] }}{{ lugar(x) ? ' · ' + lugar(x) : '' }}</span>
          <div class="opcoes">
            @for (p of opcoes(x); track p.id) {
              <button type="button" role="switch" class="chave" [attr.aria-checked]="!!x.itens[p.id]" [attr.aria-label]="p.nome + ' para ' + x.contato.nome" [disabled]="!!ocupado() || !posso(x, p.id)" [attr.aria-busy]="ocupado() === x.contato.uid + p.id" (click)="trocar(x, p.id, p.nome)">
                <span class="trilho" aria-hidden="true"></span><span><b>{{ p.nome }}</b>@if (x.itens[p.id]; as de) { <small>{{ origem(de) }}</small> }</span>
              </button>
            }
          </div>
        </section>
      } @empty { @if (carregando()) { <p class="suave" style="margin:14px 0">Carregando…</p> } @else if (!erro()) { <app-vazio arte="ponte">Ninguém encontrado.</app-vazio> } }
    </div>
  </div>`,
})
export class PermissoesComponent implements OnInit {
  private servico = inject(PermissoesService);
  private auth = inject(AuthService);
  private eu = this.auth.eu()!;
  readonly geral = this.auth.isGeral();
  readonly regiao = nomeRegiao(this.eu.regiao);
  readonly cargos = ROTULO_CARGO;
  readonly guias: { id: Cargo | ''; nome: string }[] = [{ id: '', nome: 'Todos' }, { id: 'regional', nome: 'Regionais' }, { id: 'distrital', nome: 'Distritais' }, { id: 'diretor', nome: 'Diretores' }];
  /** O que eu posso liberar */
  readonly minhas = PERMISSOES.filter((p) => this.auth.pode(p.id));
  pessoas = signal<PessoaPermissoes[]>([]);
  cargo = signal<Cargo | ''>('');
  busca = signal('');
  carregando = signal(true);
  ocupado = signal('');
  erro = signal('');
  ok = signal('');
  visiveis = computed(() => {
    const q = this.busca().trim().toLowerCase();
    return this.pessoas().filter((x) => (!this.cargo() || x.contato.cargo === this.cargo()) && (!q || `${x.contato.nome} ${this.lugar(x)}`.toLowerCase().includes(q)));
  });

  ngOnInit() { return this.carregar(); }
  private async carregar() {
    try { this.pessoas.set(await this.servico.listar()); } catch (e) { this.erro.set(textoErro(e)); }
    this.carregando.set(false);
  }
  lugar(x: PessoaPermissoes) { return [nomeDistrito(x.contato.distritoId), nomeRegiao(x.contato.regiao)].filter(Boolean).join(' · '); }
  /** O regional vê o que pode repassar e o que a pessoa já tem. */
  opcoes(x: PessoaPermissoes) { return PERMISSOES.filter((p) => this.auth.pode(p.id) || x.itens[p.id]); }
  posso(x: PessoaPermissoes, p: Permissao) { return this.geral || (x.itens[p] ? x.itens[p] === this.eu.uid : this.auth.pode(p)); }
  origem(uid: string) {
    if (uid === this.eu.uid) return 'Liberada por você';
    const quem = this.pessoas().find((x) => x.contato.uid === uid)?.contato.nome;
    return quem ? `Liberada por ${quem}` : 'Liberada pela coordenação geral';
  }

  async trocar(x: PessoaPermissoes, p: Permissao, nome: string) {
    const { uid, nome: pessoa } = x.contato;
    const tem = !!x.itens[p];
    const repasses = this.pessoas().filter((y) => y.itens[p] === uid).length;
    if (tem && repasses && !confirm(`Tirar “${nome}” de ${pessoa}? ${repasses === 1 ? 'Um distrital que recebeu dessa pessoa também perde.' : `${repasses} distritais que receberam dessa pessoa também perdem.`}`)) return;
    this.erro.set('');
    this.ok.set('');
    this.ocupado.set(uid + p);
    try {
      const n = tem ? await this.servico.tirar(uid, p) : (await this.servico.dar(uid, p), 0);
      this.ok.set(tem ? `“${nome}” saiu de ${pessoa}${n ? ` e de mais ${n}` : ''}.` : `“${nome}” liberada para ${pessoa}.`);
    } catch (e) { this.erro.set(textoErro(e)); }
    await this.carregar();
    this.ocupado.set('');
  }
}
