import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AuthService } from '../../core/auth.service';
import { ContatosService } from '../../core/contatos.service';
import { textoErro } from '../../core/erros';
import { ROTULO_CARGO } from '../../core/escopo';
import { Clube, Contato } from '../../core/models';
import { UsuariosService } from '../../core/usuarios.service';
import { REGIOES, VAGAS } from '../../data/regioes';
import { MapaComponent } from './mapa.component';
import { IcoComponent } from '../../ui/ico.component';

@Component({
  selector: 'app-estrutura',
  standalone: true,
  imports: [FormsModule, MapaComponent, IcoComponent],
  template: `
  <div class="container pagina" style="padding-bottom:0">
    <div class="cab-pg" style="margin-bottom:0"><img src="ilustra/capivara.svg" alt="" width="200" height="160"><div><div class="kicker">{{ rotulo }}</div><h1>Estrutura do campo</h1></div></div>
    @if (erro()) { <div class="erro" role="alert" style="margin:12px 0">{{ erro() }}</div> }
    @if (ok()) { <div class="ok" role="status" style="margin:12px 0">{{ ok() }}</div> }
  </div>
  @if (comMapa) { <app-mapa [clubes]="clubes()" /> }
  <div class="container pagina">
    <div class="card" id="novo-clube" style="margin:0 0 20px;scroll-margin-top:70px"><h3>+ Novo clube</h3>
      <div class="grid g3" style="align-items:end">
        <label class="campo" style="margin:0"><span>Nome do clube</span><input maxlength="80" [(ngModel)]="nome"></label>
        <label class="campo" style="margin:0"><span>Distrito</span><select [(ngModel)]="distrito"><option value="">Escolha…</option>@for (d of distritos; track d.id) { <option [value]="d.id">{{ d.rotulo }} · Região {{ d.regiao }}</option> }</select></label>
        <button class="btn" [disabled]="ocupado()" (click)="adicionar()">Adicionar</button>
      </div>
    </div>
    <div class="grid g3">
      @for (r of regioes(); track r.id) {
        <div class="card topo" style="--c:var(--azul)"><h3 style="margin:0">{{ r.nome }}</h3><p class="pequeno suave" style="margin:2px 0 8px">@if (r.quem) { <app-ico nome="user" /> }{{ r.quem || 'Sem regional' }}</p>
          @for (d of r.distritos; track d.id) {
            <div class="linha-item"><b class="pequeno">{{ d.nome }}</b>&ngsp;<span class="pequeno suave">· {{ d.quem || 'sem distrital' }}</span>
              @for (c of d.clubes; track c.id) { <div class="acoes-linha pequeno" style="gap:6px;margin-top:4px"><span style="flex:1"><app-ico nome="tent" />{{ c.nome }}</span><button class="btn peq sec" style="min-height:28px;padding:2px 10px" (click)="renomear(c)">Renomear</button></div> }
            </div>
          }
        </div>
      }
    </div>
  </div>
  @if (editando; as c) {
    <div class="modal-fundo"><div class="modal" role="dialog" aria-modal="true" aria-label="Renomear clube"><h2>Renomear clube</h2>
      <label class="campo"><span>Nome</span><input maxlength="80" [(ngModel)]="novoNome"></label>
      <div class="acoes-linha" style="justify-content:flex-end"><button class="btn sec" (click)="editando = null">Cancelar</button><button class="btn" [disabled]="ocupado()" (click)="salvarNome(c)">Salvar</button></div></div></div>
  }`,
})
export class EstruturaComponent implements OnInit {
  private contatos = inject(ContatosService);
  private servico = inject(UsuariosService);
  private auth = inject(AuthService);
  private eu = this.auth.eu()!;
  /** O diretor não tem mapa do campo. */
  readonly comMapa = this.eu.cargo !== 'diretor';
  readonly rotulo = ROTULO_CARGO[this.eu.cargo];
  /** Quem recebeu a permissão só mexe na própria região ou no próprio distrito (igual ao firestore.rules). */
  readonly distritos = VAGAS.filter((v) => v.tipo === 'distrital' && (this.auth.isGeral() || (this.eu.cargo === 'regional' ? `regiao-${v.regiao}` === this.eu.regiao : v.id === this.eu.distritoId)));
  clubes = signal<Clube[]>([]);
  pessoas = signal<Contato[]>([]);
  erro = signal('');
  ok = signal('');
  ocupado = signal(false);
  nome = '';
  distrito = '';
  /** "Cadastrar clube", no painel do mapa, já traz o distrito e desce até o formulário. */
  private router = inject(Router);
  private pronto = false;
  private rota = inject(ActivatedRoute).queryParamMap.pipe(takeUntilDestroyed()).subscribe((q) => {
    const d = q.get('distrito');
    if (!d || !this.distritos.some((x) => x.id === d)) return;
    this.distrito = d;
    // Limpa o endereço, para o mesmo botão funcionar de novo.
    this.router.navigate([], { queryParams: {}, replaceUrl: true }).then(() => { if (this.pronto) this.descer(); else this.irAoFormulario = true; });
  });
  novoNome = '';
  editando: Clube | null = null;
  regioes = computed(() => {
    const quem = (cargo: string, campo: 'regiao' | 'distritoId', id: string) => this.pessoas().find((p) => p.ativo && p.cargo === cargo && p[campo] === id)?.nome ?? '';
    return REGIOES.filter(({ numero }) => this.distritos.some((d) => d.regiao === numero)).map(({ numero }) => ({
      id: `regiao-${numero}`, nome: `Região ${numero}`, quem: quem('regional', 'regiao', `regiao-${numero}`),
      distritos: this.distritos.filter((d) => d.regiao === numero).map((d) => ({ id: d.id, nome: d.rotulo, quem: quem('distrital', 'distritoId', d.id), clubes: this.clubes().filter((c) => c.distritoId === d.id) })),
    }));
  });
  private irAoFormulario = false;
  private descer() { setTimeout(() => { const f = document.getElementById('novo-clube'); f?.scrollIntoView({ block: 'start' }); f?.querySelector('input')?.focus({ preventScroll: true }); }); }
  async ngOnInit() { await this.carregar(); this.pronto = true; if (this.irAoFormulario) this.descer(); }
  private async carregar() {
    try {
      const [c, p] = await Promise.all([this.contatos.clubes(), this.contatos.listar()]);
      this.clubes.set(c);
      this.pessoas.set(p);
    } catch (e) { this.erro.set(textoErro(e)); }
  }
  async adicionar() { if (await this.executar(() => this.servico.salvarClube(this.nome, this.distrito), 'Clube adicionado.')) this.nome = ''; }
  renomear(c: Clube) { this.editando = c; this.novoNome = c.nome; }
  async salvarNome(c: Clube) { if (await this.executar(() => this.servico.salvarClube(this.novoNome, c.distritoId, c.id), 'Clube renomeado.')) this.editando = null; }
  private async executar(fn: () => Promise<void>, msg: string) {
    this.erro.set('');
    this.ok.set('');
    this.ocupado.set(true);
    let certo = true;
    try { await fn(); this.ok.set(msg); await this.carregar(); } catch (e) { certo = false; this.erro.set(textoErro(e)); }
    this.ocupado.set(false);
    return certo;
  }
}
