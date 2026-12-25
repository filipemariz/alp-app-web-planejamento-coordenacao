import { ChangeDetectionStrategy, Component, computed, effect, inject, input } from '@angular/core';
import { FotoPerfilService } from '../core/foto-perfil.service';

/** Foto de perfil ou, sem ela, a inicial do nome. Vai dentro de um círculo .avatar; é decorativa, porque o nome está ao lado. */
@Component({
  selector: 'app-foto',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: [`:host { display: contents; } img { display: block; width: 100%; height: 100%; border-radius: 50%; object-fit: cover; }`],
  template: `@if (url(); as u) { <img [src]="u" alt=""> } @else { {{ letra() }} }`,
})
export class FotoComponent {
  private servico = inject(FotoPerfilService);
  readonly uid = input.required<string>();
  readonly nome = input.required<string>();
  readonly url = computed(() => this.servico.url(this.uid()));
  readonly letra = computed(() => (this.nome().trim().charAt(0) || '?').toUpperCase());
  constructor() { effect(() => { this.servico.pedir(this.uid()); }); }
}
