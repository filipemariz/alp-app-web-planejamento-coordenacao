import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { TrocarSenhaComponent } from './trocar-senha.component';

/** Quem ainda entra com o ano de nascimento ou com senha provisória só passa daqui depois de criar a própria senha. */
@Component({
  selector: 'app-nova-senha',
  standalone: true,
  imports: [TrocarSenhaComponent],
  template: `
  <main class="login-caixa" style="min-height:100dvh"><div class="card">
    <div class="kicker">Mais segurança</div>
    <h1 style="font-size:1.5rem;margin:4px 0 8px">Crie a sua senha</h1>
    <p>Ela substitui o ano de nascimento ou a senha provisória. Nos próximos acessos, use <b>{{ auth.perfil()?.username }}</b> e a senha nova.</p>
    <app-trocar-senha (feito)="router.navigateByUrl('/')" />
    <button type="button" class="btn sec bloco" style="margin-top:8px" (click)="sair()">Sair</button>
  </div></main>`,
})
export class NovaSenhaComponent {
  readonly auth = inject(AuthService);
  readonly router = inject(Router);
  async sair() { await this.auth.sair(); await this.router.navigateByUrl('/entrar'); }
}
