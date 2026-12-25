import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { REGIOES, TipoCoordenador, VAGAS } from '../../data/regioes';

@Component({
  selector: 'app-entrar',
  standalone: true,
  imports: [FormsModule],
  template: `
  <div class="login-pg">
    <div class="login-arte">
      <div class="login-texto">
        <img class="emblema" src="emblema.webp" alt="Associação Leste Pernambucana" width="1052" height="670">
        <div class="kicker" style="color:var(--amarelo)">Ministério dos Desbravadores</div>
        <h1>Planejamento Estratégico <span>2027</span></h1>
        <p class="verso">“Confia ao Senhor as tuas obras, e os teus desígnios serão estabelecidos.” <b>Pv 16:3</b></p>
      </div>
    </div>

    <div class="login-caixa">
      <div class="card">
        <div class="abas">
          <button [class.atual]="modo() === 'entrar'" (click)="trocar('entrar')">Entrar</button>
          <button [class.atual]="modo() === 'cadastro'" (click)="trocar('cadastro')">Primeiro acesso</button>
        </div>

        @if (erro()) { <div class="erro">{{ erro() }}</div> }

        @if (modo() === 'cadastro') {
          <label class="campo"><span>Seu nome</span>
            <input [(ngModel)]="nome" autocomplete="name" placeholder="Ex.: Maria da Silva"></label>
          <label class="campo"><span>Você é coordenador(a)…</span>
            <select [ngModel]="tipo()" (ngModelChange)="escolherTipo($event)">
              <option value="" disabled>Selecione</option>
              <option value="distrital">Distrital</option>
              <option value="regional">Regional</option>
            </select></label>
          @if (tipo()) {
            <label class="campo"><span>{{ tipo() === 'regional' ? 'Sua região' : 'Seu distrito' }}</span>
              <select [ngModel]="vagaId()" (ngModelChange)="vagaId.set($event)" [disabled]="!ocupadas()">
                <option value="" disabled>{{ ocupadas() ? 'Selecione' : 'Carregando…' }}</option>
                @if (tipo() === 'regional') {
                  @for (v of opcoes(); track v.id) {
                    <option [value]="v.id" [disabled]="ocupada(v.id)">{{ v.rotulo }}{{ ocupada(v.id) ? ' (já escolhida)' : '' }}</option>
                  }
                } @else {
                  @for (r of regioes; track r.numero) {
                    <optgroup [label]="'Região ' + r.numero">
                      @for (v of opcoes(); track v.id) {
                        @if (v.regiao === r.numero) {
                          <option [value]="v.id" [disabled]="ocupada(v.id)">{{ v.rotulo }}{{ ocupada(v.id) ? ' (já escolhido)' : '' }}</option>
                        }
                      }
                    </optgroup>
                  }
                }
              </select></label>
          }
        }

        <label class="campo"><span>Nome de usuário</span>
          <input [(ngModel)]="username" autocomplete="username" autocapitalize="none" placeholder="Ex.: maria.silva"></label>
        <label class="campo"><span>Ano de nascimento</span>
          <input [(ngModel)]="ano" inputmode="numeric" maxlength="4" autocomplete="off" placeholder="Ex.: 1985" (keyup.enter)="enviar()"></label>

        <button class="btn bloco" [disabled]="carregando()" (click)="enviar()">
          {{ carregando() ? 'Aguarde…' : (modo() === 'entrar' ? 'Entrar' : 'Criar meu acesso') }}
        </button>

        <p class="pequeno suave centro" style="margin-top:14px">
          @if (modo() === 'entrar') { Ainda não tem acesso? Toque em <b>Primeiro acesso</b>. }
          @else { Guarde seu nome de usuário: ele e o ano de nascimento serão pedidos sempre que entrar. }
        </p>
      </div>
    </div>
  </div>`,
})
export class EntrarComponent {
  private auth = inject(AuthService);
  private router = inject(Router);

  modo = signal<'entrar' | 'cadastro'>('entrar');
  carregando = signal(false);
  erro = signal('');

  username = '';
  ano = '';
  nome = '';
  readonly regioes = REGIOES;
  tipo = signal<TipoCoordenador | ''>('');
  vagaId = signal('');
  /** null enquanto a lista não foi carregada */
  ocupadas = signal<Set<string> | null>(null);
  opcoes = computed(() => VAGAS.filter((v) => v.tipo === this.tipo()));

  ocupada(id: string) { return this.ocupadas()?.has(id) ?? false; }

  escolherTipo(t: TipoCoordenador) {
    this.tipo.set(t);
    this.vagaId.set('');
    if (!this.ocupadas()) this.carregarVagas();
  }

  private async carregarVagas() {
    try {
      this.ocupadas.set(await this.auth.vagasOcupadas());
      if (this.ocupada(this.vagaId())) this.vagaId.set('');
    } catch (e) {
      console.error('Não foi possível carregar as vagas.', e);
      this.erro.set('Não foi possível carregar os distritos e regiões. Verifique a internet e toque em Primeiro acesso de novo.');
    }
  }

  trocar(m: 'entrar' | 'cadastro') {
    this.modo.set(m);
    this.erro.set('');
    if (m === 'cadastro') this.carregarVagas();
  }

  async enviar() {
    this.erro.set('');
    const eUser = AuthService.validarUsuario(this.username);
    const eAno = AuthService.validarAno(this.ano.trim());
    if (eUser) { this.erro.set(eUser); return; }
    if (eAno) { this.erro.set(eAno); return; }
    const vaga = VAGAS.find((v) => v.id === this.vagaId());
    if (this.modo() === 'cadastro') {
      if (this.nome.trim().length < 3) { this.erro.set('Informe seu nome.'); return; }
      if (!this.tipo()) { this.erro.set('Informe se você é coordenador(a) distrital ou regional.'); return; }
      if (!vaga) { this.erro.set(this.tipo() === 'regional' ? 'Escolha a sua região.' : 'Escolha o seu distrito.'); return; }
    }
    this.carregando.set(true);
    try {
      if (this.modo() === 'entrar') {
        await this.auth.entrar(this.username, this.ano.trim());
      } else {
        await this.auth.cadastrar({ username: this.username, ano: this.ano.trim(), nome: this.nome, vaga: vaga! });
      }
      await this.router.navigateByUrl('/');
    } catch (e: any) {
      this.erro.set(e?.message ?? 'Erro inesperado.');
      if (this.modo() === 'cadastro') await this.carregarVagas();
    } finally {
      this.carregando.set(false);
    }
  }
}
