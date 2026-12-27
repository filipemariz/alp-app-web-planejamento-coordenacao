import { AfterViewInit, ChangeDetectionStrategy, Component, ElementRef, HostListener, NgZone, OnDestroy, computed, effect, inject, input, signal, untracked, viewChild } from '@angular/core';
import { environment } from '../../../environments/environment';
import { AuthService } from '../../core/auth.service';
import { CampoService, Relato, ResumoRegional } from '../../core/campo.service';
import { ContatosService } from '../../core/contatos.service';
import { textoErro } from '../../core/erros';
import { FotoPerfilService } from '../../core/foto-perfil.service';
import { Clube, Contato } from '../../core/models';
import { REGIOES, VAGAS } from '../../data/regioes';
import { Medida, chaveClube, medir } from '../../regras/campo';
import { BrainNode, Camera, ROOT_ID, buildGraph, clampZoom, clubPoint, floatOffset, project, related, step, unproject } from '../../regras/mapa';
import { IcoComponent } from '../../ui/ico.component';
import { PainelCampoComponent, liderDe } from './painel-campo.component';

const INICIO: Camera = { yaw: 0.6, pitch: -0.35, roll: 0, zoom: 1 };
const RAIO = { root: 32, region: 21, district: 9.5, clube: 5.5 } as const;
/** Com a foto, o círculo da coordenação cresce para o rosto aparecer */
const RAIO_FOTO = 44;
/** Cada nível tem a sua cor, tirada do arco-íris da logo (iguais a --nivel-* em tokens.css). A situação das visitas aparece em porcentagem e no painel. */
const NIVEL = { root: '#F2C929', region: '#D93A33', district: '#F9D43A', clube: '#5FC46E' } as const;
const FUNDO = '#1B4F8A';
const TINTA = '#123A68';
/** Duração da aproximação, em ms */
const VIAGEM = 700;

/** Reduz o desenho para caber em quadros pequenos */
const encaixe = (w: number, h: number) => Math.min(1, w / 760, h / 760);
/** Em quadros largos o globo se abre para os lados e ocupa a tela toda */
const largura = (w: number, h: number) => Math.max(1, Math.min(2, (w / h) * 0.95));
const curto = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

/** Onde um ponto está na tela, a partir do centro do quadro */
interface Lugar { x: number; y: number; r: number; a: number; z: number }
interface Ponto { id: string; tipo: keyof typeof NIVEL; nome: string; detalhe?: string }
/** Quem está ligado a quem, com a cor do nível de baixo */
interface Fio { a: string; b: string; tipo: Ponto['tipo'] }

/**
 * Mapa do campo. De longe, um globo 3D: coordenação no centro, regiões em volta, distritos saindo delas e os clubes de cada distrito.
 * Cada um vê os seus liderados: o geral, todo o campo; o regional, a sua região; o distrital, os clubes do seu distrito.
 * Ao abrir uma região (ou distrito), ela vai para o centro com os seus distritos (ou clubes) em volta, e o painel mostra as métricas.
 */
