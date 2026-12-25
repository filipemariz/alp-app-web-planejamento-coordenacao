import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** Estado vazio com ilustração pernambucana (desenhos em public/ilustra). */
@Component({
  selector: 'app-vazio',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<img [src]="'ilustra/' + arte() + '.svg'" alt="" width="200" height="160"><p><ng-content /></p>`,
})
export class VazioComponent { readonly arte = input.required<string>(); }
