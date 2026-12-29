import { Component, OnDestroy, OnInit, computed, inject, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ComunidadeService, conferirVisita } from '../../core/comunidade.service';
import { textoErro } from '../../core/erros';
import { quando } from '../../core/eventos.service';
import { ExcelenteService, MAX_FOTOS, Visita } from '../../core/excelente.service';
import { Clube, Evento } from '../../core/models';
import { dayKey } from '../../regras/datas';
import { IcoComponent } from '../../ui/ico.component';

/** Formulário para divulgar a agenda de uma visita ou contar como ela foi. */
@Component({
  selector: 'app-nova-visita',
  standalone: true,
  imports: [FormsModule, IcoComponent],
  styles: [`
    .previas { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 12px; }
    .previa { position: relative; width: 84px; height: 84px; }
    .previa img { width: 100%; height: 100%; object-fit: cover; border-radius: var(--raio-card); }
    .previa button { position: absolute; top: -6px; right: -6px; display: grid; place-items: center; width: 30px; height: 30px; padding: 0; border: 2px solid #fff; border-radius: 50%; background: var(--azul-escuro); color: #fff; cursor: pointer; }
    .previa app-ico { margin: 0; }
    .par { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }`],
  template: `
  <div class="abas" role="group" aria-label="Tipo de postagem">
    <button type="button" [class.atual]="v.momento === 'agenda'" [attr.aria-pressed]="v.momento === 'agenda'" (click)="mudar('agenda')">Vou visitar</button>
    <button type="button" [class.atual]="v.momento === 'relato'" [attr.aria-pressed]="v.momento === 'relato'" (click)="mudar('relato')">Já visitei</button>
  </div>
  @if (opcoes().length) {
    <label class="campo"><span>Aproveitar do meu calendário (opcional)</span>
      <select [ngModel]="''" (ngModelChange)="aproveitar($event)"><option value="">Escolha…</option>@for (e of opcoes(); track e.id) { <option [value]="e.id">{{ quando(e) }} · {{ e.titulo }}</option> }</select></label>
  }
  <label class="campo"><span>Clube</span><input list="clubes-visita" maxlength="120" [(ngModel)]="v.clube" placeholder="Nome do clube"></label>
  <datalist id="clubes-visita">@for (c of clubes(); track c.id) { <option [value]="c.nome"></option> }</datalist>
  <div class="par">
    <label class="campo"><span>Data</span><input type="date" [(ngModel)]="v.data"></label>
    <label class="campo"><span>Horário (opcional)</span><input type="time" [(ngModel)]="v.hora"></label>
  </div>
  <label class="campo"><span>Local (opcional)</span><input maxlength="200" [(ngModel)]="v.local" placeholder="Igreja, bairro ou endereço"></label>
  <label class="campo"><span>Legenda (opcional)</span><textarea rows="3" maxlength="2200" [(ngModel)]="legenda" [placeholder]="v.momento === 'agenda' ? 'O que está programado para a visita?' : 'Conte como foi a visita.'"></textarea></label>
  <input #campo type="file" multiple hidden accept="image/*" (change)="escolher(campo)">
  @if (fotos().length) {
    <div class="previas">@for (f of fotos(); track f.url; let i = $index) { <div class="previa"><img [src]="f.url" [alt]="'Foto ' + (i + 1)"><button type="button" [disabled]="ocupado()" [attr.aria-label]="'Remover foto ' + (i + 1)" (click)="tirar(f.url)"><app-ico nome="x" /></button></div> }</div>
  }
  <button type="button" class="btn peq sec" [disabled]="ocupado() || fotos().length >= max" (click)="campo.click()"><app-ico nome="camera" />Fotos ({{ fotos().length }}/{{ max }})</button>
  <p class="pequeno suave" style="margin:12px 0">Todos com acesso ao site veem esta postagem. Ela não cria nem muda datas no calendário.</p>
  @if (erro()) { <div class="erro" role="alert">{{ erro() }}</div> }
  <div class="acoes-linha" style="justify-content:flex-end">
    <button type="button" class="btn sec" [disabled]="ocupado()" (click)="cancelar.emit()">Cancelar</button>
    <button type="button" class="btn" [disabled]="ocupado()" [attr.aria-busy]="ocupado()" (click)="publicar()">{{ ocupado() ? 'Publicando…' : 'Publicar' }}</button>
  </div>`,
})
export class NovaVisitaComponent implements OnInit, OnDestroy {
  private servico = inject(ComunidadeService);
  private fotosServico = inject(ExcelenteService);
  readonly publicada = output<void>();
  readonly cancelar = output<void>();
  readonly max = MAX_FOTOS;
  readonly quando = quando;
  private readonly hoje = dayKey(new Date());

  v: Visita = { momento: 'agenda', clube: '', data: '', hora: '', local: '' };
  legenda = '';
  momento = signal<Visita['momento']>('agenda');
  clubes = signal<Clube[]>([]);
  private eventos = signal<Evento[]>([]);
  opcoes = computed(() => this.eventos().filter((e) => (this.momento() === 'agenda' ? e.data >= this.hoje : e.data <= this.hoje)));
  fotos = signal<{ arquivo: File; url: string }[]>([]);
  ocupado = signal(false);
  erro = signal('');

  ngOnInit() {
    // São só sugestões: sem elas dá para preencher à mão.
    this.servico.meusClubes().then((l) => this.clubes.set(l)).catch((e) => console.error('Clubes não carregados.', e));
    this.servico.minhasVisitas().then((l) => this.eventos.set(l)).catch((e) => console.error('Calendário não carregado.', e));
  }
  ngOnDestroy() { this.fotos().forEach((f) => URL.revokeObjectURL(f.url)); }

  mudar(m: Visita['momento']) { this.v.momento = m; this.momento.set(m); }
  aproveitar(id: string) {
    const e = this.eventos().find((x) => x.id === id);
    if (!e) return;
    this.v = { ...this.v, data: e.data, hora: e.diaInteiro === false ? e.horaInicio ?? '' : '', local: e.local ?? '' };
    // O título costuma ser "Visita aos clubes": só vira o clube quando cita um clube cadastrado.
    const clube = this.clubes().find((c) => e.titulo.toLowerCase().includes(c.nome.toLowerCase()));
    if (clube) this.v.clube = clube.nome;
    else if (!this.legenda) this.legenda = e.titulo;
  }
  escolher(campo: HTMLInputElement) {
    const novas = Array.from(campo.files ?? []).slice(0, MAX_FOTOS - this.fotos().length).map((arquivo) => ({ arquivo, url: URL.createObjectURL(arquivo) }));
    campo.value = '';
    this.fotos.update((l) => [...l, ...novas]);
  }
  tirar(url: string) {
    URL.revokeObjectURL(url);
    this.fotos.update((l) => l.filter((f) => f.url !== url));
  }

  /** As fotos só sobem ao publicar; se algo falhar, as que já subiram são apagadas. */
  async publicar() {
    if (this.ocupado()) return;
    this.erro.set('');
    this.ocupado.set(true);
    const ids: string[] = [];
    try {
      conferirVisita(this.v);
      for (const f of this.fotos()) ids.push(await this.fotosServico.enviarFoto(f.arquivo));
      await this.servico.publicarVisita(this.v, ids, this.legenda);
      this.publicada.emit();
    } catch (e) {
      this.erro.set(textoErro(e));
      if (ids.length) await this.servico.descartarFotos(ids);
    }
    this.ocupado.set(false);
  }
}
