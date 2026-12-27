import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Curso, CursosService, FormCurso, porTrilha } from '../../core/cursos.service';
import { textoErro } from '../../core/erros';
import { linkVideo } from '../../regras/youtube';
import { IcoComponent } from '../../ui/ico.component';
import { VazioComponent } from '../../ui/vazio.component';
import { CapaComponent } from './capa.component';

/** Cadastro dos cursos do módulo Estudos. Só a coordenação geral e quem tem a permissão chegam aqui. */
@Component({
  selector: 'app-gerir-cursos',
  standalone: true,
  imports: [FormsModule, RouterLink, IcoComponent, VazioComponent, CapaComponent],
  styles: [`
    .estreita { max-width: 820px; }
    .curso { display: grid; grid-template-columns: 120px minmax(0, 1fr); gap: 8px 14px; align-items: center; padding: 12px 0; border-top: 1px solid var(--linha); }
    .mini, .previa { position: relative; display: block; aspect-ratio: 16 / 9; overflow: hidden; border-radius: 6px; background: var(--azul-escuro); }
    .previa { width: min(100%, 320px); margin-bottom: 10px; }
    .previa img { width: 100%; height: 100%; object-fit: cover; }
    .curso b { overflow-wrap: anywhere; }
    .curso .acoes-linha { grid-column: 1 / -1; }
    @media (min-width: 640px) { .curso { grid-template-columns: 140px minmax(0, 1fr) auto; } .curso .acoes-linha { grid-column: auto; } }
    fieldset { min-width: 0; margin: 0 0 12px; padding: 0; border: 0; }
    legend { padding: 0; margin-bottom: 8px; font: 700 1.0625rem/1.2 var(--fonte-titulo); }
    .aula { display: grid; gap: 0 12px; padding: 14px; margin-bottom: 10px; border: 1px solid var(--linha); border-radius: var(--raio-card); background: var(--fundo); }
    .aula-cab { display: flex; align-items: center; gap: 6px; margin-bottom: 8px; } .aula-cab b { flex: 1; }
    .mover svg { width: 18px; height: 18px; fill: none; stroke: currentColor; stroke-width: 2.2; stroke-linecap: round; stroke-linejoin: round; }
    .sobe svg { transform: scaleY(-1); }
    @media (min-width: 640px) { .aula { grid-template-columns: 1fr 130px; } .aula-cab, .larga { grid-column: 1 / -1; } }
    .marcar { display: flex; align-items: center; gap: 10px; min-height: 44px; margin-bottom: 12px; }`],
  template: `
  <div class="container pagina estreita">
    <div class="cab-pg"><img src="ilustra/farol.svg" alt="" width="200" height="160"><div><div class="kicker">Estudos</div><h1>{{ !form ? 'Cursos' : editando ? 'Editar curso' : 'Novo curso' }}</h1></div>
      @if (!form) { <div class="acoes-linha" style="flex:none"><a class="btn sec" routerLink="/estudos">Ver Estudos</a><button type="button" class="btn" [disabled]="carregando()" (click)="abrir()"><app-ico nome="plus" folha="icones-comunidade" />Novo curso</button></div> }
    </div>
    @if (ok()) { <div class="ok" role="status" style="margin-bottom:12px">{{ ok() }}</div> }

    @if (form; as f) {
      <form class="card" (ngSubmit)="salvar()" novalidate>
        <label class="campo"><span>Nome do curso</span><input name="titulo" maxlength="120" [(ngModel)]="f.titulo"></label>
        <label class="campo"><span>Trilha (a fileira em que o curso aparece)</span><input name="trilha" maxlength="60" list="trilhas" placeholder="Ex.: Liderança" autocomplete="off" [(ngModel)]="f.trilha"></label>
        <datalist id="trilhas">@for (t of trilhas(); track t.nome) { <option [value]="t.nome"></option> }</datalist>
        <label class="campo"><span>Descrição</span><textarea name="descricao" rows="4" maxlength="2000" [(ngModel)]="f.descricao"></textarea></label>
        <label class="campo"><span>Para quem é (opcional)</span><input name="publico" maxlength="120" placeholder="Ex.: Diretores de clube" [(ngModel)]="f.publico"></label>

        <fieldset><legend>Capa</legend>
          @if (previa) { <div class="previa"><img [src]="previa" alt="Capa escolhida"></div> }
          @else if (editando?.foto && !tirarCapa) { <div class="previa"><app-capa [curso]="editando!" /></div> }
          <label class="campo"><span>Imagem deitada (opcional)</span><input #arquivo name="capa" type="file" accept="image/*" (change)="escolher(arquivo)"></label>
          @if (previa || (editando?.foto && !tirarCapa)) { <button type="button" class="btn peq sec" (click)="semCapa(arquivo)">Tirar capa</button> }
          @else { <p class="pequeno suave">Sem imagem, o curso usa um desenho do site.</p> }
        </fieldset>

        <fieldset><legend>Aulas</legend>
          @for (a of f.aulas; track a; let i = $index) {
            <div class="aula" role="group" [attr.aria-label]="'Aula ' + (i + 1)">
              <div class="aula-cab"><b>Aula {{ i + 1 }}</b>
                <button type="button" class="btn peq sec mover sobe" [attr.aria-label]="'Subir aula ' + (i + 1)" [disabled]="i === 0" (click)="mover(i, -1)"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg></button>
                <button type="button" class="btn peq sec mover" [attr.aria-label]="'Descer aula ' + (i + 1)" [disabled]="i === f.aulas.length - 1" (click)="mover(i, 1)"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg></button>
                <button type="button" class="btn peq perigo" [attr.aria-label]="'Tirar aula ' + (i + 1)" (click)="f.aulas.splice(i, 1)">Tirar</button>
              </div>
              <label class="campo larga"><span>Título</span><input [ngModelOptions]="{ standalone: true }" maxlength="120" [(ngModel)]="a.titulo"></label>
              <label class="campo"><span>Link do YouTube (opcional)</span><input type="url" [ngModelOptions]="{ standalone: true }" maxlength="300" placeholder="https://youtu.be/…" [(ngModel)]="a.link"></label>
              <label class="campo"><span>Minutos</span><input type="number" min="1" max="600" inputmode="numeric" [ngModelOptions]="{ standalone: true }" [(ngModel)]="a.minutos"></label>
            </div>
          }
          <button type="button" class="btn sec" [disabled]="f.aulas.length >= 60" (click)="f.aulas.push(aulaVazia())"><app-ico nome="plus" folha="icones-comunidade" />Adicionar aula</button>
        </fieldset>

        <label class="marcar"><input type="checkbox" name="destaque" [(ngModel)]="f.destaque"><span>Mostrar em destaque no topo de Estudos</span></label>
        @if (erro()) { <div class="erro" role="alert">{{ erro() }}</div> }
        <div class="acoes-linha" style="justify-content:flex-end"><button type="button" class="btn sec" [disabled]="ocupado()" (click)="fechar()">Cancelar</button><button type="submit" class="btn" [disabled]="ocupado()" [attr.aria-busy]="ocupado()">{{ ocupado() ? 'Salvando…' : 'Salvar curso' }}</button></div>
      </form>
    } @else {
      @if (erro()) { <div class="erro" role="alert">{{ erro() }} <button type="button" class="btn peq sec" (click)="carregar()">Tentar de novo</button></div> }
      @for (t of trilhas(); track t.nome) {
        <section class="card" style="margin-bottom:16px"><h2>{{ t.nome }}</h2>
          @for (c of t.cursos; track c.id) {
            <div class="curso"><span class="mini"><app-capa [curso]="c" /></span>
              <div><b>{{ c.titulo }}</b><div class="pequeno suave">{{ c.aulas.length }} {{ c.aulas.length === 1 ? 'aula' : 'aulas' }}{{ c.destaque ? ' · Em destaque' : '' }}</div></div>
              <div class="acoes-linha">
                @if (apagando() === c.id) { <span class="pequeno">Apagar este curso?</span><button type="button" class="btn peq perigo" [disabled]="ocupado()" (click)="apagar(c)">Sim, apagar</button><button type="button" class="btn peq sec" [disabled]="ocupado()" (click)="apagando.set('')">Não</button> }
                @else { <button type="button" class="btn peq sec" [attr.aria-label]="'Editar ' + c.titulo" (click)="abrir(c)">Editar</button><button type="button" class="btn peq perigo" [attr.aria-label]="'Apagar ' + c.titulo" (click)="apagando.set(c.id)">Apagar</button> }
              </div>
            </div>
          }
        </section>
      } @empty {
        @if (carregando()) { <p class="suave" role="status">Carregando…</p> }
        @else if (!erro()) { <app-vazio arte="farol">Nenhum curso cadastrado. Os exemplos saem de Estudos quando você salvar o primeiro.</app-vazio> }
      }
    }
  </div>`,
})
export class GerirCursosComponent implements OnInit, OnDestroy {
  private servico = inject(CursosService);
  cursos = signal<Curso[]>([]);
  trilhas = computed(() => porTrilha(this.cursos()));
  carregando = signal(true);
  ocupado = signal(false);
  apagando = signal('');
  erro = signal('');
  ok = signal('');
  form: FormCurso | null = null;
  editando?: Curso;
  previa = '';
  tirarCapa = false;
  private capa: File | null = null;
  readonly aulaVazia = () => ({ titulo: '', link: '', minutos: null });

