import { AfterViewInit, ChangeDetectionStrategy, Component, ElementRef, HostListener, NgZone, OnDestroy, computed, effect, inject, input, signal, untracked, viewChild } from '@angular/core';
import { environment } from '../../../environments/environment';
import { AuthService } from '../../core/auth.service';
import { CampoService, Relato, ResumoRegional } from '../../core/campo.service';
import { ContatosService } from '../../core/contatos.service';
import { textoErro } from '../../core/erros';
import { FotoPerfilService } from '../../core/foto-perfil.service';
import { Clube, Contato } from '../../core/models';
import { REGIOES, VAGAS } from '../../data/regioes';
import { FAIXAS, FAIXA_AMARELA, FAIXA_VERDE, Medida, VISITAS_POR_CLUBE, chaveClube, medir } from '../../regras/campo';
import { BrainNode, Camera, ROOT_ID, buildGraph, clampZoom, floatOffset, project, related, step, unproject } from '../../regras/mapa';
import { IcoComponent } from '../../ui/ico.component';
import { PainelCampoComponent, liderDe } from './painel-campo.component';

const INICIO: Camera = { yaw: 0.6, pitch: -0.35, roll: 0, zoom: 1 };
const RAIO = { root: 20, region: 25, district: 7 } as const;
/** Com a foto, o círculo da coordenação cresce para o rosto aparecer */
const RAIO_FOTO = 48;
const COR_RAIZ = '#F2C929';
const COR_DISTRITO = '#8FB4E8';
const FUNDO = '#0E1A38';
/** Duração da aproximação, em ms */
const VIAGEM = 700;

/** Reduz o desenho para caber em quadros pequenos */
const encaixe = (w: number, h: number) => Math.min(1, w / 640, h / 640);
const curto = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

/** Onde um ponto está na tela, a partir do centro do quadro */
interface Lugar { x: number; y: number; r: number; a: number; z: number }
interface Ponto { id: string; tipo: 'root' | 'region' | 'district' | 'clube'; nome: string; detalhe?: string }

/**
 * Mapa do campo. De longe, um globo 3D: coordenação no centro, regiões em volta e distritos saindo delas.
 * Cada um vê os seus liderados: o geral, todo o campo; o regional, a sua região; o distrital, os clubes do seu distrito.
 * Ao abrir uma região (ou distrito), ela vai para o centro com os seus distritos (ou clubes) em volta, e o painel mostra as métricas.
 */
