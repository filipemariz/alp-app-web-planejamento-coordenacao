import { Component, input, model, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

/** Campo de senha com botão para mostrar o que foi digitado. */
@Component({
  selector: 'app-campo-senha',
  standalone: true,
  imports: [FormsModule],
  styles: [`
    .junto { position: relative; display: block; } input { padding-right: 88px; }
    button { position: absolute; right: 4px; top: 50%; transform: translateY(-50%); min-height: 40px; padding: 0 10px; border: 0; border-radius: 6px; background: none; color: var(--azul-base); font: 600 var(--t-14)/1 var(--fonte-corpo); cursor: pointer; }`],
  template: `
  <label class="campo"><span>{{ rotulo() }}</span>
    <span class="junto"><input [type]="ver() ? 'text' : 'password'" [(ngModel)]="valor" maxlength="100" autocapitalize="none" spellcheck="false" [attr.autocomplete]="nova() ? 'new-password' : 'current-password'" (keyup.enter)="enter.emit()">
      <button type="button" [attr.aria-label]="ver() ? 'Esconder senha' : 'Mostrar senha'" (click)="ver.set(!ver()); $event.preventDefault()">{{ ver() ? 'Esconder' : 'Mostrar' }}</button></span></label>`,
})
export class CampoSenhaComponent {
  readonly rotulo = input('Senha');
  readonly nova = input(false);
  readonly valor = model('');
  readonly enter = output<void>();
  ver = signal(false);
}
