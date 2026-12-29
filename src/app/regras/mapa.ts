/**
 * Núcleo do "cérebro" da estrutura do campo: grafo 3D (coordenação no centro → regiões → distritos),
 * simulação de forças, câmera giratória e projeção em perspectiva. Sem DOM: o componente só desenha.
 */

export type NodeKind = 'root' | 'region' | 'district';

export interface Vec { x: number; y: number; z: number }

export interface BrainNode extends Vec {
  id: string;
  label: string;
  kind: NodeKind;
  /** Região do distrito; da região, a raiz; da raiz, nenhum. */
  parent: string | null;
  vx: number;
  vy: number;
  vz: number;
  /** Fase da flutuação: cada nó balança fora de sincronia com os outros. */
  phase: number;
}

export interface BrainLink { a: string; b: string; rest: number }

export interface Camera { yaw: number; pitch: number; roll: number; zoom: number }

export interface StructureLike {
  regions: { id: string; name: string }[];
  districts: { id: string; name: string; regionId: string }[];
}

export const ROOT_ID = '__root__';
export const FOCAL = 700;
export const ZOOM_MIN = 0.4;
export const ZOOM_MAX = 2.5;
const REGION_DIST = 190;
const DISTRICT_DIST = 85;
const GOLDEN = Math.PI * (3 - Math.sqrt(5));

/** i-ésimo de n pontos bem espalhados numa esfera de raio r (espiral de Fibonacci). */
export function spherePoint(i: number, n: number, r: number): Vec {
  const y = n === 1 ? 0 : 1 - (i / (n - 1)) * 2;
  const rad = Math.sqrt(1 - y * y);
  const t = GOLDEN * i;
  return { x: Math.cos(t) * rad * r, y: y * r, z: Math.sin(t) * rad * r };
}

const node = (id: string, label: string, kind: NodeKind, parent: string | null, p: Vec, phase: number): BrainNode => ({
  id, label, kind, parent, ...p, vx: 0, vy: 0, vz: 0, phase,
});

/** Monta o grafo. Distrito de região inexistente fica ligado direto à coordenação. */
export function buildGraph(s: StructureLike, rootLabel: string): { nodes: BrainNode[]; links: BrainLink[] } {
  const nodes: BrainNode[] = [node(ROOT_ID, rootLabel, 'root', null, { x: 0, y: 0, z: 0 }, 0)];
  const links: BrainLink[] = [];
  const at = new Map<string, Vec>([[ROOT_ID, { x: 0, y: 0, z: 0 }]]);
  s.regions.forEach((r, i) => {
    const p = spherePoint(i, s.regions.length, REGION_DIST);
    at.set(r.id, p);
    nodes.push(node(r.id, r.name, 'region', ROOT_ID, p, i * 1.7));
    links.push({ a: ROOT_ID, b: r.id, rest: REGION_DIST });
  });
  s.districts.forEach((d, i) => {
    const parent = at.has(d.regionId) ? d.regionId : ROOT_ID;
    const base = at.get(parent)!;
    const siblings = s.districts.filter((x) => x.regionId === d.regionId);
    const off = spherePoint(siblings.indexOf(d), siblings.length + 1, DISTRICT_DIST);
    // Empurra o distrito para fora (longe do centro), como galhos saindo da região.
    const p = { x: base.x * 1.35 + off.x, y: base.y * 1.35 + off.y, z: base.z * 1.35 + off.z };
    nodes.push(node(d.id, d.name, 'district', parent, p, 3 + i * 2.3));
    links.push({ a: parent, b: d.id, rest: parent === ROOT_ID ? REGION_DIST : DISTRICT_DIST });
  });
  return { nodes, links };
}

/**
 * Um passo da simulação: repulsão entre todos, molas nas ligações, leve atração ao centro e atrito.
 * A raiz fica presa no centro; os nós em "pinned" (sendo arrastados) não se mexem pela física.
 */
