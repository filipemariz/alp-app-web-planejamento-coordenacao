import { Component, inject, input, output, signal } from '@angular/core';
import { AuthService, REGRA_SENHA } from '../../core/auth.service';
import { problema } from '../../core/esquemas/base';
import { trocaSenhaForm } from '../../core/esquemas/formularios';
import { CampoSenhaComponent } from '../../ui/campo-senha.component';

/** Formulário de senha nova. Usado na troca obrigatória e em Meu perfil. */
@Component({
  selector: 'app-trocar-senha',
  standalone: true,
  imports: [CampoSenhaComponent],
  template: `
  <form (submit)="$event.preventDefault(); salvar()">
    @if (pedir() || pedirAtual()) { <app-campo-senha rotulo="Senha atual" [(valor)]="atual" /> }
    <app-campo-senha rotulo="Senha nova" [nova]="true" [(valor)]="senha" />
    <app-campo-senha rotulo="Repita a senha nova" [nova]="true" [(valor)]="repetida" />
    <p class="pequeno suave">{{ regra }}</p>
    @if (erro()) { <div class="erro" role="alert">{{ erro() }}</div> }
    <button class="btn bloco" [disabled]="ocupado()">{{ ocupado() ? 'Aguarde…' : 'Salvar senha' }}</button>
  </form>`,
})
export class TrocarSenhaComponent {
  private auth = inject(AuthService);
  readonly pedirAtual = input(false);
  readonly feito = output<void>();
  readonly regra = REGRA_SENHA;
  /** O Firebase exige a senha atual quando o login já é antigo. */
  pedir = signal(false);
  ocupado = signal(false);
  erro = signal('');
  atual = '';
  senha = '';
  repetida = '';

  async salvar() {
    if (this.ocupado()) return;
    this.erro.set('');
    const e = problema(trocaSenhaForm, { username: this.auth.perfil()?.username ?? '', senha: this.senha, repetida: this.repetida, pedirAtual: this.pedir() || this.pedirAtual(), atual: this.atual });
    if (e) { this.erro.set(e); return; }
    this.ocupado.set(true);
    try {
      await this.auth.trocarSenha(this.senha, this.atual);
      this.atual = this.senha = this.repetida = '';
      this.feito.emit();
    } catch (x) {
      const m = x as Error & { code?: string };
      if (m.code === 'auth/requires-recent-login') this.pedir.set(true);
      this.erro.set(m.message);
    }
    this.ocupado.set(false);
  }
}
