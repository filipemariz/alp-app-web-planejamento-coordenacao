import { Component, ElementRef, OnDestroy, OnInit, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../../core/auth.service';
import { MESES } from '../../core/calendario.util';
import { ComunidadeService } from '../../core/comunidade.service';
import { textoErro } from '../../core/erros';
import { nomeRegiao } from '../../core/escopo';
import { Comentario, ExcelenteService, Postagem, comSinal } from '../../core/excelente.service';
import { describeValues, requirementById } from '../../regras/excelente';
import { brDay } from '../../regras/datas';
import { dataHora } from '../../regras/situacao';
import { FotoComponent } from '../../ui/foto.component';
import { IcoComponent } from '../../ui/ico.component';

@Component({
  selector: 'app-postagem',
  standalone: true,
  imports: [FormsModule, FotoComponent, IcoComponent],
  styles: [`
    :host { display: block; }
    .post { padding: 0; overflow: hidden; margin-bottom: 20px; }
    header { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; padding: 12px 16px; }
    .avatar { flex: none; display: grid; place-items: center; width: 40px; height: 40px; border: 2px solid #fff; border-radius: 50%; background: var(--azul-base); color: #fff; font: 800 1rem/1 var(--fonte-titulo); box-shadow: 0 0 0 2px var(--ouro-base); }
    .autor { flex: 1; min-width: 140px; line-height: 1.3; }
    .corpo { padding: 6px 16px 14px; }
    .acao { display: grid; place-items: center; width: 44px; height: 44px; padding: 0; border: 0; border-radius: 50%; background: none; color: var(--texto); font-size: 1.3rem; cursor: pointer; }
    .acao:hover { background: var(--fundo); }
    .acao app-ico { margin: 0; }
    .acao.curti { color: var(--vermelho-base); }
    .visita { display: flex; flex-wrap: wrap; gap: 4px 14px; margin: 6px 0; }
    .ver { min-height: 32px; padding: 0; border: 0; background: none; color: var(--suave); font: 600 var(--t-14)/1.3 var(--fonte-corpo); cursor: pointer; }
    .ver:hover { text-decoration: underline; }
    .rodape { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 4px 12px; min-height: 32px; }
    .espera { aspect-ratio: 4 / 3; border-radius: 0; }
    .capa { display: flex; flex-direction: column; align-items: center; justify-content: center; min-height: 260px; padding: 24px 24px 84px; color: #fff; text-align: center; background: url('/ilustra/cena.svg') center bottom / auto 90px repeat-x, linear-gradient(180deg, var(--azul-escuro), var(--azul-medio)); }
    .capa b { font: 800 4rem/1 var(--fonte-titulo); }
    .capa span { color: var(--ambar-base); font-weight: 700; }
    .capa strong { margin-top: 10px; font: 700 1.25rem/1.25 var(--fonte-titulo); overflow-wrap: anywhere; }
    .conta { position: absolute; top: 12px; right: 12px; padding: 2px 10px; border-radius: 999px; background: rgba(18, 58, 104, .75); color: #fff; font-size: var(--t-12); }
    .album { position: relative; }
    .seta { position: absolute; top: 50%; right: 12px; width: 44px; height: 44px; margin-top: -22px; display: grid; place-items: center; padding: 0; border: 0; border-radius: 50%; background: rgba(255, 255, 255, .85); color: var(--azul); box-shadow: var(--sombra-1); cursor: pointer; transition: opacity .2s, background .2s; }
    .seta.volta { right: auto; left: 12px; transform: scaleX(-1); }
    .seta:hover { background: #fff; }
    .seta:disabled { opacity: 0; pointer-events: none; }
    .seta svg { width: 22px; height: 22px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
    .fotos { display: flex; overflow-x: auto; scroll-snap-type: x mandatory; background: #F7F8FA; } .fotos img { flex: 0 0 100%; width: 100%; max-height: 440px; object-fit: contain; scroll-snap-align: start; }`],
  template: `
  <article class="card post" [attr.aria-label]="'Postagem de ' + p().nome">
    <header>
      <span class="avatar" aria-hidden="true"><app-foto [uid]="p().uid" [nome]="p().nome" /></span>
      <div class="autor"><b>{{ p().nome }}</b><br><span class="pequeno suave">{{ p().lugar || regiao(p().regiao) }}</span></div>
      @if (p().visita; as v) { <span class="tag" style="--c:#1F7A93">{{ v.momento === 'agenda' ? 'Visita agendada' : 'Visita realizada' }}</span> }
      @else { <span class="tag" [style.--c]="r()?.bonus ? '#8A6510' : '#1F5FA6'">{{ r()?.bonus ? 'Bônus' : 'Requisito' }} {{ r()?.code }} · {{ r()?.name }}</span> }
    </header>
    @if (fotos().length) { <div class="album" (dblclick)="curti() || curtir()"><div class="fotos" #trilho (scroll)="atual.set(posicao(trilho))">@for (u of fotos(); track u; let i = $index) { <img [src]="u" [alt]="'Foto ' + (i + 1) + ' de ' + fotos().length"> }</div>
      @if (fotos().length > 1) {
        <button type="button" class="seta volta" aria-label="Foto anterior" [disabled]="atual() === 0" (click)="passar(trilho, -1)" (dblclick)="$event.stopPropagation()"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 18 6-6-6-6" /></svg></button>
        <button type="button" class="seta" aria-label="Próxima foto" [disabled]="atual() === fotos().length - 1" (click)="passar(trilho, 1)" (dblclick)="$event.stopPropagation()"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 18 6-6-6-6" /></svg></button>
        <span class="conta" aria-live="polite"><span class="so-leitor">Foto </span>{{ atual() + 1 }}/{{ fotos().length }}</span>
      }</div> }
    @else if (carregandoFotos()) { <div class="esqueleto espera"></div> }
    @else if (p().visita) { <div class="capa" aria-hidden="true"><b>{{ p().visita!.data.slice(8) }}</b><span>{{ mes(p().visita!.data) }}</span><strong>{{ p().visita!.clube }}</strong></div> }
    <div class="corpo">
      <div class="acoes-linha" style="gap:4px;margin-left:-10px">
        <button type="button" class="acao" [class.curti]="curti()" [attr.aria-pressed]="curti()" aria-label="Curtir" [disabled]="ocupado()" (click)="curtir()"><app-ico nome="heart" folha="icones-comunidade" /></button>
        <button type="button" class="acao" [attr.aria-expanded]="abertos()" aria-label="Comentários" (click)="abrirComentarios()"><app-ico nome="message-circle" /></button>
        <span style="flex:1"></span>
        @if (!p().visita) { <span class="tag" [style.--c]="p().status === 'validada' ? '#2E7D4B' : p().status === 'ajustes' ? '#C83232' : '#8A6510'">{{ p().status === 'validada' ? 'Visto' : p().status === 'ajustes' ? 'Ajustes pedidos' : 'Aguardando visto' }}@if (p().status !== 'ajustes') { · {{ sinal(p().pontos) }} pts }</span> }
      </div>
      <b class="pequeno">{{ p().curtidas.length }} {{ p().curtidas.length === 1 ? 'curtida' : 'curtidas' }}</b>
      @if (p().visita; as v) {
        <p class="visita pequeno"><span><app-ico nome="users" /><b>{{ v.clube }}</b></span><span><app-ico nome="calendar-days" />{{ dataBr(v.data) }}{{ v.hora ? ' · ' + v.hora : '' }}</span>@if (v.local) { <span><app-ico nome="map-pin" />{{ v.local }}</span> }</p>
      }
      @if (p().legenda) { <p class="quebra" style="margin:6px 0"><b>{{ p().nome }}</b> {{ p().legenda }}</p> }
      @if (numeros()) { <p class="pequeno suave" style="margin:0 0 6px">{{ numeros() }}</p> }
      @if (p().validadoEm) { <p class="pequeno suave" style="margin:0 0 6px">{{ p().status === 'validada' ? 'Visto' : 'Devolvida' }} por {{ p().validadoPor }} em {{ hora(p().validadoEm!) }}@if (p().nota) {: {{ p().nota }}}</p> }
      @if (erro()) { <div class="erro" role="alert">{{ erro() }}</div> }
      @if (daVisto() && p().status === 'pendente') {
        <div class="acoes-linha" style="margin-top:8px"><input style="flex:1;min-width:180px" maxlength="1000" placeholder="Observação (opcional)" [(ngModel)]="nota">
          <button class="btn peq verde" [disabled]="ocupado()" (click)="avaliar('validada')">Dar visto</button><button class="btn peq sec" [disabled]="ocupado()" (click)="avaliar('ajustes')">Pedir ajuste</button></div>
      }
      @if (p().comentarios && !abertos()) { <button type="button" class="ver" (click)="abrirComentarios()">{{ p().comentarios === 1 ? 'Ver 1 comentário' : 'Ver os ' + p().comentarios + ' comentários' }}</button> }
      <div class="rodape pequeno suave"><time [attr.datetime]="p().criadoEm">{{ hora(p().criadoEm) }}</time>
        @if (p().visita && (p().uid === uid || geral)) {
          @if (confirmando()) { <span>Apagar esta postagem? <button type="button" class="ver" [disabled]="ocupado()" (click)="apagarPostagem()">Sim, apagar</button> <button type="button" class="ver" (click)="confirmando.set(false)">Não</button></span> }
          @else { <button type="button" class="ver" (click)="confirmando.set(true)">Apagar</button> }
        }
      </div>
      @if (abertos()) {
        <div style="border-top:1px solid var(--linha);margin-top:12px;padding-top:6px">
          @for (c of comentarios(); track c.id) {
            <div style="padding:6px 0"><span class="quebra"><b>{{ c.nome }}</b> {{ c.texto }}</span><br><span class="pequeno suave">{{ hora(c.criadoEm) }}</span>
              @if (c.uid === uid || geral) { <button class="btn peq sec" style="min-height:28px;padding:2px 10px;margin-left:8px" [disabled]="ocupado()" (click)="apagar(c)" [attr.aria-label]="'Apagar comentário de ' + c.nome">Apagar</button> }</div>
          } @empty { <p class="pequeno suave" style="margin:8px 0">Nenhum comentário ainda.</p> }
          <div class="acoes-linha"><input style="flex:1;min-width:180px" maxlength="1000" placeholder="Escreva um comentário" [(ngModel)]="texto" (keyup.enter)="comentar()"><button class="btn peq" [disabled]="ocupado() || !texto.trim()" (click)="comentar()">Publicar</button></div>
        </div>
      }
    </div>
  </article>`,
})
export class PostagemComponent implements OnInit, OnDestroy {
  private servico = inject(ExcelenteService);
  private comunidade = inject(ComunidadeService);
  private auth = inject(AuthService);
  protected el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  readonly p = input.required<Postagem>();
  readonly mudou = output<void>();
  readonly apagada = output<void>();
  readonly uid = this.auth.eu()!.uid;
  readonly geral = this.auth.isGeral();
  /** Quem recebeu a permissão não avalia a própria postagem. */
  daVisto() { return this.geral || (this.auth.pode('visto') && this.p().uid !== this.uid); }
  readonly hora = dataHora;
  readonly dataBr = brDay;
  readonly regiao = nomeRegiao;
  readonly sinal = comSinal;
  fotos = signal<string[]>([]);
  carregandoFotos = signal(false);
  confirmando = signal(false);
  /** Foto à mostra: acompanha tanto as setas quanto o arrastar. */
  atual = signal(0);
  comentarios = signal<Comentario[]>([]);
  abertos = signal(false);
  ocupado = signal(false);
  erro = signal('');
  nota = '';
  texto = '';
  private fim = false;
  private olho?: IntersectionObserver;

  r() { return requirementById(this.p().reqId); }
  numeros() { return this.r() ? describeValues(this.r()!, this.p().valores) : ''; }
  curti() { return this.p().curtidas.includes(this.uid); }

  mes(d: string) { return `${MESES[Number(d.slice(5, 7)) - 1]} de ${d.slice(0, 4)}`; }

  /** As fotos só são baixadas quando a postagem está perto de aparecer: cada uma é uma leitura da cota. */
  ngOnInit() {
    if (!this.p().fotos.length) return;
    this.carregandoFotos.set(true);
    this.olho = new IntersectionObserver((v) => {
      if (!v.some((x) => x.isIntersecting)) return;
      this.olho?.disconnect();
      this.carregarFotos();
    }, { root: this.el.closest('.rolo'), rootMargin: '400px' }); // .rolo: o feed da Comunidade rola por dentro
    this.olho.observe(this.el);
  }
  private async carregarFotos() {
    const urls = await this.servico.fotos(this.p().fotos).catch(() => []);
    if (this.fim) return urls.forEach((u) => URL.revokeObjectURL(u));
    this.fotos.set(urls);
    this.carregandoFotos.set(false);
  }
  ngOnDestroy() { this.fim = true; this.olho?.disconnect(); this.fotos().forEach((u) => URL.revokeObjectURL(u)); }

  posicao(t: HTMLElement) { return Math.round(t.scrollLeft / (t.clientWidth || 1)); }
  passar(t: HTMLElement, lado: 1 | -1) {
    const calmo = matchMedia('(prefers-reduced-motion: reduce)').matches;
    t.scrollTo({ left: (this.posicao(t) + lado) * t.clientWidth, behavior: calmo ? 'auto' : 'smooth' });
  }

  private async executar(fn: () => Promise<void>) {
    if (this.ocupado()) return;
    this.erro.set('');
    this.ocupado.set(true);
    try { await fn(); } catch (e) { this.erro.set(textoErro(e)); }
    this.ocupado.set(false);
  }
  curtir() { return this.executar(() => this.servico.curtir(this.p())); }
  avaliar(d: 'validada' | 'ajustes') { return this.executar(async () => { await this.servico.avaliar(this.p().id, d, this.nota); this.mudou.emit(); }); }
  apagarPostagem() { return this.executar(async () => { await this.comunidade.apagar(this.p()); this.apagada.emit(); }); }
  abrirComentarios() {
    this.abertos.update((x) => !x);
    if (this.abertos()) this.executar(async () => this.comentarios.set(await this.servico.comentariosDe(this.p().id)));
  }
  comentar() {
    if (!this.texto.trim()) return;
    return this.executar(async () => { await this.servico.comentar(this.p(), this.texto); this.texto = ''; this.comentarios.set(await this.servico.comentariosDe(this.p().id)); });
  }
  apagar(c: Comentario) {
    return this.executar(async () => { await this.servico.apagarComentario(this.p(), c); this.comentarios.set(await this.servico.comentariosDe(this.p().id)); });
  }
}
