import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { textoErro } from '../../core/erros';
import { ExcelenteService, FiltroPostagem, Postagem } from '../../core/excelente.service';
import { REQUIREMENTS } from '../../regras/excelente';
import { PostagemComponent } from './postagem.component';
import { VazioComponent } from '../../ui/vazio.component';

@Component({
  selector: 'app-postagens',
  standalone: true,
  imports: [FormsModule, RouterLink, PostagemComponent, VazioComponent],
  template: `
  <div class="container pagina" style="max-width:720px">
    <div class="cab-pg"><img src="ilustra/sombrinha.svg" alt="" width="200" height="160"><div><div class="kicker">Coordenador Excelente</div><h1>Postagens</h1></div></div>
    <a routerLink="/excelente" class="btn peq sec" style="margin-bottom:16px">← Cartão Excelente</a>
    <div class="guias">@for (f of filtros; track f.id) { <button [class.atual]="filtro() === f.id" (click)="filtro.set(f.id); carregar()">{{ f.nome }}</button> }</div>
    <label class="campo"><span>Requisito</span><select [(ngModel)]="reqId" (ngModelChange)="carregar()"><option [ngValue]="null">Todos</option>@for (r of reqs; track r.id) { <option [ngValue]="r.id">{{ r.bonus ? 'Bônus' : 'Requisito' }} {{ r.code }} · {{ r.name }}</option> }</select></label>
    @if (erro()) { <div class="erro" role="alert">{{ erro() }}</div> }
    @for (p of posts(); track p.id) { <app-postagem [p]="p" (mudou)="carregar()" /> } @empty { @if (carregando()) { <p class="suave" style="margin:14px 0">Carregando…</p> } @else { <app-vazio arte="sombrinha">Nenhuma postagem.</app-vazio> } }
  </div>`,
})
export class PostagensComponent implements OnInit {
  private servico = inject(ExcelenteService);
  private eu = inject(AuthService).eu()!;
  readonly reqs = REQUIREMENTS;
  readonly filtros: { id: FiltroPostagem; nome: string }[] = [
    { id: 'todas', nome: 'Todas' }, ...(this.eu.regiao ? [{ id: 'minha' as const, nome: 'Minha região' }] : []), { id: 'pendentes', nome: 'Aguardando visto' }, { id: 'validadas', nome: 'Com visto' },
  ];
  filtro = signal<FiltroPostagem>(inject(ActivatedRoute).snapshot.queryParamMap.get('filtro') === 'pendentes' ? 'pendentes' : 'todas');
  posts = signal<Postagem[]>([]);
  carregando = signal(true);
  erro = signal('');
  reqId: number | null = null;
  private pedido = 0;

  ngOnInit() { return this.carregar(); }
  async carregar() {
    const n = ++this.pedido;
    this.carregando.set(true);
    this.erro.set('');
    try {
      const l = await this.servico.postagens(this.filtro(), this.reqId);
      if (n === this.pedido) this.posts.set(l);
    } catch (e) { if (n === this.pedido) { this.posts.set([]); this.erro.set(textoErro(e)); } }
    if (n === this.pedido) this.carregando.set(false);
  }
}
