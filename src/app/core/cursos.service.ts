import { Injectable, inject } from '@angular/core';
import { collection, deleteDoc, doc, getDocs, orderBy, query, writeBatch } from 'firebase/firestore';
import { codigoVideo } from '../regras/youtube';
import { AuthService } from './auth.service';
import { ComunidadeService } from './comunidade.service';
import { entrada, formulario, lerLista } from './esquemas/base';
import { curso, cursoEntrada } from './esquemas/dados';
import { cursoForm } from './esquemas/formularios';
import { ExcelenteService } from './excelente.service';
import { db, exigirConexao } from './firebase';

export interface Aula {
  titulo: string;
  /** Código do vídeo no YouTube, ou null enquanto não há vídeo */
  video: string | null;
  minutos: number | null;
}
export interface Curso {
  id: string;
  titulo: string;
  /** Fileira da tela em que o curso aparece */
  trilha: string;
  descricao: string;
  /** Para quem é o curso */
  publico: string;
  /** Capa: id em fotos/, ou null para usar um desenho do site */
  foto: string | null;
  aulas: Aula[];
  /** Aparece no topo da tela. Só um por vez. */
  destaque: boolean;
  uid: string;
  criadoEm: string;
  /** Só nos exemplos de data/cursos.ts: nome do desenho em public/ilustra */
  arte?: string;
  exemplo?: boolean;
}
/** O que a coordenação geral digita: o vídeo é o link, como copiado do YouTube. */
export interface FormCurso {
  titulo: string; trilha: string; descricao: string; publico: string; destaque: boolean;
  aulas: { titulo: string; link: string; minutos: number | null }[];
}

/** Cursos do módulo Estudos. A coordenação geral cadastra; todos com login veem. */
@Injectable({ providedIn: 'root' })
export class CursosService {
  private auth = inject(AuthService);
  private fotos = inject(ExcelenteService);
  private comunidade = inject(ComunidadeService);
  private capas = new Map<string, Promise<string | undefined>>();

  /** Na ordem em que foram criados. */
  async listar(): Promise<Curso[]> {
    return lerLista(await getDocs(query(collection(db, 'cursos'), orderBy('criadoEm'))), curso);
  }

  /** Cada capa é baixada uma vez por visita ao site. */
  capa(foto: string): Promise<string | undefined> {
    let p = this.capas.get(foto);
    if (!p) {
      p = this.fotos.fotos([foto]).then(([u]) => u);
      this.capas.set(foto, p);
      p.catch(() => this.capas.delete(foto));
    }
    return p;
  }
  esquecer(): void {
    this.capas.forEach((p) => p.then((u) => u && URL.revokeObjectURL(u), () => undefined));
    this.capas.clear();
  }

  /** "antes" é o curso que está sendo editado; sem ele, cria um novo. "capa": arquivo novo, 'manter' ou 'tirar'. */
  async salvar(form: FormCurso, capa: File | 'manter' | 'tirar', antes?: Curso): Promise<void> {
    const f = { ...form, aulas: form.aulas.filter((a) => a.titulo.trim() || a.link.trim()) };
    formulario(cursoForm, f);
    exigirConexao();
    const nova = capa instanceof File ? await this.fotos.enviarFoto(capa) : null;
    try {
      const dados = entrada(cursoEntrada, {
        titulo: f.titulo.trim(), trilha: f.trilha.trim(), descricao: f.descricao.trim(), publico: f.publico.trim(), destaque: f.destaque,
        foto: nova ?? (capa === 'manter' ? antes?.foto ?? null : null),
        aulas: f.aulas.map((a) => ({ titulo: a.titulo.trim(), video: codigoVideo(a.link), minutos: a.minutos })),
        uid: antes?.uid ?? this.auth.eu()!.uid, criadoEm: antes?.criadoEm ?? new Date().toISOString(),
      } satisfies Omit<Curso, 'id'>);
      const lote = writeBatch(db);
      if (f.destaque) (await this.listar()).filter((c) => c.destaque && c.id !== antes?.id).forEach((c) => lote.update(doc(db, 'cursos', c.id), { destaque: false }));
      const ref = antes ? doc(db, 'cursos', antes.id) : doc(collection(db, 'cursos'));
      // Editar não recria: se outra pessoa apagou o curso, a gravação falha.
      if (antes) lote.update(ref, dados); else lote.set(ref, dados);
      await lote.commit();
    } catch (e) {
      if (nova) await this.comunidade.descartarFotos([nova]);
      throw e;
    }
    if (antes?.foto && capa !== 'manter') await this.comunidade.descartarFotos([antes.foto]);
  }

  async apagar(c: Curso): Promise<void> {
    exigirConexao();
    await deleteDoc(doc(db, 'cursos', c.id));
    if (c.foto) await this.comunidade.descartarFotos([c.foto]);
  }
}

export interface Trilha { nome: string; cursos: Curso[] }
/** Uma fileira por trilha, na ordem em que as trilhas surgiram. */
export function porTrilha(cursos: Curso[]): Trilha[] {
  const m = new Map<string, Curso[]>();
  cursos.forEach((c) => m.set(c.trilha, [...(m.get(c.trilha) ?? []), c]));
  return [...m].map(([nome, l]) => ({ nome, cursos: l }));
}
