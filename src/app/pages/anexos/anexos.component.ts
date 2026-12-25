import { Component, OnInit, inject, input, signal } from '@angular/core';
import { ACEITA, AnexosService, ErroAnexo, tamanhoLegivel } from '../../core/anexos.service';
import { Anexo } from '../../core/models';
import { IcoComponent } from '../../ui/ico.component';

/** Fotos e arquivos. Sem `ref`, lista tudo do coordenador (visão do administrador). */
@Component({
  selector: 'app-anexos',
  standalone: true,
  imports: [IcoComponent],
  template: `
  @if (erro()) { <div class="erro" role="alert">{{ erro() }}</div> }
  @for (a of lista(); track a.id) {
    <div style="display:flex;gap:10px;align-items:center;padding:8px 0;border-bottom:1px solid #D6DEE4">
      <app-ico [nome]="a.tipo.startsWith('image/') ? 'image' : 'file-text'" />
      <div style="flex:1;min-width:0">
        <div style="overflow-wrap:anywhere"><b>{{ a.nome }}</b></div>
        <span class="pequeno suave">{{ tamanho(a.tamanho) }}@if (!ref()) { · {{ a.origem }} }</span>
      </div>
      <button type="button" class="btn peq sec" [disabled]="ocupado()" (click)="baixar(a)">Baixar</button>
      @if (editavel()) { <button type="button" class="btn peq perigo" [disabled]="ocupado()" (click)="excluir(a)" [attr.aria-label]="'Excluir ' + a.nome">✕</button> }
    </div>
  } @empty {
    @if (!ocupado()) { <p class="pequeno suave">Nenhum arquivo enviado.</p> }
  }
  @if (editavel()) {
    <input #campo type="file" multiple hidden [accept]="aceita" (change)="enviar(campo)">
    <button type="button" class="btn peq sec" style="margin-top:10px" [disabled]="ocupado()" (click)="campo.click()">
      <app-ico nome="paperclip" />{{ ocupado() ? 'Aguarde…' : 'Enviar foto ou arquivo' }}
    </button>
    <p class="pequeno suave" style="margin:6px 0 0">Foto, PDF, Word, Excel ou PowerPoint, até 5 MB cada.</p>
  }`,
})
export class AnexosComponent implements OnInit {
  private anexos = inject(AnexosService);
  readonly uid = input.required<string>();
  readonly ref = input<string>();
  readonly origem = input('');
  readonly editavel = input(true);

  readonly aceita = ACEITA;
  readonly tamanho = tamanhoLegivel;
  lista = signal<Anexo[]>([]);
  ocupado = signal(true);
  erro = signal('');

  async ngOnInit() {
    await this.executar(async () => undefined, 'Não foi possível carregar os arquivos.');
  }

  async enviar(campo: HTMLInputElement) {
    const arquivos = Array.from(campo.files ?? []);
    campo.value = '';
    if (!arquivos.length) return;
    await this.executar(async () => {
      for (const f of arquivos) await this.anexos.enviar(f, this.uid(), this.ref()!, this.origem());
    }, 'Não foi possível enviar. Verifique a internet e tente de novo.');
  }

  async excluir(a: Anexo) {
    if (!confirm(`Excluir “${a.nome}”?`)) return;
    await this.executar(() => this.anexos.excluir(a), 'Não foi possível excluir. Tente de novo.');
  }

  async baixar(a: Anexo) {
    await this.executar(async () => {
      const url = URL.createObjectURL(await this.anexos.baixar(a));
      const link = document.createElement('a');
      link.href = url;
      link.download = a.nome;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    }, 'Não foi possível baixar. Verifique a internet e tente de novo.');
  }

  /** Roda a ação e atualiza a lista mesmo se ela falhar no meio (ex.: 2 de 3 arquivos enviados). */
  private async executar(acao: () => Promise<unknown>, mensagem: string) {
    this.ocupado.set(true);
    this.erro.set('');
    try {
      await acao();
    } catch (e) {
      this.erro.set(e instanceof ErroAnexo ? e.message : mensagem);
    }
    try {
      this.lista.set(await this.anexos.listar(this.uid(), this.ref()));
    } catch {
      if (!this.erro()) this.erro.set('Não foi possível carregar os arquivos.');
    }
    this.ocupado.set(false);
  }
}
