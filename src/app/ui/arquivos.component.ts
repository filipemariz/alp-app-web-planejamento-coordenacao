import { Component, ElementRef, OnDestroy, OnInit, computed, inject, input, signal } from '@angular/core';
import { tamanhoLegivel } from '../core/anexos.service';
import { ArquivosService, ehImagem } from '../core/arquivos.service';
import { fichasCertas } from '../core/esquemas/dados';
import { textoErro } from '../core/erros';
import { Arquivo } from '../core/models';
import { IcoComponent } from './ico.component';

/** Arquivos de uma mensagem: as imagens aparecem; PDF, Word e Excel são baixados com um toque. */
@Component({
  selector: 'app-arquivos',
  standalone: true,
  imports: [IcoComponent],
  styles: [`
    :host { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 6px; }
    .item { display: flex; flex-direction: column; align-items: flex-start; max-width: 100%; }
    .foto { display: block; padding: 0; border: 1px solid var(--linha); border-radius: var(--raio-card); overflow: hidden; background: var(--fundo); cursor: zoom-in; }
    /* Tamanho fixo: a conversa não pula quando a imagem chega. */
    .foto img, .vaga { display: grid; place-items: center; width: 230px; height: 230px; max-width: 100%; padding: 8px; border-radius: 0; font-size: var(--t-14); } .foto img { padding: 0; object-fit: cover; }
    .doc { display: flex; align-items: center; gap: 10px; width: 270px; max-width: 100%; min-height: 56px; padding: 8px 12px 8px 8px; border: 1px solid var(--linha); border-radius: var(--raio-card); background: #fff; font: inherit; font-size: var(--t-14); line-height: 1.3; color: var(--texto); text-align: left; cursor: pointer; }
    .doc:hover { border-color: var(--azul-base); }
    .sigla { flex: none; display: grid; place-items: center; width: 40px; height: 40px; border-radius: 6px; background: var(--c); color: #fff; font: 800 .68rem/1 var(--fonte-titulo); }
    .doc .txt { min-width: 0; } .doc b { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 600; }
    .apagar { min-height: 28px; padding: 0 4px; border: 0; background: none; color: var(--suave); font: 500 var(--t-12)/1.2 var(--fonte-corpo); cursor: pointer; } .apagar:hover { text-decoration: underline; }
    .grande { position: fixed; inset: 0; z-index: 90; display: flex; flex-direction: column; background: rgba(8, 15, 35, .92); }
    .grande .alto { display: flex; align-items: center; gap: 8px; padding: 10px 12px; color: #fff; } .grande .alto span { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .grande img { flex: 1; min-height: 0; width: 100%; padding: 0 12px 12px; object-fit: contain; }
    .falhou { margin: 0; font-size: var(--t-12); color: var(--vermelho-escuro); }`],
  template: `
  @for (a of fichas(); track a.id) {
    <div class="item">
      @if (servico.apagados().has(a.id)) { <p class="pequeno suave" style="margin:0">“{{ a.nome }}” foi apagado.</p> }
      @else {
        @if (imagem(a)) {
          <button type="button" class="foto" [attr.aria-label]="'Ampliar ' + a.nome" (click)="ampliar(a)">@if (urls()[a.id]; as u) { <img [src]="u" [alt]="a.nome"> } @else if (falhas().has(a.id)) { <span class="vaga">Imagem não carregou. Toque para tentar.</span> } @else { <span class="esqueleto vaga"></span> }</button>
        } @else {
          <button type="button" class="doc" [attr.aria-label]="'Baixar ' + a.nome" [disabled]="ocupado() === a.id" (click)="baixar(a)"><span class="sigla" aria-hidden="true" [style.--c]="cor(a)">{{ ext(a) }}</span><span class="txt"><b>{{ a.nome }}</b><span class="suave">{{ ocupado() === a.id ? 'Baixando…' : tamanho(a.tamanho) + ' · Baixar' }}</span></span></button>
        }
        @if (meus()) {
          @if (confirmando() === a.id) { <span class="pequeno">Apagar para todos? <button type="button" class="apagar" (click)="apagar(a)"><b>Sim, apagar</b></button><button type="button" class="apagar" (click)="confirmando.set('')">Não</button></span> }
          @else { <button type="button" class="apagar" [attr.aria-label]="'Apagar ' + a.nome" (click)="confirmando.set(a.id)">Apagar arquivo</button> }
        }
      }
    </div>
  }
  @if (erro()) { <p class="falhou" role="alert">{{ erro() }}</p> }
  @if (aberta(); as a) {
    <div class="grande" role="dialog" aria-modal="true" [attr.aria-label]="a.nome" (click)="aberta.set(null)" (keydown.escape)="aberta.set(null)">
      <div class="alto" (click)="$event.stopPropagation()"><span>{{ a.nome }}</span><button type="button" class="btn peq sec" (click)="baixar(a)">Baixar</button><button type="button" class="btn peq sec" (click)="aberta.set(null)">Fechar</button></div>
      <img [src]="urls()[a.id]" [alt]="a.nome">
    </div>
  }`,
})
export class ArquivosComponent implements OnInit, OnDestroy {
  readonly servico = inject(ArquivosService);
  private el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  readonly lista = input.required<Arquivo[]>();
  fichas = computed(() => fichasCertas(this.lista()));
  /** Enviados por mim: posso apagar */
  readonly meus = input(false);
  readonly tamanho = tamanhoLegivel;
  readonly imagem = ehImagem;
  urls = signal<Record<string, string>>({});
  falhas = signal<ReadonlySet<string>>(new Set());
  aberta = signal<Arquivo | null>(null);
  confirmando = signal('');
  ocupado = signal('');
  erro = signal('');
  private olho?: IntersectionObserver;

  /** Cada imagem é uma leitura da cota: só baixa quando aparece. */
  ngOnInit() {
    if (!this.fichas().some(ehImagem)) return;
    this.olho = new IntersectionObserver((v) => {
      if (!v.some((x) => x.isIntersecting)) return;
      this.olho?.disconnect();
      this.fichas().filter(ehImagem).forEach((a) => this.carregar(a));
    }, { rootMargin: '200px' });
    this.olho.observe(this.el);
  }
  ngOnDestroy() { this.olho?.disconnect(); }

  private async carregar(a: Arquivo) {
    try { const u = await this.servico.url(a); this.urls.update((m) => ({ ...m, [a.id]: u })); }
    catch (e) { console.error('Imagem não carregada.', e); this.falhas.update((s) => new Set([...s, a.id])); }
  }
  ampliar(a: Arquivo) {
    if (this.urls()[a.id]) this.aberta.set(a);
    else if (this.falhas().has(a.id)) { this.falhas.update((s) => new Set([...s].filter((x) => x !== a.id))); this.carregar(a); }
  }
  ext(a: Arquivo) { return a.nome.split('.').pop()!.toUpperCase().slice(0, 4); }
  cor(a: Arquivo) { const e = this.ext(a); return e === 'PDF' ? '#C83232' : e.startsWith('XLS') ? '#2E7D4B' : '#2E77C4'; }
  async baixar(a: Arquivo) {
    this.erro.set('');
    this.ocupado.set(a.id);
    try { await this.servico.salvar(a); } catch (e) { if (!this.servico.apagados().has(a.id)) this.erro.set(textoErro(e)); }
    this.ocupado.set('');
  }
  async apagar(a: Arquivo) {
    this.erro.set('');
    this.confirmando.set('');
    try { await this.servico.apagar(a); } catch (e) { this.erro.set(textoErro(e)); }
  }
}
