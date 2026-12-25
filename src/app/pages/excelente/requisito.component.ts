import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { textoErro } from '../../core/erros';
import { Cartao, ExcelenteService, MAX_FOTOS, Postagem, comSinal } from '../../core/excelente.service';
import { Requirement, Values, describeValues, pointsGain, requirementById, scoreOf } from '../../regras/excelente';
import { dataHora } from '../../regras/situacao';
import { PostagemComponent } from './postagem.component';
import { VazioComponent } from '../../ui/vazio.component';
import { IcoComponent } from '../../ui/ico.component';

@Component({
  selector: 'app-requisito',
  standalone: true,
  imports: [FormsModule, RouterLink, PostagemComponent, VazioComponent, IcoComponent],
  template: `
  <div class="container pagina">
    <a routerLink="/excelente" class="btn peq sec">← Cartão Excelente</a>
    @if (r) {
      <div class="acoes-linha" style="margin:16px 0;flex-wrap:nowrap"><span class="prio-num" [style.--c]="r.bonus ? '#8A6510' : '#1E3A78'">{{ r.code }}</span><div><h1 style="margin:0">{{ r.name }}</h1><span class="suave pequeno">{{ r.bonus ? 'Missão bônus' : 'Requisito' }} · {{ r.points }} pts</span></div></div>
      @if (erroLista()) { <div class="erro" role="alert">{{ erroLista() }}</div> }
      <div class="duas">
        <div>
          <div class="card" style="margin-bottom:16px"><p>{{ r.goal }}</p><span class="pequeno suave"><b>Como pontua:</b> {{ r.how }}</span></div>
          @if (meu(); as m) {
            <div class="card tinta" style="--c:#1E3A78;margin-bottom:16px"><b>No seu cartão: {{ m.earned }} de {{ r.points }} pts @if (m.done) { <app-ico nome="circle-check" /> }</b>
              <div class="barra" style="margin:10px 0"><i [style.width.%]="(m.earned / r.points) * 100"></i></div>
              <span class="pequeno suave">{{ registro() || 'Nenhuma postagem com visto ainda.' }}@if (m.visto) { · Visto de {{ m.visto.by }} em {{ hora(m.visto.at) }} }</span></div>
          }
          <h3>Postagens deste requisito</h3>
          @for (p of posts(); track p.id) { <app-postagem [p]="p" (mudou)="recarregar()" /> } @empty { @if (carregando()) { <p class="suave" style="margin:14px 0">Carregando…</p> } @else { <app-vazio arte="farol">Nenhuma postagem ainda.</app-vazio> } }
        </div>
        <div>
          @if (!cartao()) {
            <div class="faixa" style="--c:#1E3A78;margin-top:0"><span class="ico"><app-ico nome="info" /></span><span>{{ carregando() ? 'Carregando…' : 'Só os regionais postam neste cartão. Você pode curtir e comentar.' }}</span></div>
          } @else if (publicado() !== null) {
            <div class="card tinta" style="--c:#2E7D4B" role="status"><h3>Postagem publicada! <app-ico nome="party-popper" /></h3><p>Quando a coordenação geral der o visto, {{ sinal(publicado()!) }} pts entram no seu cartão.</p><button class="btn sec" (click)="nova()">Nova postagem</button></div>
          } @else {
            <div class="card"><h3>Nova postagem</h3>
              @for (f of r.fields; track f.key) {
                <label class="campo"><span>{{ f.label }}{{ f.optional ? ' (opcional)' : '' }}</span>
                  @if (f.kind === 'choice' || f.kind === 'quarter') {
                    <select [(ngModel)]="form[f.key]"><option value="">Escolha…</option>@for (o of f.options ?? trimestres; track o.value) { <option [value]="o.value">{{ o.label }}</option> }</select>
                  } @else if (f.kind === 'text') { <input maxlength="120" [(ngModel)]="form[f.key]"> }
                  @else { <input inputmode="numeric" [(ngModel)]="form[f.key]"> }
                </label>
              }
              @if (r.fields.length && !r.perQuarter) { <p class="pequeno suave">Informe o acumulado do ano: a postagem com visto substitui os números anteriores.</p> }
              <input #campo type="file" multiple hidden accept="image/*" (change)="fotosEscolhidas(campo)">
              <div class="acoes-linha" style="margin-bottom:12px">
                <button class="btn peq sec" [disabled]="ocupado() || fotos().length >= max" (click)="campo.click()"><app-ico nome="camera" />Fotos ({{ fotos().length }}/{{ max }})</button>
                @for (id of fotos(); track id; let i = $index) { <button class="btn peq sec" [attr.aria-label]="'Remover foto ' + (i + 1)" (click)="tirar(id)">Foto {{ i + 1 }} ✕</button> }
              </div>
              <label class="campo"><span>Legenda</span><textarea rows="4" maxlength="2200" [(ngModel)]="legenda" placeholder="Conte como foi: quem participou, o que avançou e o que foi combinado."></textarea></label>
              <div class="faixa" style="--c:#1E3A78;margin:0 0 12px"><span class="pequeno">Com o visto: <b>{{ sinal(ganho()) }} pts</b> · o requisito fica com {{ depois() }} de {{ r.points }}.</span></div>
              @if (erro()) { <div class="erro" role="alert">{{ erro() }}</div> }
              <button class="btn bloco" [disabled]="ocupado()" (click)="publicar()">{{ ocupado() ? 'Aguarde…' : 'Publicar' }}</button>
            </div>
          }
        </div>
      </div>
    } @else { <p style="margin-top:16px">Requisito não encontrado.</p> }
  </div>`,
})
export class RequisitoComponent implements OnInit {
  private servico = inject(ExcelenteService);
  readonly eu = inject(AuthService).eu()!;
  readonly r: Requirement | undefined = requirementById(Number(inject(ActivatedRoute).snapshot.paramMap.get('id')));
  readonly max = MAX_FOTOS;
  readonly hora = dataHora;
  readonly sinal = comSinal;
  readonly trimestres = [1, 2, 3, 4].map((q) => ({ value: String(q), label: `${q}º trimestre` }));

