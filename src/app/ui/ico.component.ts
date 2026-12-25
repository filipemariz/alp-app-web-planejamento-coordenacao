import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** Ícone de linha do design system (desenhos em public/icones.svg). É decorativo: o texto ao lado dá o significado. */
@Component({
  selector: 'app-ico',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<svg aria-hidden="true" focusable="false"><use [attr.href]="folha() + '.svg#' + nome()" /></svg>`,
})
export class IcoComponent {
  readonly nome = input.required<string>();
  /** Arquivo de desenhos em public/, sem a extensão */
  readonly folha = input('icones');
}
