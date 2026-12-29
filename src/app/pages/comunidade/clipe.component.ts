import { Component, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { FotoComponent } from '../../ui/foto.component';
import { IcoComponent } from '../../ui/ico.component';
import { PostagemComponent } from '../excelente/postagem.component';

/** Uma postagem em tela cheia no feed da Comunidade. A lógica é a mesma de app-postagem; muda só o desenho. */
@Component({
  selector: 'app-clipe',
  standalone: true,
  imports: [FormsModule, FotoComponent, IcoComponent],
  styles: [`
    :host { display: block; }
    article { position: relative; height: 100%; overflow: hidden; background: var(--azul-escuro); color: #fff; }
    .fotos { display: flex; height: 100%; overflow-x: auto; scroll-snap-type: x mandatory; scrollbar-width: none; touch-action: manipulation; }
    .fotos::-webkit-scrollbar { display: none; }
    .quadro { position: relative; flex: 0 0 100%; height: 100%; overflow: hidden; scroll-snap-align: start; }
    .quadro img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: contain; }
    /* A própria foto, desfocada, preenche as sobras. */
    .quadro .fundo { object-fit: cover; filter: blur(28px) brightness(.55); transform: scale(1.15); }
    .capa { display: flex; flex-direction: column; align-items: center; justify-content: center; height: 100%; padding: 24px 72px 200px; text-align: center; background: url('/ilustra/cena.svg') center bottom / auto 200px repeat-x, linear-gradient(180deg, var(--azul-escuro), var(--azul-medio)); }
    .capa b { font: 800 5.5rem/1 var(--fonte-titulo); }
    .capa span { color: var(--ambar-base); font-weight: 700; }
    .capa strong { margin-top: 14px; font: 700 1.5rem/1.25 var(--fonte-titulo); overflow-wrap: anywhere; }
    .capa app-ico { margin: 0; font-size: 4rem; color: var(--ambar-base); }
    .espera { height: 100%; border-radius: 0; opacity: .25; }
    .seta { position: absolute; top: 50%; right: 12px; display: none; place-items: center; width: 44px; height: 44px; margin-top: -22px; padding: 0; border: 0; border-radius: 50%; background: rgba(18, 58, 104, .55); color: #fff; cursor: pointer; }
    .seta.volta { right: auto; left: 12px; transform: scaleX(-1); }
    .seta:disabled { visibility: hidden; }
    .seta svg { width: 22px; height: 22px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
    @media (hover: hover) { article:hover .seta, .seta:focus-visible { display: grid; } }

    .texto { position: absolute; left: 0; right: 0; bottom: 0; padding: 90px 76px 18px 16px; background: linear-gradient(180deg, transparent, rgba(12, 40, 73, .72) 38%, rgba(12, 40, 73, .92)); font-size: var(--t-14); line-height: 1.4; pointer-events: none; }
    .texto > * { pointer-events: auto; }
    .texto p { margin: 4px 0 0; }
    .nome { font: 700 1.05rem/1.3 var(--fonte-titulo); }
    .selo { display: inline-block; margin-top: 8px; padding: 2px 10px; border-radius: 999px; background: rgba(255, 255, 255, .2); font-size: var(--t-12); font-weight: 700; }
    .visita { display: flex; flex-wrap: wrap; gap: 2px 12px; }
    .legenda { display: -webkit-box; overflow: hidden; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow-wrap: anywhere; }
    .pontos { display: flex; gap: 6px; margin-top: 10px; }
    .pontos i { width: 6px; height: 6px; border-radius: 50%; background: rgba(255, 255, 255, .45); } .pontos i.sim { background: #fff; }

    /* A coluna fica acima dos botões fixos da página (--pilha). */
    .acoes { position: absolute; right: 8px; bottom: calc(var(--pilha, 0px) + 18px); display: flex; flex-direction: column; align-items: center; gap: 10px; }
    .avatar { display: grid; place-items: center; width: 46px; height: 46px; margin-bottom: 4px; border: 2px solid #fff; border-radius: 50%; background: var(--azul-base); font: 800 1.1rem/1 var(--fonte-titulo); }
    .acao { display: flex; flex-direction: column; align-items: center; gap: 2px; min-width: 48px; min-height: 48px; padding: 2px; border: 0; background: none; color: #fff; font: 700 var(--t-12)/1.2 var(--fonte-corpo); filter: drop-shadow(0 1px 3px rgba(0, 0, 0, .7)); cursor: pointer; }
    .acao app-ico { margin: 0; width: 30px; height: 30px; font-size: 30px; }
    .acao.curti app-ico { color: #FF5A66; }
    .acao:focus-visible, .seta:focus-visible { outline: 3px solid #fff; outline-offset: 1px; border-radius: var(--raio-card); }
    .pulo { position: absolute; left: 50%; top: 45%; margin: -55px; color: #FF5A66; font-size: 110px; pointer-events: none; animation: pulo .8s ease-out both; }
    .pulo app-ico { margin: 0; width: 110px; height: 110px; }
    @keyframes pulo { 0% { transform: scale(.3); opacity: 0; } 30% { transform: scale(1.15); opacity: 1; } 60% { transform: scale(1); opacity: 1; } 100% { transform: scale(1.1); opacity: 0; } }
    @media (prefers-reduced-motion: reduce) { .pulo { animation: none; display: none; } }

    .veu { position: absolute; inset: 0; z-index: 4; background: rgba(12, 40, 73, .4); }
    .folha { position: absolute; left: 0; right: 0; bottom: 0; z-index: 5; display: flex; flex-direction: column; max-height: 72%; min-height: 46%; border-radius: 16px 16px 0 0; background: #fff; color: var(--texto); font-size: var(--t-14); }
    .folha .alto { display: flex; align-items: center; justify-content: space-between; padding: 6px 6px 6px 16px; border-bottom: 1px solid var(--linha); }
    .folha h2 { margin: 0; font-size: 1rem; }
    .fecha { display: grid; place-items: center; width: 44px; height: 44px; border: 0; border-radius: 50%; background: none; color: var(--suave); cursor: pointer; } .fecha:hover { background: var(--fundo); } .fecha app-ico { margin: 0; }
    @media (min-width: 900px) {
      .texto { padding: 120px 120px 30px 32px; font-size: 1rem; } .texto > * { max-width: 680px; } .nome { font-size: 1.25rem; }
      .acoes { right: 18px; } .seta { left: 20px; right: auto; } .seta + .seta { left: auto; right: 90px !important; }
      .capa { padding-bottom: 260px; background-size: auto 300px, auto; } .capa b { font-size: 8rem; } .capa strong { font-size: 2.2rem; }
      /* Comentários e detalhes ao lado, sem cobrir a foto inteira. */
      .folha { left: auto; top: 0; width: 400px; max-height: none; border-radius: 0; } .veu { background: none; }
    }
    .rola { flex: 1; min-height: 0; padding: 10px 16px; overflow-y: auto; overscroll-behavior: contain; }
    .rola p { margin: 0 0 10px; }
    .coment { padding: 7px 0; }
    .ver { min-height: 32px; padding: 0 6px; border: 0; background: none; color: var(--suave); font: 600 var(--t-12)/1.3 var(--fonte-corpo); cursor: pointer; } .ver:hover { text-decoration: underline; }
    .escreve { display: flex; gap: 8px; padding: 10px 12px; border-top: 1px solid var(--linha); } .escreve input { flex: 1; min-width: 0; }`],
  template: `
  <article [attr.aria-label]="'Postagem de ' + p().nome" (keydown.escape)="folha.set(null)">
    <div style="height:100%" (dblclick)="amar()">
      @if (fotos().length) {
        <div class="fotos" #trilho (scroll)="atual.set(posicao(trilho))">@for (u of fotos(); track u; let i = $index) { <div class="quadro"><img class="fundo" [src]="u" alt="" aria-hidden="true"><img [src]="u" [alt]="'Foto ' + (i + 1) + ' de ' + fotos().length"></div> }</div>
      } @else if (carregandoFotos()) { <div class="esqueleto espera"></div> }
      @else if (p().visita) { <div class="capa" aria-hidden="true"><b>{{ p().visita!.data.slice(8) }}</b><span>{{ mes(p().visita!.data) }}</span><strong>{{ p().visita!.clube }}</strong></div> }
      @else { <div class="capa" aria-hidden="true"><app-ico nome="trophy" /><strong>{{ r()?.name }}</strong></div> }
    </div>
    @if (pulso()) { <span class="pulo" aria-hidden="true" (animationend)="pulso.set(false)"><span class="curti"><app-ico nome="heart" folha="icones-comunidade" /></span></span> }

    <div class="texto">
      <span class="nome">{{ p().nome }}</span>&ngsp;<span>· {{ p().lugar || regiao(p().regiao) }}</span><br>
      <span class="selo">@if (p().visita; as v) { {{ v.momento === 'agenda' ? 'Visita agendada' : 'Visita realizada' }} } @else { {{ r()?.name }} · {{ situacao() }} }</span>
      @if (p().visita; as v) { <p class="visita"><span><app-ico nome="users" />{{ v.clube }}</span><span><app-ico nome="calendar-days" />{{ dataBr(v.data) }}{{ v.hora ? ' · ' + v.hora : '' }}</span>@if (v.local) { <span><app-ico nome="map-pin" />{{ v.local }}</span> }</p> }
      @if (p().legenda) { <p class="legenda">{{ p().legenda }}</p> }
      @if (erro() && !folha()) { <p role="alert"><b>{{ erro() }}</b></p> }
      @if (fotos().length > 1) { <div class="pontos" role="img" [attr.aria-label]="'Foto ' + (atual() + 1) + ' de ' + fotos().length">@for (u of fotos(); track u; let i = $index) { <i [class.sim]="i === atual()"></i> }</div> }
    </div>
    @if (fotos().length > 1) {
      <button type="button" class="seta volta" aria-label="Foto anterior" [disabled]="atual() === 0" (click)="lado(-1)"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 18 6-6-6-6" /></svg></button>
      <button type="button" class="seta" style="right:68px" aria-label="Próxima foto" [disabled]="atual() === fotos().length - 1" (click)="lado(1)"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 18 6-6-6-6" /></svg></button>
    }

    <div class="acoes">
      <span class="avatar" aria-hidden="true"><app-foto [uid]="p().uid" [nome]="p().nome" /></span>
      <button type="button" class="acao" [class.curti]="curti()" [attr.aria-pressed]="curti()" [attr.aria-label]="'Curtir, ' + p().curtidas.length" [disabled]="ocupado()" (click)="curtir()"><app-ico nome="heart" folha="icones-comunidade" />{{ p().curtidas.length }}</button>
      <button type="button" class="acao" [attr.aria-label]="'Comentários, ' + p().comentarios" (click)="comentariosNaFolha()"><app-ico nome="message-circle" />{{ p().comentarios }}</button>
      @if (daVisto() && p().status === 'pendente') { <button type="button" class="acao" (click)="folha.set('detalhes')"><app-ico nome="circle-check" />Visto</button> }
      @else { <button type="button" class="acao" aria-label="Mais detalhes" (click)="folha.set('detalhes')"><app-ico nome="ellipsis" />Mais</button> }
    </div>

    @if (folha(); as f) {
      <div class="veu" (click)="folha.set(null)"></div>
      <section class="folha" role="dialog" [attr.aria-label]="f === 'detalhes' ? 'Detalhes' : 'Comentários'">
        <div class="alto"><h2>{{ f === 'detalhes' ? 'Detalhes' : 'Comentários' }}</h2><button type="button" class="fecha" aria-label="Fechar" (click)="folha.set(null)"><app-ico nome="x" /></button></div>
        <div class="rola">
          @if (erro()) { <div class="erro" role="alert">{{ erro() }}</div> }
          @if (f === 'comentarios') {
            @for (c of comentarios(); track c.id) {
              <div class="coment"><span class="quebra"><b>{{ c.nome }}</b> {{ c.texto }}</span><br><span class="pequeno suave">{{ hora(c.criadoEm) }}</span>@if (c.uid === uid || geral) { <button type="button" class="ver" [disabled]="ocupado()" (click)="apagar(c)" [attr.aria-label]="'Apagar comentário de ' + c.nome">Apagar</button> }</div>
            } @empty { <p class="suave">{{ ocupado() ? 'Carregando…' : 'Nenhum comentário ainda.' }}</p> }
          } @else {
            @if (p().legenda) { <p class="quebra">{{ p().legenda }}</p> }
            @if (numeros()) { <p class="suave">{{ numeros() }}</p> }
            @if (p().validadoEm) { <p class="suave">{{ p().status === 'validada' ? 'Visto' : 'Devolvida' }} por {{ p().validadoPor }} em {{ hora(p().validadoEm!) }}@if (p().nota) {: {{ p().nota }}}</p> }
            <p class="suave">Publicada em {{ hora(p().criadoEm) }}</p>
            @if (daVisto() && p().status === 'pendente') {
              <label class="campo"><span>Observação (opcional)</span><input maxlength="1000" [(ngModel)]="nota"></label>
              <div class="acoes-linha"><button type="button" class="btn peq verde" [disabled]="ocupado()" (click)="avaliar('validada')">Dar visto</button><button type="button" class="btn peq sec" [disabled]="ocupado()" (click)="avaliar('ajustes')">Pedir ajuste</button></div>
            }
            @if (p().visita && (p().uid === uid || geral)) {
              @if (confirmando()) { <div class="acoes-linha"><span>Apagar esta postagem?</span><button type="button" class="btn peq perigo" [disabled]="ocupado()" (click)="apagarPostagem()">Sim, apagar</button><button type="button" class="btn peq sec" (click)="confirmando.set(false)">Não</button></div> }
              @else { <button type="button" class="btn peq perigo" (click)="confirmando.set(true)">Apagar postagem</button> }
            }
          }
        </div>
        @if (f === 'comentarios') { <div class="escreve"><input maxlength="1000" aria-label="Comentário" placeholder="Escreva um comentário" [(ngModel)]="texto" (keyup.enter)="comentar()"><button type="button" class="btn peq" [disabled]="ocupado() || !texto.trim()" (click)="comentar()">Publicar</button></div> }
      </section>
    }
  </article>`,
})
export class ClipeComponent extends PostagemComponent {
  folha = signal<'comentarios' | 'detalhes' | null>(null);
  pulso = signal(false);

  situacao() {
    const p = this.p();
    return p.status === 'ajustes' ? 'Ajustes pedidos' : `${p.status === 'validada' ? 'Visto' : 'Aguardando visto'} · ${this.sinal(p.pontos)} pts`;
  }
  /** Dois toques curtem; nunca descurtem. */
  amar() { this.pulso.set(true); if (!this.curti()) this.curtir(); }
  lado(l: 1 | -1) { const t = this.el.querySelector<HTMLElement>('.fotos'); if (t) this.passar(t, l); }
  comentariosNaFolha() { this.folha.set('comentarios'); this.abertos.set(false); this.abrirComentarios(); }
}