  ngOnInit() { return this.carregar(); }
  ngOnDestroy() { this.soltarPrevia(); }

  async carregar() {
    this.erro.set('');
    this.carregando.set(true);
    try { this.cursos.set(await this.servico.listar()); } catch (e) { this.erro.set(textoErro(e)); }
    this.carregando.set(false);
  }
  abrir(c?: Curso) {
    this.editando = c;
    this.form = c
      ? { titulo: c.titulo, trilha: c.trilha, descricao: c.descricao, publico: c.publico, destaque: c.destaque, aulas: c.aulas.map((a) => ({ titulo: a.titulo, link: a.video ? linkVideo(a.video) : '', minutos: a.minutos })) }
      : { titulo: '', trilha: '', descricao: '', publico: '', destaque: false, aulas: [this.aulaVazia()] };
    this.tirarCapa = false;
    this.soltarPrevia();
    this.erro.set(''); this.ok.set(''); this.apagando.set('');
    scrollTo(0, 0);
  }
  fechar() { this.form = null; this.erro.set(''); this.soltarPrevia(); scrollTo(0, 0); }
  mover(i: number, lado: 1 | -1) {
    const l = this.form!.aulas;
    [l[i], l[i + lado]] = [l[i + lado], l[i]];
  }
  escolher(el: HTMLInputElement) {
    const f = el.files?.[0];
    if (!f) return;
    this.soltarPrevia();
    this.capa = f;
    this.previa = URL.createObjectURL(f);
  }
  /** Desfaz a imagem escolhida ou marca a atual para sair ao salvar. */
  semCapa(el: HTMLInputElement) {
    if (!this.previa) this.tirarCapa = true;
    this.soltarPrevia();
    el.value = '';
  }
  private soltarPrevia() { if (this.previa) URL.revokeObjectURL(this.previa); this.previa = ''; this.capa = null; }

  salvar() {
    const f = this.form!;
    return this.executar(() => this.servico.salvar(f, this.capa ?? (this.tirarCapa ? 'tirar' : 'manter'), this.editando), 'Curso salvo.');
  }
  apagar(c: Curso) { return this.executar(() => this.servico.apagar(c), 'Curso apagado.'); }
  private async executar(fn: () => Promise<void>, msg: string) {
    if (this.ocupado()) return;
    this.erro.set(''); this.ok.set('');
    this.ocupado.set(true);
    try {
      await fn();
      this.fechar();
      this.apagando.set('');
      this.ok.set(msg);
      await this.carregar();
    } catch (e) { this.erro.set(textoErro(e)); }
    this.ocupado.set(false);
  }
}
