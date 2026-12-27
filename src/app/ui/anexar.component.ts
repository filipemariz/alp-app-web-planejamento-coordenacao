import { Component, ElementRef, model, output, viewChild } from '@angular/core';
import { tamanhoLegivel } from '../core/anexos.service';
import { ACEITA_ARQUIVO, conferirArquivos } from '../core/arquivos.service';
import { textoErro } from '../core/erros';
import { IcoComponent } from './ico.component';

/** Arquivos escolhidos e ainda não enviados. Quem usa abre a janela com abrir() e recebe os erros em (falhou). */
@Component({
  selector: 'app-anexar',
  standalone: true,
  imports: [IcoComponent],
  styles: [`
    :host { display: block; }
    ul { display: flex; flex-wrap: wrap; gap: 6px; list-style: none; margin: 0; padding: 6px 0; }
    li { display: inline-flex; align-items: center; max-width: 100%; border-radius: var(--raio-card); background: var(--azul-claro); color: var(--azul-escuro); font-size: var(--t-14); padding-left: 10px; }
    li span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    button { flex: none; display: grid; place-items: center; width: 36px; height: 36px; border: 0; border-radius: 50%; background: none; color: inherit; cursor: pointer; } button:hover { background: #C6D6F1; } button app-ico { margin: 0; }`],
  template: `
  <input #campo type="file" multiple hidden [accept]="aceita" (change)="escolher()">
  @if (arquivos().length) { <ul aria-label="Arquivos para enviar">@for (f of arquivos(); track f) { <li><span>{{ f.name }} · {{ tamanho(f.size) }}</span><button type="button" [attr.aria-label]="'Tirar ' + f.name" (click)="tirar(f)"><app-ico nome="x" /></button></li> }</ul> }`,
})
export class AnexarComponent {
  private campo = viewChild.required<ElementRef<HTMLInputElement>>('campo');
  readonly arquivos = model<File[]>([]);
  readonly falhou = output<string>();
  readonly aceita = ACEITA_ARQUIVO;
  readonly tamanho = tamanhoLegivel;
  abrir() { this.campo().nativeElement.click(); }
  escolher() {
    const i = this.campo().nativeElement;
    this.juntar(Array.from(i.files ?? []));
    i.value = '';
  }
  juntar(novos: File[]) {
    if (!novos.length) return;
    try { conferirArquivos(novos, this.arquivos().length); this.arquivos.update((l) => [...l, ...novos]); this.falhou.emit(''); } catch (e) { this.falhou.emit(textoErro(e)); }
  }
  /** Imagem colada (Ctrl+V). Texto colado segue normal. */
  colar(e: ClipboardEvent) { const f = Array.from(e.clipboardData?.files ?? []); if (f.length) { e.preventDefault(); this.juntar(f); } }
  soltar(e: DragEvent) { const f = Array.from(e.dataTransfer?.files ?? []); if (f.length) { e.preventDefault(); this.juntar(f); } }
  tirar(f: File) { this.arquivos.update((l) => l.filter((x) => x !== f)); }
}