@Component({
  selector: 'app-mapa',
  standalone: true,
  imports: [PainelCampoComponent, IcoComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: [`
    .tudo { display: grid; gap: 16px; align-items: start; }
    .tudo > * { min-width: 0; }
    @media (min-width: 1100px) { .tudo.aberto { grid-template-columns: minmax(0, 1fr) 390px; } /* O mapa acompanha a rolagem enquanto se lê o painel */ .tudo.aberto > div { position: sticky; top: 16px; } .tudo.aberto .q { min-height: 560px; } }
    .q { position: relative; border-radius: var(--raio); overflow: hidden; isolation: isolate; background: radial-gradient(circle at 50% 40%, #142652, #0E1A38 75%); }
    /* Paisagem do emblema da ALP, com a rosa dos ventos do Marco Zero atrás do centro */
    .paisagem, .rosa { position: absolute; pointer-events: none; }
    .paisagem { z-index: -2; inset: 0; opacity: .26; filter: saturate(.75); -webkit-mask-image: linear-gradient(180deg, transparent, #000 45%); mask-image: linear-gradient(180deg, transparent, #000 45%); background: url('/ilustra/cena.svg') center bottom / max(100%, 620px) auto no-repeat; }
    .rosa { z-index: -1; left: 50%; top: 50%; width: 200px; height: 160px; transform: translate(-50%, -50%); opacity: .14; clip-path: circle(61px at 50% 50%); background: url('/ilustra/marco-zero.svg') center / contain no-repeat; }
    canvas { position: absolute; inset: 0; display: block; width: 100%; height: 100%; cursor: grab; touch-action: pan-y; }
    canvas.fixo { cursor: default; }
    .topo { position: absolute; left: 12px; top: 12px; right: 12px; display: flex; flex-direction: column; align-items: flex-start; gap: 8px; pointer-events: none; }
    .topo > * { pointer-events: auto; }
    .info { background: rgba(255,255,255,.95); border-radius: 12px; padding: 8px 14px; font-size: .88rem; }
    .bot { position: absolute; right: 12px; bottom: 12px; display: flex; gap: 6px; }
    .barra-mapa { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; margin-bottom: 10px; }
    .barra-mapa select { width: auto; max-width: 100%; }
    .legenda { margin: 8px 0 0; } .legenda i { border: 3px solid var(--ec); border-radius: 50%; background: none; width: 14px; height: 14px; }
  `],
  template: `
  @if (raiz === undefined) { <p class="suave">Seu cadastro ainda não tem uma região ou distrito. Peça à coordenação geral para completar.</p> } @else {
  @if (eu.cargo !== 'distrital') { <div class="barra-mapa">
    @if (foco() !== raiz) { <button type="button" class="btn peq amarelo" (click)="voltar()"><app-ico nome="arrow-left" folha="icones-correio" />{{ volta() }}</button> }
    <select aria-label="Ir para uma região ou distrito" [value]="foco() ?? ''" (change)="abrir($any($event.target).value || null)">
      @if (raiz === null) { <option value="" [selected]="!foco()">Todo o campo</option> }
      @for (r of regioes; track r.id) { <optgroup [label]="r.nome"><option [value]="r.id" [selected]="foco() === r.id">{{ r.nome }}</option>@for (d of r.distritos; track d.id) { <option [value]="d.id" [selected]="foco() === d.id">Distrito {{ d.rotulo }}</option> }</optgroup> }
    </select>
  </div> }
  <div class="tudo" [class.aberto]="foco()">
    <div>
      <div class="q" [style.height.px]="altura()">
        <div class="paisagem" aria-hidden="true"></div><div class="rosa" aria-hidden="true"></div>
        <canvas #tela tabindex="0" role="img" [class.fixo]="foco()" [attr.aria-label]="descricao()" (pointerdown)="pegar($event)" (pointermove)="passar($event)" (pointerleave)="sair()" (keydown)="tecla($event)"></canvas>
        <div class="topo">
          @if (info(); as i) { <div class="info" role="status"><b>{{ i.titulo }}</b><br>{{ i.texto }}</div> }
        </div>
        @if (!foco()) { <div class="bot"><button type="button" class="btn peq sec" aria-label="Aproximar" (click)="zoom(1.2)">+</button><button type="button" class="btn peq sec" aria-label="Afastar" (click)="zoom(1 / 1.2)">−</button><button type="button" class="btn peq sec" (click)="centralizar()">Centralizar</button></div> }
      </div>
      <p class="legenda">@for (f of legenda; track f.nome) { <span [style.--ec]="f.cor"><i></i>{{ f.nome }}</span> }</p>
      <p class="pequeno suave" style="margin:6px 0 0">{{ dica() }}</p>
      @if (erro()) { <div class="erro" role="alert" style="margin-top:8px">{{ erro() }}</div> }
    </div>
    @if (foco(); as id) {
      <app-painel-campo [id]="id" [clubes]="clubes()" [pessoas]="pessoas()" [visitas]="visitas()" [erroVisitas]="erroVisitas()" [resumo]="resumoDe(id)" [medida]="medida" (abrir)="abrir($event)" />
    }
  </div> }`,
})
export class MapaComponent implements AfterViewInit, OnDestroy {
  readonly clubes = input<Clube[]>([]);
  readonly altura = input(460);
  private tela = viewChild<ElementRef<HTMLCanvasElement>>('tela');
  private zona = inject(NgZone);
  private contatos = inject(ContatosService);
  private fotos = inject(FotoPerfilService);
  private campo = inject(CampoService);

  readonly eu = inject(AuthService).eu()!;
  /** O ponto mais alto que a pessoa alcança: null = todo o campo; undefined = cadastro sem região ou distrito. */
  readonly raiz: string | null | undefined = this.eu.cargo === 'geral' ? null : (this.eu.cargo === 'regional' ? this.eu.regiao : this.eu.cargo === 'distrital' ? this.eu.distritoId : null) ?? undefined;
  /** As regiões da lista: todas para o geral, só a própria para o regional */
  readonly regioes = REGIOES.filter(({ numero }) => this.eu.cargo === 'geral' || this.eu.regiao === `regiao-${numero}`).map(({ numero }) => ({ id: `regiao-${numero}`, nome: `Região ${numero}`, distritos: VAGAS.filter((v) => v.tipo === 'distrital' && v.regiao === numero) }));
  readonly legenda = [
    { nome: `Bom: ${FAIXA_VERDE}% ou mais das visitas`, cor: '#2E7D4B' }, { nome: `Médio: ${FAIXA_AMARELA}% a ${FAIXA_VERDE - 1}%`, cor: '#E5B82E' },
    { nome: `Pouco: menos de ${FAIXA_AMARELA}%`, cor: '#C83232' }, { nome: 'Sem clubes cadastrados', cor: '#9FB0C3' },
  ];

  private g = buildGraph({
    regions: VAGAS.filter((v) => v.tipo === 'regional').map((v) => ({ id: v.id, name: v.nome })),
    districts: VAGAS.filter((v) => v.tipo === 'distrital').map((v) => ({ id: v.id, name: v.rotulo, regionId: `regiao-${v.regiao}` })),
  }, 'Coordenação Geral');
  private cam: Camera = { ...INICIO };
  private arrasto: { no: string | null; x: number; y: number; andou: boolean } | null = null;
  private sobre: string | null = null;
  private preso = new Set<string>();
  private quadro = 0;
  private calmo = matchMedia('(prefers-reduced-motion: reduce)').matches;
  /** O que está na tela agora e de onde a viagem começou */
  private lugares = new Map<string, Lugar>();
  private partida: { em: number; de: Map<string, Lugar> } | null = null;
  /** Coordenação ou clube tocado: só mostra o resumo */
  private escolhido = signal<string | null>(null);

  // ---------- Dados ----------
  /** Região ou distrito aberto */
  foco = signal<string | null>(this.raiz ?? null);
  pessoas = signal<Contato[]>([]);
  private resumos = signal<Record<string, ResumoRegional> | null>(null);
  visitas = signal<Relato[] | null>(null);
  private regiaoCarregada = '';
  erro = signal('');
  erroVisitas = signal('');

  resumoDe(id: string) { const l = liderDe(this.pessoas(), id); return l && this.resumos()?.[l.uid]; }
  /** Visitas de quem coordena, comparadas com a meta. É a cor do anel. */
  readonly medida = (id: string): Medida => {
    const regiao = id.startsWith('regiao-');
    const clubes = this.clubes().filter((c) => (regiao ? c.regiao : c.distritoId) === id).length;
    if (regiao) return medir(this.resumos() && (this.resumoDe(id)?.feitas ?? 0), clubes);
    const l = liderDe(this.pessoas(), id);
    const v = this.visitas();
    return medir(v && v.filter((x) => x.uid === l?.uid).length, clubes);
  };
  /** Medidas prontas para o desenho, que roda a cada quadro */
  private medidas = computed(() => new Map(VAGAS.map((v) => [v.id, this.medida(v.id)])));
  private visitasDoClube = (nome: string) => (this.visitas() ?? []).filter((v) => v.visita && chaveClube(v.visita.clube) === chaveClube(nome)).length;
  /** Quem aparece em volta do centro */
  private emVolta = computed<(Ponto & { anel: string })[]>(() => {
    const id = this.foco();
    if (!id) return [];
    const conta = (k: number) => `${k} ${k === 1 ? 'clube' : 'clubes'}`;
    if (id.startsWith('regiao-')) {
      return this.regioes.find((r) => r.id === id)!.distritos.map((d) => {
        const m = this.medidas().get(d.id)!;
        return { id: d.id, tipo: 'district', nome: d.rotulo, detalhe: `${conta(this.clubes().filter((c) => c.distritoId === d.id).length)}${m.pct === null ? '' : ` · ${m.pct}%`}`, anel: FAIXAS[m.faixa].anel };
      });
    }
    return this.clubes().filter((c) => c.distritoId === id).map((c) => {
      if (!this.visitas()) return { id: c.id, tipo: 'clube', nome: c.nome, anel: FAIXAS.semDados.anel };
      const n = this.visitasDoClube(c.nome);
      return { id: c.id, tipo: 'clube', nome: c.nome, detalhe: `${n} ${n === 1 ? 'visita' : 'visitas'}`, anel: FAIXAS[n >= VISITAS_POR_CLUBE ? 'verde' : n ? 'amarelo' : 'vermelho'].anel };
    });
  });

  // ---------- Fotos ----------
  /** Uid de quem aparece em cada ponto. Com mais de uma pessoa na coordenação geral, vale a primeira (por nome) que tiver foto. */
  private donos = computed(() => {
    const m = new Map<string, string>();
    const g = this.pessoas().filter((c) => c.cargo === 'geral' && c.ativo).find((c) => this.fotos.url(c.uid));
    if (g) m.set(ROOT_ID, g.uid);
    for (const v of VAGAS) { const l = liderDe(this.pessoas(), v.id); if (l) m.set(v.id, l.uid); }
    return m;
  });
  private imagens = new Map<string, HTMLImageElement>();
  private imagem(id: string): HTMLImageElement | null {
    const uid = this.donos().get(id), url = uid && this.fotos.url(uid);
    if (!url) return null;
    let img = this.imagens.get(uid);
    if (img?.src !== url) { img = new Image(); img.src = url; this.imagens.set(uid, img); }
    return img.complete && img.naturalWidth ? img : null;
  }

  descricao = computed(() => {
    const id = this.foco();
    if (id) return `${VAGAS.find((v) => v.id === id)!.nome} no centro, com ${this.emVolta().length} ${id.startsWith('regiao-') ? 'distritos' : 'clubes'} em volta. As métricas estão no painel ao lado.${id === this.raiz ? '' : ' Esc volta.'}`;
    return `Mapa do campo com ${REGIOES.length} regiões e ${VAGAS.length - REGIOES.length} distritos. Use as setas para girar e a lista acima para abrir uma região.`;
  });
  dica = computed(() => (!this.foco() ? 'Arraste para girar. Toque em uma região ou distrito para aproximar.' : this.foco()!.startsWith('regiao-') ? 'Toque em um distrito para aproximar.' : this.emVolta().length ? 'Toque em um clube para ver as visitas.' : 'Nenhum clube cadastrado neste distrito.'));
  volta = computed(() => { const v = VAGAS.find((x) => x.id === this.foco()); return v?.tipo === 'distrital' ? `Região ${v.regiao}` : 'Todo o campo'; });
  info = computed(() => {
    const id = this.escolhido();
    if (!id) return null;
    const c = this.clubes();
    if (id === ROOT_ID) return { titulo: 'Coordenação Geral', texto: `${REGIOES.length} regiões · ${VAGAS.length - REGIOES.length} distritos · ${c.length} ${c.length === 1 ? 'clube' : 'clubes'}` };
    const p = this.emVolta().find((x) => x.id === id);
    return p ? { titulo: p.nome, texto: !p.detalhe ? 'Visitas não carregadas' : `${p.detalhe} em ${environment.ano}` } : null;
  });

  constructor() {
    if (this.raiz === undefined) return;
    if (this.raiz) this.carregarVisitas(this.eu.regiao!);
    this.contatos.listar().then(async (l) => {
      this.pessoas.set(l);
      if (this.eu.cargo === 'geral') l.filter((c) => c.ativo && (c.cargo === 'geral' || c.cargo === 'regional')).forEach((c) => this.fotos.pedir(c.uid));
      this.resumos.set(this.eu.cargo === 'distrital' ? {} : await this.campo.resumo(l.filter((c) => c.ativo && c.cargo === 'regional' && (this.eu.cargo === 'geral' || c.regiao === this.eu.regiao))));
    }).catch((e) => this.erro.set(textoErro(e)));
    // As fotos dos distritais só são lidas quando a região (ou o distrito) é aberta.
    effect(() => {
      const id = this.foco(), pessoas = this.pessoas();
      if (id) untracked(() => [id, ...this.emVolta().map((p) => p.id)].forEach((x) => { const l = liderDe(pessoas, x); if (l) this.fotos.pedir(l.uid); }));
    });
  }

  // ---------- Aproximar e voltar ----------
  /** Só abre o que está na linha de coordenação de quem usa. */
  private alcanca(id: string | null) { return this.eu.cargo === 'geral' || id === this.raiz || (this.eu.cargo === 'regional' && VAGAS.some((v) => v.id === id && `regiao-${v.regiao}` === this.raiz)); }
  abrir(id: string | null) {
    if (id === this.foco() || !this.alcanca(id)) return;
    this.partida = { em: performance.now(), de: new Map(this.lugares) };
    this.cam.zoom = 1;
    this.sobre = null;
    this.escolhido.set(null);
    this.foco.set(id);
    if (id) this.carregarVisitas(`regiao-${VAGAS.find((v) => v.id === id)!.regiao}`);
  }
  voltar() {
    const v = VAGAS.find((x) => x.id === this.foco());
    if (v) this.abrir(v.tipo === 'distrital' ? `regiao-${v.regiao}` : null);
  }
  private async carregarVisitas(regiao: string) {
    if (regiao === this.regiaoCarregada) return;
    this.regiaoCarregada = regiao;
    this.visitas.set(null);
    this.erroVisitas.set('');
    try {
      const l = await this.campo.visitas(regiao);
      if (regiao === this.regiaoCarregada) this.visitas.set(l);
    } catch (e) { if (regiao === this.regiaoCarregada) { this.regiaoCarregada = ''; this.erroVisitas.set(textoErro(e)); } }
  }

  // ---------- Desenho ----------
  ngAfterViewInit() {
    if (!this.tela()) return;
    for (let i = 0; i < 120; i++) step(this.g.nodes, this.g.links);
    this.zona.runOutsideAngular(() => {
      const laco = (t: number) => {
        const c = this.tela()!.nativeElement;
        const r = c.getBoundingClientRect();
        // Fora da tela não desenha: economiza bateria no celular.
        if (r.bottom > 0 && r.top < innerHeight && r.width) this.desenhar(c, r.width, r.height, t);
        this.quadro = requestAnimationFrame(laco);
      };
      this.quadro = requestAnimationFrame(laco);
    });
  }
  ngOnDestroy() { cancelAnimationFrame(this.quadro); }

  /** Onde cada ponto deveria estar: no globo ou, com uma região aberta, em volta dela. */
  private destinos(w: number, h: number, t: number): Map<string, Lugar> {
    const m = new Map<string, Lugar>();
    const cam = { ...this.cam, zoom: (this.foco() ? 1 : this.cam.zoom) * encaixe(w, h) };
    for (const n of this.g.nodes) {
      const f = floatOffset(n, t), p = project({ x: n.x + f.x, y: n.y + f.y, z: n.z + f.z }, cam, w, h);
      const r = n.kind === 'root' && this.imagem(ROOT_ID) ? RAIO_FOTO : RAIO[n.kind];
      m.set(n.id, { x: p.x - w / 2, y: p.y - h / 2, r: r * p.scale, a: 1, z: p.z });
    }
    const id = this.foco();
    if (!id) return m;
    // Os outros se afastam a partir do ponto aberto e somem, como numa aproximação.
    const f = { ...m.get(id)! };
    for (const l of m.values()) { l.x = (l.x - f.x) * 3; l.y = (l.y - f.y) * 3; l.r *= 1.8; l.a = 0; }
    const z = this.cam.zoom, centro = Math.max(34, Math.min(56, Math.min(w, h) * 0.12));
    m.set(id, { x: 0, y: 0, r: centro * z, a: 1, z: 0 });
    const lista = this.emVolta(), duplo = lista.length > 8;
    const rx = Math.min(w * 0.38, 290), ry = Math.min(h * 0.35, 200);
    lista.forEach((p, i) => {
      const ang = -Math.PI / 2 + (i / lista.length) * Math.PI * 2;
      // Muitos clubes: alterna entre dois círculos, para os nomes não se encontrarem.
      const k = duplo && i % 2 ? 0.62 : 1;
      m.set(p.id, { x: Math.cos(ang) * rx * k * z, y: (Math.sin(ang) * ry * k + Math.sin(t * 0.0012 + i * 1.7) * 3) * z, r: (p.tipo === 'district' ? 22 : 15) * Math.min(1, w / 420) * z, a: 1, z: 1 });
    });
    return m;
  }

  private desenhar(c: HTMLCanvasElement, w: number, h: number, agora: number) {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
    const x = c.getContext('2d')!;
    x.setTransform(dpr, 0, 0, dpr, 0, 0);
    x.clearRect(0, 0, w, h);
    x.translate(w / 2, h / 2);
    const aberto = this.foco();
    if (!aberto) {
      step(this.g.nodes, this.g.links, this.preso);
      if (!this.calmo && !this.arrasto && !this.sobre) this.cam.yaw += 0.0012;
    }
    const alvo = this.destinos(w, h, this.calmo ? 0 : agora);
    if (this.partida) {
      const k = this.calmo ? 1 : Math.max(0, Math.min(1, (agora - this.partida.em) / VIAGEM));
      const e = k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2;
      if (k < 1) {
        for (const [id, l] of alvo) {
          const d = this.partida.de.get(id) ?? { x: 0, y: 0, r: 0, a: 0, z: 0 };
          alvo.set(id, { x: d.x + (l.x - d.x) * e, y: d.y + (l.y - d.y) * e, r: d.r + (l.r - d.r) * e, a: d.a + (l.a - d.a) * e, z: l.z });
        }
      } else this.partida = null;
    }
    this.lugares = alvo;

    const luz = !aberto && this.sobre ? related(this.g.nodes, this.sobre) : null;
    const forca = (id: string) => alvo.get(id)!.a * (!luz || luz.has(id) ? 1 : 0.18);
    const linhas = [...this.g.links.map((l) => [l.a, l.b]), ...(aberto?.startsWith('distrito-') ? this.emVolta().map((p) => [aberto, p.id]) : [])];
    x.strokeStyle = '#DCE6F7';
    for (const [ia, ib] of linhas) {
      const a = alvo.get(ia)!, b = alvo.get(ib)!, f = Math.min(forca(ia), forca(ib));
      if (f < 0.02) continue;
      x.globalAlpha = f * (luz || aberto ? 0.7 : 0.4);
      x.lineWidth = luz || aberto ? 2 : 1;
      x.beginPath(); x.moveTo(a.x, a.y); x.lineTo(b.x, b.y); x.stroke();
    }

    const volta = new Map(this.emVolta().map((p) => [p.id, p]));
    const pontos: Ponto[] = [...this.g.nodes.map((n) => ({ id: n.id, tipo: n.kind, nome: n.label })), ...[...volta.values()].filter((p) => p.tipo === 'clube')];
    // Do fundo para a frente. A foto da coordenação vem por último, para nenhum ponto cobrir o rosto.
    const fundo = (p: Ponto) => (p.id === ROOT_ID && this.imagem(ROOT_ID) ? -Infinity : alvo.get(p.id)!.z);
    x.textAlign = 'center';
    x.lineJoin = 'round';
    x.imageSmoothingQuality = 'high';
    for (const p of pontos.sort((a, b) => fundo(b) - fundo(a))) {
      const l = alvo.get(p.id)!, f = forca(p.id);
      if (f < 0.02 || l.r < 0.5) continue;
      x.globalAlpha = f;
      this.circulo(x, p, l, volta.get(p.id)?.anel);
      this.nome(x, p, l, volta.get(p.id)?.detalhe, !!luz?.has(p.id));
    }
    x.globalAlpha = 1;
  }

  private circulo(x: CanvasRenderingContext2D, p: Ponto, l: Lugar, anelEmVolta?: string) {
    const disco = (r: number, cor: string) => { x.fillStyle = cor; x.beginPath(); x.arc(l.x, l.y, Math.max(0, r), 0, Math.PI * 2); x.fill(); };
    const noCentro = p.id === this.foco();
    const anel = p.tipo === 'root' ? COR_RAIZ : anelEmVolta ?? (p.tipo === 'region' || noCentro ? FAIXAS[this.medidas().get(p.id)!.faixa].anel : null);
    // Contorno escuro: separa os pontos da paisagem do fundo.
    disco(l.r + 2, p.id === this.escolhido() ? '#fff' : FUNDO);
    disco(l.r, anel ?? COR_DISTRITO);
    if (!anel) return;
    const img = p.tipo === 'clube' ? null : this.imagem(p.id);
    if (p.tipo === 'root' && !img) return;
    const r = l.r * (p.tipo === 'root' ? 0.89 : 0.8);
    disco(r, '#1E3A78');
    if (img) {
      x.save();
      x.beginPath(); x.arc(l.x, l.y, r, 0, Math.PI * 2); x.clip();
      x.drawImage(img, l.x - r, l.y - r, r * 2, r * 2);
      x.restore();
      return;
    }
    // Sem foto: o número da região ou a inicial.
    x.fillStyle = '#fff';
    x.font = `800 ${r * 0.95}px "Plus Jakarta Sans", Inter, sans-serif`;
    x.textBaseline = 'middle';
    x.fillText(p.tipo === 'region' ? p.id.slice(7) : p.nome.charAt(0).toUpperCase(), l.x, l.y + r * 0.06);
    x.textBaseline = 'alphabetic';
  }

  private nome(x: CanvasRenderingContext2D, p: Ponto, l: Lugar, detalhe: string | undefined, aceso: boolean) {
    const aberto = this.foco();
    if (!aberto && p.tipo === 'district' && !aceso && this.cam.zoom <= 1.4) return;
    const m = p.tipo === 'region' && !aberto ? this.medidas().get(p.id)!.pct : null;
    const escreve = (s: string, y: number, peso: number, tam: number) => {
      x.font = `${peso} ${tam}px Inter, sans-serif`;
      x.strokeStyle = FUNDO; x.lineWidth = 4; x.strokeText(s, l.x, y);
      x.fillStyle = '#fff'; x.fillText(s, l.x, y);
    };
    const centro = p.id === aberto, tam = centro ? 15 : p.tipo === 'district' && !aberto ? 11 : 12;
    const y = l.y + l.r + tam + 4;
    escreve((p.tipo === 'clube' ? curto(p.nome, 16) : p.nome) + (m === null ? '' : ` · ${m}%`), y, p.tipo === 'district' && !aberto ? 500 : 700, tam);
    if (detalhe) escreve(detalhe, y + 13, 500, 11);
  }

  // ---------- Toque, mouse e teclado ----------
  private ponto(e: PointerEvent) { const r = this.tela()!.nativeElement.getBoundingClientRect(); return { x: e.clientX - r.left - r.width / 2, y: e.clientY - r.top - r.height / 2 }; }
  private acertar(p: { x: number; y: number }): string | null {
    // A foto da coordenação fica na frente de tudo: um toque nela é sempre nela.
    const raiz = this.lugares.get(ROOT_ID);
    if (!this.foco() && this.imagem(ROOT_ID) && raiz && Math.hypot(raiz.x - p.x, raiz.y - p.y) <= raiz.r) return ROOT_ID;
    let melhor: string | null = null, d = Infinity;
    for (const [id, l] of this.lugares) {
      const k = Math.hypot(l.x - p.x, l.y - p.y);
      if (l.a > 0.5 && k < Math.max(this.foco() ? 24 : 16, l.r + 6) && k < d) { d = k; melhor = id; }
    }
    return melhor;
  }
  pegar(e: PointerEvent) { const p = this.ponto(e); this.arrasto = { no: this.acertar(p), ...p, andou: false }; }
  passar(e: PointerEvent) {
    if (this.arrasto || e.pointerType !== 'mouse') return;
    this.sobre = this.acertar(this.ponto(e));
    this.tela()!.nativeElement.style.cursor = this.sobre && this.sobre !== this.foco() ? 'pointer' : '';
  }
  sair() { this.sobre = null; }

  @HostListener('window:pointermove', ['$event']) mover(e: PointerEvent) {
    const a = this.arrasto;
    if (!a) return;
    const p = this.ponto(e);
    if (!a.andou && Math.hypot(p.x - a.x, p.y - a.y) < 4) return;
    a.andou = true;
    if (this.foco()) return;
    const no: BrainNode | undefined = this.g.nodes.find((n) => n.id === a.no);
    if (no && no.kind !== 'root' && e.pointerType === 'mouse') {
      const { clientWidth: w, clientHeight: h } = this.tela()!.nativeElement;
      const cam = { ...this.cam, zoom: this.cam.zoom * encaixe(w, h) };
      this.preso.add(no.id);
      Object.assign(no, unproject(p.x + w / 2, p.y + h / 2, project(no, cam, w, h).z, cam, w, h), { vx: 0, vy: 0, vz: 0 });
    } else {
      this.cam.yaw += (p.x - a.x) * 0.008;
      this.cam.pitch = Math.max(-1.5, Math.min(1.5, this.cam.pitch + (p.y - a.y) * 0.008));
    }
    a.x = p.x; a.y = p.y;
  }
  @HostListener('window:pointercancel') cancelar() { this.arrasto = null; this.preso.clear(); }
  @HostListener('window:pointerup') soltar() {
    const a = this.arrasto;
    this.cancelar();
    if (!a || a.andou) return;
    if (a.no && a.no !== this.foco() && VAGAS.some((v) => v.id === a.no)) this.abrir(a.no);
    else this.escolhido.set(a.no === this.foco() ? null : a.no);
  }
  tecla(e: KeyboardEvent) {
    const giro: Record<string, () => void> = {
      ArrowLeft: () => (this.cam.yaw -= 0.15), ArrowRight: () => (this.cam.yaw += 0.15), ArrowUp: () => (this.cam.pitch = Math.max(-1.5, this.cam.pitch - 0.15)), ArrowDown: () => (this.cam.pitch = Math.min(1.5, this.cam.pitch + 0.15)),
      '+': () => this.zoom(1.15), '-': () => this.zoom(1 / 1.15), Escape: () => this.voltar(),
    };
    if (giro[e.key]) { e.preventDefault(); giro[e.key](); }
  }
  zoom(f: number) { this.cam.zoom = this.foco() ? Math.max(0.7, Math.min(1.5, this.cam.zoom * f)) : clampZoom(this.cam.zoom * f); }
  centralizar() { this.cam = { ...INICIO }; this.escolhido.set(null); }
}
