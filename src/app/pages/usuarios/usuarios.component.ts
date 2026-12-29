import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { baixarArquivo } from '../../core/calendario.util';
import { ContatosService } from '../../core/contatos.service';
import { textoErro } from '../../core/erros';
import { CARGOS, ROTULO_CARGO, cargoDe, euDe } from '../../core/escopo';
import { DadosEvento, EventosService } from '../../core/eventos.service';
import { Clube, Perfil } from '../../core/models';
import { DadosUsuario, UsuariosService } from '../../core/usuarios.service';
import { VAGAS } from '../../data/regioes';
import { MODELO_CALENDARIO, lerCalendario } from '../../regras/importar';
import { VazioComponent } from '../../ui/vazio.component';
import { IcoComponent } from '../../ui/ico.component';

@Component({
  selector: 'app-usuarios',
  standalone: true,
  imports: [FormsModule, RouterLink, VazioComponent, IcoComponent],
  template: `
  <div class="container pagina">
    <div class="cab-pg"><img src="ilustra/casario.svg" alt="" width="200" height="160">
      <div><div class="kicker">Coordenação geral</div><h1 style="margin:0">Usuários</h1></div>
      <button class="btn" (click)="abrir(null)">+ Novo usuário</button>
    </div>
    <p class="suave">Distritais e regionais também podem se cadastrar sozinhos em “Primeiro acesso” e aparecem aqui para você aprovar. Diretores de clube são cadastrados aqui.</p>
    @if (senha(); as s) {
      <div class="card topo" style="--c:var(--ouro-texto);margin-bottom:16px" role="status">
        <b>Senha provisória de {{ s.nome }}</b>
        <p style="margin:8px 0">Usuário: <b>{{ s.username }}</b><br>Senha: <b style="font-size:1.25rem;letter-spacing:.06em">{{ s.senha }}</b></p>
        <p class="pequeno suave">Passe para a pessoa agora: esta senha não aparece de novo. No primeiro acesso ela cria a própria.</p>
        <button type="button" class="btn peq sec" (click)="senha.set(null)">Já anotei</button>
      </div>
    }
    @if (servico.pendentes().length) {
      <section class="card topo" style="--c:var(--laranja);margin-bottom:16px" aria-label="Cadastros para aprovar">
        <h2 class="kicker" style="margin:0">Cadastros para aprovar ({{ servico.quantos() }})</h2>
        <p class="pequeno suave" style="margin:4px 0 0">Confirme com a pessoa, por telefone ou pessoalmente, antes de aprovar.</p>
        @for (u of servico.pendentes(); track u.uid) {
          <div class="linha-item acoes-linha">
            <div style="flex:1;min-width:200px"><b>{{ u.nome }}</b><br><span class="pequeno suave">{{ cargos[cargo(u)] }} · {{ u.distrito }} · &#64;{{ u.username }}</span></div>
            <button type="button" class="btn peq verde" [disabled]="ocupado()" (click)="aprovar(u)">Aprovar</button>
            <button type="button" class="btn peq perigo" [disabled]="ocupado()" (click)="recusar(u)">Recusar</button>
          </div>
        }
      </section>
    }
    <div class="acoes-linha" style="margin-bottom:12px">
      <input style="flex:1;min-width:200px" placeholder="Buscar por nome, usuário ou lugar" [ngModel]="busca()" (ngModelChange)="busca.set($event)">
      <label class="marcar"><input type="checkbox" [ngModel]="inativos()" (ngModelChange)="inativos.set($event)"> Mostrar desativados</label>
    </div>
    @if (erro() && !form()) { <div class="erro quebra" role="alert">{{ erro() }}</div> }
    @if (ok()) { <div class="ok" role="status" style="margin-bottom:12px">{{ ok() }}</div> }
    <div class="card">
      @for (u of visiveis(); track u.uid) {
        <div class="linha-item acoes-linha">
          <div style="flex:1;min-width:200px"><b>{{ u.nome }}</b> @if (u.status === 'inativo') { <span class="tag" style="--c:#C83232">Desativado</span> }<br>
            <span class="pequeno suave">{{ cargos[cargo(u)] }} · {{ u.distrito }} · &#64;{{ u.username }}</span></div>
          <a class="btn peq sec" [routerLink]="['/administrador', u.uid]">Ver plano</a>
          @if (u.status === 'inativo') { <button class="btn peq verde" [disabled]="ocupado()" (click)="restaurar(u)">Restaurar</button> }
          @else {
            <button class="btn peq sec" (click)="abrir(u)">Editar</button>
            @if (u.uid !== meuUid) { <button class="btn peq perigo" [disabled]="ocupado()" (click)="desativar(u)">Desativar</button> }
          }
        </div>
      } @empty { @if (carregando()) { <p class="suave" style="margin:14px 0">Carregando…</p> } @else { <app-vazio arte="casario">Ninguém encontrado.</app-vazio> } }
    </div>
  </div>
  @if (form(); as f) {
    <div class="modal-fundo"><div class="modal" role="dialog" aria-modal="true" aria-label="Usuário">
      <h2>{{ editando ? 'Editar usuário' : 'Novo usuário' }}</h2>
      <label class="campo"><span>Nome</span><input maxlength="100" [(ngModel)]="f.nome" [disabled]="editando?.uid === meuUid"></label>
      @if (editando) { <p class="pequeno suave">Usuário: <b>{{ editando.username }}</b>. O usuário e a senha não mudam por aqui.</p> }
      @else {
        <label class="campo"><span>Nome de usuário</span><input autocapitalize="none" autocomplete="off" [(ngModel)]="f.username"></label>
        <p class="pequeno suave">O site cria uma senha provisória e mostra ao salvar.</p>
      }
      @if (editando?.uid !== meuUid) {
        <label class="campo"><span>Função</span><select [(ngModel)]="f.cargo" (ngModelChange)="f.vaga = ''; f.clubeId = ''">@for (c of listaCargos; track c) { <option [value]="c">{{ cargos[c] }}</option> }</select></label>
        @if (f.cargo === 'regional' || f.cargo === 'distrital') {
          <label class="campo"><span>{{ f.cargo === 'regional' ? 'Região' : 'Distrito' }}</span><select [(ngModel)]="f.vaga"><option value="">Escolha…</option>@for (v of vagas(f.cargo); track v.id) { <option [value]="v.id">{{ v.nome }}{{ v.tipo === 'distrital' ? ' · Região ' + v.regiao : '' }}</option> }</select></label>
        }
        @if (f.cargo === 'diretor') {
          <label class="campo"><span>Clube</span><select [(ngModel)]="f.clubeId"><option value="">Escolha…</option>@for (c of clubes(); track c.id) { <option [value]="c.id">{{ c.nome }}</option> }</select></label>
          @if (!clubes().length) { <p class="pequeno suave">Nenhum clube cadastrado. Cadastre primeiro em <a routerLink="/estrutura">Estrutura do campo</a>.</p> }
        }
      }
      <div style="border:1px solid var(--linha);border-radius: var(--raio-card);padding:10px 14px;margin-bottom:12px"><b class="pequeno"><app-ico nome="calendar-days" />Importar calendário (opcional)</b>
        <p class="pequeno suave" style="margin:2px 0 8px">Arquivo JSON com as datas da pessoa. Entram já aprovadas; repetidas são ignoradas.</p>
        <input #arq type="file" accept=".json,application/json" hidden (change)="ler(arq)">
        <div class="acoes-linha"><button class="btn peq sec" (click)="arq.click()">Escolher arquivo</button><button class="btn peq sec" (click)="modelo()">Baixar modelo</button>@if (agenda.length) { <span class="tag" style="--c:#2E7D4B">{{ agenda.length }} datas prontas</span> }</div>
      </div>
      @if (erro()) { <div class="erro quebra" role="alert">{{ erro() }}</div> }
      <div class="acoes-linha" style="justify-content:flex-end"><button class="btn sec" (click)="form.set(null); erro.set('')">Cancelar</button><button class="btn" [disabled]="ocupado()" (click)="salvar(f)">{{ ocupado() ? 'Salvando…' : 'Salvar' }}</button></div>
    </div></div>
  }`,
})
export class UsuariosComponent implements OnInit {
  readonly servico = inject(UsuariosService);
  senha = signal<{ nome: string; username: string; senha: string } | null>(null);
  private contatos = inject(ContatosService);
  private eventos = inject(EventosService);
  readonly meuUid = inject(AuthService).eu()!.uid;
  readonly cargos = ROTULO_CARGO;
  readonly listaCargos = [...CARGOS].reverse();
  readonly cargo = cargoDe;
  lista = signal<Perfil[]>([]);
  clubes = signal<Clube[]>([]);
  busca = signal('');
  inativos = signal(false);
  carregando = signal(true);
  ocupado = signal(false);
  erro = signal('');
  ok = signal('');
  form = signal<DadosUsuario | null>(null);
  editando: Perfil | null = null;
  agenda: DadosEvento[] = [];
  visiveis = computed(() => {
    const q = this.busca().trim().toLowerCase();
    return this.lista().filter((u) => u.status !== 'pendente' && (this.inativos() || u.status !== 'inativo') && (!q || [u.nome, u.username, u.distrito].some((x) => x.toLowerCase().includes(q))));
  });

