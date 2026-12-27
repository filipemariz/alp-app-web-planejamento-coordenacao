import { Component, inject, signal } from '@angular/core';
import { AuthService } from '../../core/auth.service';
import { textoErro } from '../../core/erros';
import { ROTULO_CARGO } from '../../core/escopo';
import { FotoPerfilService } from '../../core/foto-perfil.service';
import { FotoComponent } from '../../ui/foto.component';
import { IcoComponent } from '../../ui/ico.component';
import { TrocarSenhaComponent } from '../senha/trocar-senha.component';

/** Meu perfil: a pessoa põe, troca ou remove a própria foto. */
@Component({
  selector: 'app-perfil',
  standalone: true,
  imports: [FotoComponent, IcoComponent, TrocarSenhaComponent],
  styles: [`
    .card { max-width: 480px; margin: 0 auto; padding: 28px 20px; text-align: center; }
    .avatar { display: grid; place-items: center; width: 160px; height: 160px; margin: 0 auto 18px; border: 4px solid #fff; border-radius: 50%; background: var(--azul-base); color: #fff; font: 800 4rem/1 var(--fonte-titulo); box-shadow: 0 0 0 4px var(--ouro-base); }
    .senha { margin-top: 16px; padding: 20px; text-align: left; } .senha summary { min-height: 32px; font-weight: 600; cursor: pointer; } .senha[open] summary { margin-bottom: 14px; }
    .acoes-linha { justify-content: center; margin: 18px 0 12px; }`],
  template: `
  <div class="container pagina">
    <div class="cab-pg"><h1>Meu perfil</h1></div>
    <div class="card">
      <div class="avatar" aria-hidden="true"><app-foto [uid]="eu.uid" [nome]="eu.nome" /></div>
      <h2 style="margin-bottom:4px">{{ eu.nome }}</h2>
      <p class="suave" style="margin:0">{{ cargo }} · {{ perfil.distrito }}<br>&#64;{{ perfil.username }}</p>
      <input #campo type="file" hidden accept="image/*" (change)="escolher(campo)">
      <div class="acoes-linha">
        <button type="button" class="btn" [disabled]="ocupado()" [attr.aria-busy]="ocupado()" (click)="campo.click()"><app-ico nome="camera" />{{ servico.url(eu.uid) ? 'Trocar foto' : 'Escolher foto' }}</button>
        @if (servico.url(eu.uid)) { <button type="button" class="btn perigo" [disabled]="ocupado()" (click)="remover()">Remover foto</button> }
      </div>
      @if (erro()) { <div class="erro" role="alert">{{ erro() }}</div> }
      @if (ok()) { <div class="ok" role="status" style="margin-bottom:12px">{{ ok() }}</div> }
      <p class="pequeno suave" style="margin:0">A foto é cortada em um círculo, pelo centro. Todos com acesso ao site veem.</p>
    </div>
    <details class="card senha" #senha><summary>Trocar senha</summary>
      <app-trocar-senha [pedirAtual]="true" (feito)="senha.open = false; ok.set('Senha trocada.')" />
    </details>
  </div>`,
})
export class PerfilComponent {
  private auth = inject(AuthService);
  readonly servico = inject(FotoPerfilService);
  readonly eu = this.auth.eu()!;
  readonly perfil = this.auth.perfil()!;
  readonly cargo = ROTULO_CARGO[this.eu.cargo];
  ocupado = signal(false);
  erro = signal('');
  ok = signal('');

  escolher(campo: HTMLInputElement) {
    const f = campo.files?.[0];
    campo.value = '';
    if (f) this.executar(() => this.servico.salvar(f), 'Foto salva.');
  }
  remover() { return this.executar(() => this.servico.remover(this.eu.uid), 'Foto removida.'); }
  private async executar(fn: () => Promise<void>, feito: string) {
    if (this.ocupado()) return;
    this.erro.set('');
    this.ok.set('');
    this.ocupado.set(true);
    try { await fn(); this.ok.set(feito); } catch (e) { this.erro.set(textoErro(e)); }
    this.ocupado.set(false);
  }
}