  cartao = signal<Cartao | null>(null);
  posts = signal<Postagem[]>([]);
  fotos = signal<string[]>([]);
  publicado = signal<number | null>(null);
  carregando = signal(true);
  ocupado = signal(false);
  erro = signal('');
  erroLista = signal('');
  form: Record<string, string> = {};
  legenda = '';
  meu = computed(() => this.cartao()?.requirements.find((x) => x.id === this.r?.id));
  registro = computed(() => (this.r && this.registroAtual() ? this.r.perQuarter
    ? Object.entries(this.registroAtual()!).map(([k, v]) => `${k.slice(1)}º tri${this.r!.fields.length > 1 ? `: ${v}%` : ''}`).join(' · ')
    : describeValues(this.r, this.registroAtual()!) || 'Registrado.' : ''));

  async ngOnInit() {
    await this.recarregar();
    this.preencher();
  }
  async recarregar() {
    if (!this.r) return;
    try {
      const [c, p] = await Promise.all([this.servico.cartao(), this.servico.postagens('todas', this.r.id)]);
      this.cartao.set(c);
      this.posts.set(p);
    } catch (e) { this.erroLista.set(textoErro(e)); }
    this.carregando.set(false);
  }
  private registroAtual(): Values | undefined { return this.cartao()?.registros[this.r!.id]; }
  /** Começa com o que já tem visto e com o total de clubes cadastrados na região. */
  private preencher() {
    for (const f of this.r?.fields ?? []) {
      const salvo = this.r!.perQuarter ? undefined : this.registroAtual()?.[f.key];
      this.form[f.key] = salvo !== undefined ? String(salvo) : f.clubs && this.cartao()?.clubes ? String(this.cartao()!.clubes) : '';
    }
  }
  private previa(): Values {
    return Object.fromEntries(this.r!.fields.map((f) => [f.key, f.kind === 'text' || f.kind === 'choice' ? this.form[f.key] ?? '' : Number(this.form[f.key]) || 0]));
  }
  ganho() { return this.r!.perQuarter && !Number(this.form['trimestre']) ? 0 : pointsGain(this.r!, this.registroAtual(), this.previa()); }
  depois() { return scoreOf(this.r!, this.registroAtual()) + this.ganho(); }

  async fotosEscolhidas(campo: HTMLInputElement) {
    const arquivos = Array.from(campo.files ?? []).slice(0, MAX_FOTOS - this.fotos().length);
    campo.value = '';
    await this.executar(async () => { for (const f of arquivos) { const id = await this.servico.enviarFoto(f); this.fotos.update((l) => [...l, id]); } });
  }
  tirar(id: string) { this.fotos.update((l) => l.filter((x) => x !== id)); }
  async publicar() {
    await this.executar(async () => {
      this.publicado.set(await this.servico.publicar(this.r!, this.form, this.fotos(), this.legenda));
      await this.recarregar();
    });
  }
  nova() { this.publicado.set(null); this.fotos.set([]); this.legenda = ''; this.preencher(); }
  private async executar(fn: () => Promise<void>) {
    this.erro.set('');
    this.ocupado.set(true);
    try { await fn(); } catch (e) { this.erro.set(textoErro(e)); }
    this.ocupado.set(false);
  }
}
