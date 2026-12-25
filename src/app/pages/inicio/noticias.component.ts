import { Component, HostListener, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../../core/auth.service';
import { textoErro } from '../../core/erros';
import { quando } from '../../core/eventos.service';
import { ExcelenteService } from '../../core/excelente.service';
import { Noticia, NoticiasService } from '../../core/noticias.service';
import { dayKey } from '../../regras/datas';
import { IcoComponent } from '../../ui/ico.component';

/** Banner com as notícias dos próximos eventos. A coordenação geral publica; todos veem. */
@Component({
  selector: 'app-noticias',
  standalone: true,
  imports: [FormsModule, IcoComponent],
  styles: [`
    :host { display: block; min-width: 0; }
    .banner { display: grid; grid-template-columns: 112px 1fr; width: 100%; padding: 0; overflow: hidden; border: 1px solid var(--linha); border-radius: 12px; background: #fff; box-shadow: var(--sombra-1); font: inherit; color: var(--texto); text-align: left; cursor: pointer; }
    .banner:hover { border-color: var(--azul-base); }
    .poster { display: block; width: 100%; aspect-ratio: 4 / 5; object-fit: cover; }
    .sem { display: grid; place-items: center; background: linear-gradient(180deg, var(--azul-escuro), var(--azul-medio)); color: var(--ambar-base); font-size: 2.2rem; }
    .sem app-ico { margin: 0; }
    .dados { display: flex; flex-direction: column; align-items: flex-start; gap: 4px; padding: 12px; font-size: var(--t-14); line-height: 1.35; }
    .dados b { font: 700 1rem/1.25 var(--fonte-titulo); overflow-wrap: anywhere; }
    .troca { display: flex; align-items: center; justify-content: center; gap: 8px; margin-top: 8px; }
    .grande { display: block; width: 100%; max-height: 66vh; object-fit: contain; margin-bottom: 12px; border-radius: 8px; }
    .par { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
    @media (min-width: 640px) { .banner { grid-template-columns: 200px 1fr; } .dados { justify-content: center; gap: 8px; padding: 20px 24px; font-size: 1rem; } .dados b { font-size: 1.5rem; } }`],
  template: `
  <section aria-label="Notícias dos próximos eventos">
    <h2 class="kicker">Próximos eventos</h2>
    @if (atual(); as n) {
      <button type="button" class="banner" (click)="janela.set('ver')">
        @if (imagem(n); as u) { <img class="poster" [src]="u" [alt]="'Poster: ' + n.titulo"> } @else { <span class="poster sem"><app-ico nome="tent" /></span> }
        <span class="dados"><b>{{ n.titulo }}</b><span>{{ periodo(n) }}</span>@if (n.local) { <span class="suave">{{ n.local }}</span> }<span class="tag" style="--c:#8A6510;margin:4px 0 0">{{ falta(n) }}</span></span>
      </button>
      @if (lista().length > 1) {
        <div class="troca"><button type="button" class="btn peq sec" (click)="passar(-1)">Anterior</button><span class="pequeno suave" aria-live="polite">{{ pos() + 1 }} de {{ lista().length }}</span><button type="button" class="btn peq sec" (click)="passar(1)">Próxima</button></div>
      }
    } @else { <p class="pequeno suave">Nenhum evento anunciado.</p> }
    @if (erro() && !janela()) { <div class="erro" role="alert" style="margin-top:8px">{{ erro() }}</div> }
    @if (geral) { <button type="button" class="btn peq sec bloco" style="margin-top:8px" (click)="nova()"><app-ico nome="plus" folha="icones-comunidade" />Postar notícia</button> }
  </section>

  @if (janela() === 'ver' && atual()) {
    <div class="modal-fundo" (click)="fechar()"><div class="modal" role="dialog" aria-modal="true" [attr.aria-label]="atual()!.titulo" (click)="$event.stopPropagation()">
      @if (imagem(atual()!); as u) { <img class="grande" [src]="u" [alt]="'Poster: ' + atual()!.titulo"> }
      <h2 style="margin-bottom:4px">{{ atual()!.titulo }}</h2>
      <p class="suave">{{ periodo(atual()!) }}{{ atual()!.local ? ' · ' + atual()!.local : '' }}</p>
      @if (atual()!.texto) { <p class="quebra">{{ atual()!.texto }}</p> }
      @if (erro()) { <div class="erro" role="alert">{{ erro() }}</div> }
      <div class="acoes-linha" style="justify-content:flex-end">
        @if (geral && !atual()!.arquivo) {
          @if (confirmando()) { <span class="pequeno">Apagar esta notícia?</span><button type="button" class="btn perigo" [disabled]="ocupado()" (click)="apagar(atual()!)">Sim, apagar</button> }
          @else { <button type="button" class="btn perigo" (click)="confirmando.set(true)">Apagar</button> }
        }
        <button type="button" class="btn sec" (click)="fechar()">Fechar</button>
      </div>
    </div></div>
  }
  @if (janela() === 'nova') {
    <div class="modal-fundo"><div class="modal" role="dialog" aria-modal="true" aria-label="Postar notícia">
      <h2>Postar notícia</h2>
      <label class="campo"><span>Evento</span><input maxlength="120" [(ngModel)]="f.titulo"></label>
      <div class="par">
        <label class="campo"><span>Primeiro dia</span><input type="date" [(ngModel)]="f.data"></label>
        <label class="campo"><span>Último dia (opcional)</span><input type="date" [(ngModel)]="f.dataFim"></label>
      </div>
      <label class="campo"><span>Local (opcional)</span><input maxlength="200" [(ngModel)]="f.local"></label>
      <label class="campo"><span>Notícia (opcional)</span><textarea rows="3" maxlength="2000" [(ngModel)]="f.texto"></textarea></label>
      <label class="campo"><span>Poster (opcional, de preferência em pé)</span><input type="file" accept="image/*" (change)="escolher($event)"></label>
      <p class="pequeno suave">A notícia sai do banner sozinha depois do último dia.</p>
      @if (erro()) { <div class="erro" role="alert">{{ erro() }}</div> }
      <div class="acoes-linha" style="justify-content:flex-end"><button type="button" class="btn sec" [disabled]="ocupado()" (click)="janela.set(null)">Cancelar</button><button type="button" class="btn" [disabled]="ocupado()" [attr.aria-busy]="ocupado()" (click)="publicar()">{{ ocupado() ? 'Publicando…' : 'Publicar' }}</button></div>
    </div></div>
  }`,
})
export class NoticiasComponent implements OnInit, OnDestroy {
  private servico = inject(NoticiasService);
  private fotos = inject(ExcelenteService);
  readonly geral = inject(AuthService).isGeral();
  readonly periodo = (n: Noticia) => quando({ ...n, diaInteiro: true });
  // As que vêm com o site aparecem na hora, sem esperar o banco.
  lista = signal<Noticia[]>(this.servico.fixas());
  pos = signal(0);
  atual = computed<Noticia | undefined>(() => this.lista()[this.pos()]);
  janela = signal<'ver' | 'nova' | null>(null);
  confirmando = signal(false);
  ocupado = signal(false);
  erro = signal('');
  private urls = signal<Record<string, string>>({});
  private fim = false;
  f = vazia();
  private poster: File | null = null;

  ngOnInit() { return this.carregar(); }
  ngOnDestroy() { this.fim = true; Object.values(this.urls()).forEach((u) => URL.revokeObjectURL(u)); }

  private async carregar() {
    try {
      const l = await this.servico.listar();
      this.lista.set(l);
      this.pos.set(0);
      await this.trazerFoto();
    } catch (e) { this.erro.set(textoErro(e)); }
  }
  /** Cada poster só é baixado quando a notícia aparece. */
  private async trazerFoto() {
    const id = this.atual()?.foto;
    if (!id || this.urls()[id]) return;
    const [u] = await this.fotos.fotos([id]).catch(() => []);
    if (!u) return;
    if (this.fim || this.urls()[id]) URL.revokeObjectURL(u);
    else this.urls.update((m) => ({ ...m, [id]: u }));
  }
  imagem(n: Noticia) { return n.arquivo ?? (n.foto ? this.urls()[n.foto] : undefined); }
  passar(lado: 1 | -1) { this.pos.update((p) => (p + lado + this.lista().length) % this.lista().length); return this.trazerFoto(); }
  falta(n: Noticia) {
    const dias = Math.round((Date.parse(n.data) - Date.parse(dayKey(new Date()))) / 86400000);
    return dias > 1 ? `Faltam ${dias} dias` : dias === 1 ? 'É amanhã' : dias === 0 ? 'É hoje' : 'Acontecendo agora';
  }

  nova() { this.f = vazia(); this.poster = null; this.erro.set(''); this.janela.set('nova'); }
  @HostListener('document:keydown.escape') aoEsc() { if (this.janela() === 'ver') this.fechar(); }
  fechar() { this.janela.set(null); this.confirmando.set(false); this.erro.set(''); }
  escolher(e: Event) { this.poster = (e.target as HTMLInputElement).files?.[0] ?? null; }
  publicar() { return this.executar(() => this.servico.publicar(this.f, this.poster)); }
  apagar(n: Noticia) { return this.executar(() => this.servico.apagar(n)); }
  private async executar(fn: () => Promise<void>) {
    if (this.ocupado()) return;
    this.erro.set('');
    this.ocupado.set(true);
    try { await fn(); this.fechar(); await this.carregar(); } catch (e) { this.erro.set(textoErro(e)); }
    this.ocupado.set(false);
  }
}

const vazia = () => ({ titulo: '', data: '', dataFim: '', local: '', texto: '' });