@Component({
  selector: 'app-mapa',
  standalone: true,
  imports: [PainelCampoComponent, IcoComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: [`
    :host { display: block; color: #fff; background: var(--azul-escuro); }
    .linha { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px 24px; padding: 18px var(--e-4); }
    .linha h2 { margin: 0; color: #fff; font-size: var(--t-20); font-weight: 700; }
    .linha select { width: auto; max-width: 100%; border: 0; }
    .linha > .acoes-linha { min-width: 0; }
    .tudo > * { min-width: 0; }
    .q { position: relative; height: 460px; overflow: hidden; isolation: isolate; }
    /* Paisagem do emblema da ALP, quase apagada */
    .paisagem { position: absolute; z-index: -1; inset: 0; opacity: .13; pointer-events: none; background: url('/ilustra/cena.svg') center bottom / max(100%, 620px) auto no-repeat; }
    canvas { position: absolute; inset: 0; display: block; width: 100%; height: 100%; cursor: grab; touch-action: pan-y; }
    canvas.fixo { cursor: default; }
    canvas:focus-visible { outline-color: var(--ambar-base); outline-offset: -3px; }
    .topo { position: absolute; left: 12px; top: 0; right: 12px; display: flex; pointer-events: none; }
    .info { padding: 8px 14px; border-radius: var(--raio-card); background: #fff; color: var(--texto); font-size: .88rem; }
    ul { display: flex; flex-wrap: wrap; gap: 6px 22px; margin: 0; padding: 0; list-style: none; font-size: .95rem; }
    li { display: inline-flex; align-items: center; gap: 8px; }
    li i { flex: none; width: 14px; height: 14px; border-radius: 50%; background: var(--c); box-shadow: 0 0 0 2px var(--b, var(--azul-noite)); }
    .dica { flex: 1 1 100%; margin: 0; font-size: var(--t-14); }
    .botao { min-width: 44px; background: #fff; }
    app-painel-campo { padding: 0 var(--e-4) var(--e-4); color: var(--texto); }
    @media (min-width: 900px) { .linha { padding-inline: 48px; } .q { height: 640px; } app-painel-campo { padding-inline: 48px; } }
    @media (min-width: 1100px) { .tudo.aberto { display: grid; grid-template-columns: minmax(0, 1fr) 430px; align-items: start; } /* O painel rola por dentro, na altura do mapa */ .tudo.aberto app-painel-campo { max-height: 640px; padding-left: 0; overflow-y: auto; scrollbar-width: thin; scrollbar-color: rgba(255, 255, 255, .5) transparent; } }
  `],
  template: `
  <div class="linha">
    <h2>Nosso campo</h2>
    @if (raiz !== undefined && eu.cargo !== 'distrital') { <div class="acoes-linha">
      @if (foco() !== raiz) { <button type="button" class="btn amarelo" (click)="voltar()"><app-ico nome="arrow-left" folha="icones-correio" />{{ volta() }}</button> }
      <select aria-label="Ir para uma região ou distrito" [value]="foco() ?? ''" (change)="abrir($any($event.target).value || null)">
        @if (raiz === null) { <option value="" [selected]="!foco()">Todo o campo</option> }
        @for (r of regioes; track r.id) { <optgroup [label]="r.nome"><option [value]="r.id" [selected]="foco() === r.id">{{ r.nome }}</option>@for (d of r.distritos; track d.id) { <option [value]="d.id" [selected]="foco() === d.id">Distrito {{ d.rotulo }}</option> }</optgroup> }
      </select>
    </div> }
  </div>
  @if (raiz === undefined) { <p class="linha" style="margin:0;padding-top:0">Seu cadastro ainda não tem uma região ou distrito. Peça à coordenação geral para completar.</p> } @else {
  <div class="tudo" [class.aberto]="foco()">
    <div class="q">
      <div class="paisagem" aria-hidden="true"></div>
      <canvas #tela tabindex="0" role="img" [class.fixo]="foco()" [attr.aria-label]="descricao()" (pointerdown)="pegar($event)" (pointermove)="passar($event)" (pointerleave)="sair()" (keydown)="tecla($event)"></canvas>
      <div class="topo">@if (info(); as i) { <div class="info" role="status"><b>{{ i.titulo }}</b><br>{{ i.texto }}</div> }</div>
    </div>
    @if (foco(); as id) {
      <app-painel-campo [id]="id" [clubes]="clubes()" [pessoas]="pessoas()" [visitas]="visitas()" [erroVisitas]="erroVisitas()" [resumo]="resumoDe(id)" [medida]="medida" (abrir)="abrir($event)" />
    }
  </div>
  <div class="linha">
    <ul aria-label="Cores do mapa">@for (l of legenda(); track l.nome) { <li><i [style.--c]="l.cor" [style.--b]="l.borda"></i>{{ l.nome }}</li> }</ul>
    @if (!foco()) { <div class="acoes-linha"><button type="button" class="btn sec botao" aria-label="Aproximar" (click)="zoom(1.2)">+</button><button type="button" class="btn sec botao" aria-label="Afastar" (click)="zoom(1 / 1.2)">−</button><button type="button" class="btn sec botao" (click)="centralizar()">Centralizar</button></div> }
    <p class="dica">{{ dica() }}</p>
    @if (erro()) { <div class="erro" role="alert" style="flex:1 1 100%;margin:0">{{ erro() }}</div> }
  </div> }`,
})
export class MapaComponent implements AfterViewInit, OnDestroy {
  readonly clubes = input<Clube[]>([]);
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
  /** Só os níveis que aparecem na tela */
  legenda = computed(() => {
    const id = this.foco();
    return [
      ...(id ? [] : [{ nome: 'Coordenação geral', cor: `radial-gradient(circle, ${NIVEL.root} 0 45%, #fff 50%)`, borda: '#fff' }]),
      ...(id?.startsWith('distrito-') ? [] : [{ nome: 'Região', cor: NIVEL.region, borda: '#fff' }]),
      { nome: 'Distrito', cor: NIVEL.district, borda: undefined }, { nome: 'Clube', cor: NIVEL.clube, borda: undefined },
    ];
  });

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
  /** Visitas de quem coordena, comparadas com a meta. Aparece em porcentagem ao lado do nome e em cor no painel. */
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
  private emVolta = computed<Ponto[]>(() => {
    const id = this.foco();
    if (!id) return [];
    const conta = (k: number) => `${k} ${k === 1 ? 'clube' : 'clubes'}`;
    if (id.startsWith('regiao-')) {
      return this.regioes.find((r) => r.id === id)!.distritos.map((d) => {
        const m = this.medidas().get(d.id)!;
        return { id: d.id, tipo: 'district', nome: d.rotulo, detalhe: `${conta(this.clubes().filter((c) => c.distritoId === d.id).length)}${m.pct === null ? '' : ` · ${m.pct}%`}` };
      });
    }
    return this.clubes().filter((c) => c.distritoId === id).map((c) => {
      if (!this.visitas()) return { id: c.id, tipo: 'clube', nome: c.nome };
      const n = this.visitasDoClube(c.nome);
      return { id: c.id, tipo: 'clube', nome: c.nome, detalhe: `${n} ${n === 1 ? 'visita' : 'visitas'}` };
    });
  });

  /** Clubes que aparecem como pontos menores: no globo, todos; com uma região aberta, os dela. */
  private pontosClube = computed(() => {
    const id = this.foco();
    if (id?.startsWith('distrito-')) return [];
    const porDistrito = new Map<string, Clube[]>();
    for (const c of this.clubes()) if (VAGAS.some((v) => v.id === c.distritoId) && (!id || c.regiao === id)) porDistrito.set(c.distritoId, [...(porDistrito.get(c.distritoId) ?? []), c]);
    return [...porDistrito].flatMap(([distrito, l]) => l.map((c, i) => ({ id: c.id, nome: c.nome, distrito, i, n: l.length })));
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
    return `Mapa do campo com ${REGIOES.length} regiões, ${VAGAS.length - REGIOES.length} distritos e ${this.clubes().length} clubes. Use as setas para girar e a lista acima para abrir uma região.`;
  });
  dica = computed(() => (!this.foco() ? 'Arraste para girar. Toque em uma região ou distrito para aproximar, ou em um clube para ver o nome. A porcentagem é a das visitas feitas.' : this.foco()!.startsWith('regiao-') ? 'Toque em um distrito para aproximar ou em um clube para ver o nome.' : this.emVolta().length ? 'Toque em um clube para ver as visitas.' : 'Nenhum clube cadastrado neste distrito.'));
  volta = computed(() => { const v = VAGAS.find((x) => x.id === this.foco()); return v?.tipo === 'distrital' ? `Região ${v.regiao}` : 'Todo o campo'; });
  info = computed(() => {
    const id = this.escolhido();
    if (!id) return null;
    const c = this.clubes();
    if (id === ROOT_ID) return { titulo: 'Coordenação Geral', texto: `${REGIOES.length} regiões · ${VAGAS.length - REGIOES.length} distritos · ${c.length} ${c.length === 1 ? 'clube' : 'clubes'}` };
    const p = this.emVolta().find((x) => x.id === id);
    const k = this.pontosClube().find((x) => x.id === id);
    if (k) { const v = VAGAS.find((x) => x.id === k.distrito)!; return { titulo: k.nome, texto: `${v.nome} · Região ${v.regiao}` }; }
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
    const zoom = this.foco() ? 1 : this.cam.zoom, cam = { ...this.cam, zoom: zoom * encaixe(w, h) }, abre = largura(w, h);
    // Os círculos encolhem menos que as distâncias, para continuarem legíveis no celular.
    const escala = Math.max(0.72, encaixe(w, h)) / encaixe(w, h);
    const mundo = new Map<string, { x: number; y: number; z: number }>();
    for (const n of this.g.nodes) {
      const f = floatOffset(n, t), q = { x: n.x + f.x, y: n.y + f.y, z: n.z + f.z }, p = project(q, cam, w, h);
      mundo.set(n.id, q);
      const r = n.kind === 'root' && this.imagem(ROOT_ID) ? RAIO_FOTO : RAIO[n.kind];
      m.set(n.id, { x: (p.x - w / 2) * abre, y: p.y - h / 2, r: r * p.scale * escala, a: 1, z: p.z });
    }
    const clubes = this.pontosClube();
    for (const c of clubes) {
      const p = project(clubPoint(mundo.get(c.distrito)!, c.i, c.n), cam, w, h);
      m.set(c.id, { x: (p.x - w / 2) * abre, y: p.y - h / 2, r: RAIO.clube * p.scale * escala, a: 1, z: p.z });
    }
    const id = this.foco();
    if (!id) return m;
    // Os outros se afastam a partir do ponto aberto e somem, como numa aproximação.
    const f = { ...m.get(id)! };
    for (const l of m.values()) { l.x = (l.x - f.x) * 3; l.y = (l.y - f.y) * 3; l.r *= 1.8; l.a = 0; }
    const z = this.cam.zoom, centro = Math.max(34, Math.min(56, Math.min(w, h) * 0.12));
    m.set(id, { x: 0, y: 0, r: centro * z, a: 1, z: 0 });
    const lista = this.emVolta(), duplo = lista.length > 8;
    const rx = Math.min(w * 0.38, 420), ry = Math.min(h * 0.35, 200);
    lista.forEach((p, i) => {
      const ang = -Math.PI / 2 + (i / lista.length) * Math.PI * 2;
      // Muitos clubes: alterna entre dois círculos, para os nomes não se encontrarem.
      const k = duplo && i % 2 ? 0.62 : 1;
      m.set(p.id, { x: Math.cos(ang) * rx * k * z, y: (Math.sin(ang) * ry * k + Math.sin(t * 0.0012 + i * 1.7) * 3) * z, r: (p.tipo === 'district' ? 22 : 15) * Math.min(1, w / 420) * z, a: 1, z: 1 });
    });
    // Com a região aberta, os clubes ficam em leque acima de cada distrito; o nome vem embaixo.
    for (const c of clubes) {
      const d = m.get(c.distrito)!, passo = Math.min(0.5, 2.8 / Math.max(1, c.n - 1)), ang = -Math.PI / 2 + (c.i - (c.n - 1) / 2) * passo, raio = d.r + 15 * z;
      m.set(c.id, { x: d.x + Math.cos(ang) * raio, y: d.y + Math.sin(ang) * raio, r: 5.5 * Math.min(1, w / 420) * z, a: 1, z: 2 });
    }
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
      if (!this.calmo && !this.arrasto && !this.sobre) this.cam.yaw += 0.0007;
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

    const clubes = this.pontosClube(), doClube = clubes.find((c) => c.id === this.sobre);
    const luz = !aberto && this.sobre ? related(this.g.nodes, doClube?.distrito ?? this.sobre) : null;
    if (luz) { if (doClube) luz.add(doClube.id); else clubes.forEach((c) => luz.has(c.distrito) && c.distrito !== ROOT_ID && luz.add(c.id)); }
    const forca = (id: string) => alvo.get(id)!.a * (!luz || luz.has(id) ? 1 : 0.18);
    const fios: Fio[] = [
      ...clubes.map((c): Fio => ({ a: c.distrito, b: c.id, tipo: 'clube' })),
      ...this.g.links.map((l): Fio => ({ a: l.a, b: l.b, tipo: l.a === ROOT_ID ? 'region' : 'district' })),
      ...(aberto?.startsWith('distrito-') ? this.emVolta().map((p): Fio => ({ a: aberto, b: p.id, tipo: 'clube' })) : []),
    ];
    for (const { a: ia, b: ib, tipo } of fios) {
      const a = alvo.get(ia)!, b = alvo.get(ib)!, f = Math.min(forca(ia), forca(ib));
      if (f < 0.02) continue;
      x.strokeStyle = tipo === 'region' ? '#fff' : NIVEL[tipo];
      x.globalAlpha = f * (luz || aberto ? 0.8 : 0.6);
      x.lineWidth = tipo === 'region' ? 2 : 1.3;
      x.beginPath(); x.moveTo(a.x, a.y); x.lineTo(b.x, b.y); x.stroke();
    }

    const volta = new Map(this.emVolta().map((p) => [p.id, p]));
    const pontos: Ponto[] = [...this.g.nodes.map((n) => ({ id: n.id, tipo: n.kind, nome: n.label })), ...clubes.map((c): Ponto => ({ id: c.id, tipo: 'clube', nome: c.nome })), ...[...volta.values()].filter((p) => p.tipo === 'clube')];
    // Do fundo para a frente. A foto da coordenação vem por último, para nenhum ponto cobrir o rosto.
    const fundo = (p: Ponto) => (p.id === ROOT_ID && this.imagem(ROOT_ID) ? -Infinity : alvo.get(p.id)!.z);
    x.textAlign = 'center';
    x.lineJoin = 'round';
    x.imageSmoothingQuality = 'high';
    for (const p of pontos.sort((a, b) => fundo(b) - fundo(a))) {
      const l = alvo.get(p.id)!, f = forca(p.id);
      if (f < 0.02 || l.r < 0.5) continue;
      x.globalAlpha = f;
      this.circulo(x, p, l);
    }
    // Os nomes vêm por cima de tudo. No globo, o de cada distrito só aparece onde há espaço.
    const cabem = aberto ? null : this.nomesQueCabem(x, pontos, alvo, w, h);
    for (const p of pontos) {
      const l = alvo.get(p.id)!, f = forca(p.id);
      if (f < 0.02 || l.r < 0.5) continue;
      if (p.tipo === 'clube' && !volta.has(p.id) && p.id !== this.sobre && p.id !== this.escolhido()) continue;
      let a = f;
      if (cabem && (p.tipo === 'district' || p.tipo === 'region')) {
        const quer = luz?.has(p.id) || (!luz && cabem.has(p.id)) ? 1 : 0, antes = this.brilho.get(p.id) ?? quer;
        this.brilho.set(p.id, this.calmo ? quer : antes + (quer - antes) * 0.12);
        a *= this.brilho.get(p.id)!;
      }
      if (a < 0.03) continue;
      x.globalAlpha = a;
      this.nome(x, p, l, volta.get(p.id)?.detalhe);
    }
    x.globalAlpha = 1;
  }

  /** Quanto do nome de cada distrito está aparecendo: some e volta devagar enquanto o globo gira */
  private brilho = new Map<string, number>();
  private nomesQueCabem(x: CanvasRenderingContext2D, pontos: Ponto[], alvo: Map<string, Lugar>, w: number, h: number): Set<string> {
    const cabem = new Set<string>();
    const soRegioes = w < 640 && this.cam.zoom <= 1.4;
    const caixas: [number, number, number, number][] = [], grandes = new Set<number>();
    const caixa = (p: Ponto): [number, number, number, number] => {
      const l = alvo.get(p.id)!, tam = p.tipo === 'district' ? 12 : 14;
      x.font = `600 ${tam}px Inter, sans-serif`;
      const pct = p.tipo === 'region' ? this.medidas().get(p.id)!.pct : null;
      const m = x.measureText((w < 640 && p.tipo === 'region' ? '' : p.nome) + (pct === null ? '' : ` · ${pct}%`)).width / 2 + 3;
      return [l.x - m, l.y + l.r + 2, l.x + m, l.y + l.r + tam + 6];
    };
    for (const p of pontos) if (p.tipo !== 'clube') { const l = alvo.get(p.id)!; if (p.tipo !== 'district') grandes.add(caixas.length); if (p.tipo === 'root') grandes.add(caixas.length + 1); caixas.push([l.x - l.r, l.y - l.r, l.x + l.r, l.y + l.r]); if (p.tipo === 'root') caixas.push(caixa(p)); }
    // O nome da região só foge de outras regiões e da coordenação; o do distrito foge de todos.
    const circulos = caixas.length;
    // Quem já aparecia tem preferência, para os nomes não piscarem; depois, quem está mais perto.
    const fila = pontos.filter((p) => p.tipo === 'region' || (p.tipo === 'district' && !soRegioes)).sort((a, b) => Number(b.tipo === 'region') - Number(a.tipo === 'region') || (this.brilho.get(b.id) ?? 0) - (this.brilho.get(a.id) ?? 0) || alvo.get(a.id)!.z - alvo.get(b.id)!.z);
    for (const p of fila) {
      const c = caixa(p);
      if (c[0] < -w / 2 || c[2] > w / 2 || c[3] > h / 2 || caixas.some((o, i) => !(p.tipo === 'region' && i < circulos && !grandes.has(i)) && c[0] < o[2] && c[2] > o[0] && c[1] < o[3] && c[3] > o[1])) continue;
      caixas.push(c);
      cabem.add(p.id);
    }
    return cabem;
  }

  private circulo(x: CanvasRenderingContext2D, p: Ponto, l: Lugar) {
    const disco = (r: number, cor: string) => { x.fillStyle = cor; x.beginPath(); x.arc(l.x, l.y, Math.max(0, r), 0, Math.PI * 2); x.fill(); };
    const cor = NIVEL[p.tipo], branca = p.tipo === 'region' || p.tipo === 'root' || p.id === this.escolhido();
    disco(l.r + (branca ? 2.5 : 1.5), branca ? '#fff' : TINTA);
    disco(l.r, cor);
    const img = p.tipo === 'clube' ? null : this.imagem(p.id);
    if (img && (p.tipo !== 'district' || p.id === this.foco() || l.r > 14)) {
      const r = l.r * (p.tipo === 'root' ? 0.9 : 0.82);
      x.save();
      x.beginPath(); x.arc(l.x, l.y, r, 0, Math.PI * 2); x.clip();
      x.drawImage(img, l.x - r, l.y - r, r * 2, r * 2);
      x.restore();
      return;
    }
    // Sem foto: a coordenação é o sol da logo; a região, o número; os outros, a inicial quando há espaço.
    if (p.tipo === 'root') {
      disco(l.r, '#fff');
      x.fillStyle = '#E5B82E';
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2, ponta = l.r * 0.86, base = l.r * 0.5;
        x.beginPath(); x.moveTo(l.x + Math.cos(a) * ponta, l.y + Math.sin(a) * ponta);
        x.lineTo(l.x + Math.cos(a - 0.26) * base, l.y + Math.sin(a - 0.26) * base); x.lineTo(l.x + Math.cos(a + 0.26) * base, l.y + Math.sin(a + 0.26) * base); x.fill();
      }
      disco(l.r * 0.5, cor);
      return;
    }
    if (p.tipo !== 'region' && l.r < 13) return;
    x.fillStyle = p.tipo === 'region' ? '#fff' : TINTA;
    x.font = `700 ${l.r * 0.95}px "Plus Jakarta Sans", Inter, sans-serif`;
    x.textBaseline = 'middle';
    x.fillText(p.tipo === 'region' ? p.id.slice(7) : p.nome.charAt(0).toUpperCase(), l.x, l.y + l.r * 0.06);
    x.textBaseline = 'alphabetic';
  }

  private nome(x: CanvasRenderingContext2D, p: Ponto, l: Lugar, detalhe: string | undefined) {
    const aberto = this.foco();
    const m = p.tipo === 'region' && !aberto ? this.medidas().get(p.id)!.pct : null;
    const escreve = (s: string, y: number, peso: number, tam: number) => {
      x.font = `${peso} ${tam}px Inter, sans-serif`;
      x.strokeStyle = FUNDO; x.lineWidth = 4; x.strokeText(s, l.x, y);
      x.fillStyle = '#fff'; x.fillText(s, l.x, y);
    };
    const centro = p.id === aberto, tam = centro ? 16 : p.tipo === 'district' || p.tipo === 'clube' ? 12 : 14;
    const y = l.y + l.r + tam + 4;
    // No celular o número dentro do círculo já diz qual é a região.
    const estreito = !aberto && p.tipo === 'region' && x.canvas.clientWidth < 640;
    const texto = estreito ? (m === null ? '' : `${m}%`) : (p.tipo === 'clube' ? curto(p.nome, 22) : p.nome) + (m === null ? '' : ` · ${m}%`);
    if (texto) escreve(texto, y, p.tipo === 'district' && !aberto ? 500 : 700, tam);
    if (detalhe) escreve(detalhe, y + 14, 500, 12);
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
      if (l.a > 0.5 && k < (this.g.nodes.some((n) => n.id === id) ? Math.max(this.foco() ? 24 : 16, l.r + 6) : Math.max(l.r + 6, this.foco() && !this.pontosClube().length ? 24 : 12)) && k < d) { d = k; melhor = id; }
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
      const cam = { ...this.cam, zoom: this.cam.zoom * encaixe(w, h) }, px = p.x / largura(w, h);
      this.preso.add(no.id);
      Object.assign(no, unproject(px + w / 2, p.y + h / 2, project(no, cam, w, h).z, cam, w, h), { vx: 0, vy: 0, vz: 0 });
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