  ngOnInit() { return this.carregar(); }
  private async carregar() {
    try {
      const [l, c] = await Promise.all([this.servico.listar(), this.contatos.clubes()]);
      this.lista.set(l);
      this.clubes.set(c);
    } catch (e) { this.erro.set(textoErro(e)); }
    this.carregando.set(false);
  }
  vagas(t: string) { return VAGAS.filter((v) => v.tipo === t); }
  abrir(u: Perfil | null) {
    this.editando = u;
    this.agenda = [];
    this.erro.set('');
    this.ok.set('');
    this.form.set({ nome: u?.nome ?? '', username: u?.username ?? '', cargo: u ? cargoDe(u) : 'diretor', vaga: u?.vaga ?? '', clubeId: u?.clubeId ?? '' });
  }
  async ler(campo: HTMLInputElement) {
    const f = campo.files?.[0];
    campo.value = '';
    if (!f) return;
    this.erro.set('');
    this.agenda = [];
    try { this.agenda = lerCalendario(await f.text()); } catch (e) { this.erro.set(textoErro(e)); }
  }
  modelo() { baixarArquivo(JSON.stringify(MODELO_CALENDARIO, null, 2), 'modelo-calendario.json', 'application/json'); }
  async salvar(f: DadosUsuario) {
    await this.executar(async () => {
      const eu = this.editando?.uid === this.meuUid;
      const p = eu ? this.editando! : this.editando ? await this.servico.editar(this.editando, f) : await this.criar(f);
      this.editando = p; // se a importação falhar, salvar de novo não recria a conta
      let extra = '';
      if (this.agenda.length) {
        const r = await this.eventos.importar(euDe(p), p.distrito, this.agenda);
        extra = ` ${r.gravados} datas importadas${r.repetidos ? `, ${r.repetidos} repetidas ignoradas` : ''}.`;
      }
      this.form.set(null);
      this.ok.set(`${p.nome} foi salvo(a).${extra}`);
    });
  }
  private async criar(f: DadosUsuario) {
    const { perfil, senha } = await this.servico.criar(f);
    this.senha.set({ nome: perfil.nome, username: perfil.username, senha });
    return perfil;
  }
  async aprovar(u: Perfil) { await this.executar(async () => { await this.servico.restaurar(u); this.ok.set(`${u.nome} já pode entrar.`); }); }
  async recusar(u: Perfil) {
    if (!confirm(`Recusar o cadastro de ${u.nome}? ${u.distrito} volta a ficar livre.`)) return;
    await this.executar(async () => { await this.servico.desativar(u); this.ok.set(`O cadastro de ${u.nome} foi recusado.`); });
  }
  async desativar(u: Perfil) {
    if (!confirm(`Desativar ${u.nome}? A pessoa perde o acesso e o lugar dela fica livre. Os dados são mantidos.`)) return;
    await this.executar(async () => { await this.servico.desativar(u); this.ok.set(`${u.nome} foi desativado(a).`); });
  }
  async restaurar(u: Perfil) { await this.executar(async () => { await this.servico.restaurar(u); this.ok.set(`${u.nome} foi restaurado(a).`); }); }
  private async executar(fn: () => Promise<void>) {
    this.erro.set('');
    this.ok.set('');
    this.ocupado.set(true);
    try { await fn(); } catch (e) { this.erro.set(textoErro(e)); }
    await this.carregar();
    this.ocupado.set(false);
  }
}