export function step(nodes: BrainNode[], links: BrainLink[], pinned: ReadonlySet<string> = new Set()): void {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  for (let i = 0; i < nodes.length; i++) {
    for (let j = i + 1; j < nodes.length; j++) {
      const a = nodes[i];
      const b = nodes[j];
      const dx = a.x - b.x;
      const dy = a.y - b.y;
      const dz = a.z - b.z;
      const d2 = Math.max(dx * dx + dy * dy + dz * dz, 100);
      const f = 1800 / d2 / Math.sqrt(d2);
      a.vx += dx * f; a.vy += dy * f; a.vz += dz * f;
      b.vx -= dx * f; b.vy -= dy * f; b.vz -= dz * f;
    }
  }
  for (const l of links) {
    const a = byId.get(l.a)!;
    const b = byId.get(l.b)!;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dz = b.z - a.z;
    const d = Math.max(Math.hypot(dx, dy, dz), 0.01);
    const f = ((d - l.rest) / d) * 0.03;
    a.vx += dx * f; a.vy += dy * f; a.vz += dz * f;
    b.vx -= dx * f; b.vy -= dy * f; b.vz -= dz * f;
  }
  for (const n of nodes) {
    if (n.kind === 'root' || pinned.has(n.id)) {
      n.vx = n.vy = n.vz = 0;
      if (n.kind === 'root') n.x = n.y = n.z = 0;
      continue;
    }
    n.vx = (n.vx - n.x * 0.0015) * 0.82;
    n.vy = (n.vy - n.y * 0.0015) * 0.82;
    n.vz = (n.vz - n.z * 0.0015) * 0.82;
    n.x += n.vx; n.y += n.vy; n.z += n.vz;
  }
}

/** Gira um ponto pela câmera: yaw (eixo vertical), depois pitch (horizontal), depois roll (profundidade). */
export function rotate(p: Vec, c: Camera): Vec {
  const cy = Math.cos(c.yaw), sy = Math.sin(c.yaw);
  const x1 = p.x * cy + p.z * sy;
  const z1 = -p.x * sy + p.z * cy;
  const cp = Math.cos(c.pitch), sp = Math.sin(c.pitch);
  const y2 = p.y * cp - z1 * sp;
  const z2 = p.y * sp + z1 * cp;
  const cr = Math.cos(c.roll), sr = Math.sin(c.roll);
  return { x: x1 * cr - y2 * sr, y: x1 * sr + y2 * cr, z: z2 };
}

/** O inverso de rotate: de volta do espaço da câmera para o mundo. */
export function unrotate(p: Vec, c: Camera): Vec {
  const cr = Math.cos(c.roll), sr = Math.sin(c.roll);
  const x1 = p.x * cr + p.y * sr;
  const y2 = -p.x * sr + p.y * cr;
  const cp = Math.cos(c.pitch), sp = Math.sin(c.pitch);
  const y = y2 * cp + p.z * sp;
  const z1 = -y2 * sp + p.z * cp;
  const cy = Math.cos(c.yaw), sy = Math.sin(c.yaw);
  return { x: x1 * cy - z1 * sy, y, z: x1 * sy + z1 * cy };
}

export interface Projected { x: number; y: number; z: number; scale: number }

/** Posição na tela (w × h) com perspectiva; "scale" encolhe o que está longe. */
export function project(p: Vec, c: Camera, w: number, h: number): Projected {
  const r = rotate(p, c);
  const scale = (FOCAL / Math.max(FOCAL + r.z, 50)) * c.zoom;
  return { x: w / 2 + r.x * scale, y: h / 2 + r.y * scale, z: r.z, scale };
}

/** Ponto da tela, na profundidade z da câmera, de volta para o mundo (para arrastar um nó). */
export function unproject(sx: number, sy: number, z: number, c: Camera, w: number, h: number): Vec {
  const scale = (FOCAL / Math.max(FOCAL + z, 50)) * c.zoom;
  return unrotate({ x: (sx - w / 2) / scale, y: (sy - h / 2) / scale, z }, c);
}

/** Deslocamento da flutuação no instante t (ms). */
export function floatOffset(n: Pick<BrainNode, 'phase' | 'kind'>, t: number): Vec {
  if (n.kind === 'root') return { x: 0, y: Math.sin(t * 0.0011) * 4, z: 0 };
  const a = 7;
  return { x: Math.sin(t * 0.0007 + n.phase) * a, y: Math.cos(t * 0.0009 + n.phase * 1.3) * a, z: Math.sin(t * 0.0005 + n.phase * 0.7) * a };
}

/** O que acende junto com o nó: a raiz acende tudo; a região, ela e seus distritos; o distrito, ele e sua região. */
export function related(nodes: BrainNode[], id: string): Set<string> {
  const n = nodes.find((x) => x.id === id);
  if (!n) return new Set();
  if (n.kind === 'root') return new Set(nodes.map((x) => x.id));
  if (n.kind === 'region') return new Set([ROOT_ID, n.id, ...nodes.filter((x) => x.parent === n.id).map((x) => x.id)]);
  return new Set([n.id, n.parent!]);
}

export const clampZoom = (z: number) => Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, z));

/** Lugar do i-ésimo de n clubes, em volta do seu distrito e para fora do globo. */
export function clubPoint(d: Vec, i: number, n: number): Vec {
  const m = Math.max(Math.hypot(d.x, d.y, d.z), 1), k = 1 + 30 / m, o = spherePoint(i, n + 1, 32);
  return { x: d.x * k + o.x, y: d.y * k + o.y, z: d.z * k + o.z };
}
