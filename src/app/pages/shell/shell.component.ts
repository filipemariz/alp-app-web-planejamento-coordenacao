import { Component, ElementRef, HostListener, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { ArquivosService } from '../../core/arquivos.service';
import { AuthService } from '../../core/auth.service';
import { ChatService } from '../../core/chat.service';
import { ContatosService } from '../../core/contatos.service';
import { CursosService } from '../../core/cursos.service';
import { FotoPerfilService } from '../../core/foto-perfil.service';
import { MensagensService } from '../../core/mensagens.service';
import { UsuariosService } from '../../core/usuarios.service';
import { ignorados } from '../../core/esquemas/base';
import { MenuService } from './menu.service';
import { FotoComponent } from '../../ui/foto.component';
import { IcoComponent } from '../../ui/ico.component';

const CHAVE = 'menu-recolhido';
const lerRecolhido = () => { try { return localStorage.getItem(CHAVE) === '1'; } catch { return false; } };

@Component({
  selector: 'app-shell',
  standalone: true,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, FotoComponent, IcoComponent],
  template: `
  <div class="app" [class.recolhida]="recolhida()">
    <header class="barra-mob">
      <button type="button" class="btn-menu" aria-label="Abrir menu" aria-controls="menu-lateral" [attr.aria-expanded]="aberto()" (click)="abrir()"><app-ico nome="menu" /></button>
      <a class="marca" routerLink="/"><img src="emblema-p.webp" alt="" width="480" height="306"><span><small>Desbravadores · ALP</small><b>Planejamento 2027</b></span></a>
    </header>

    <div class="veu" [class.visivel]="aberto()" (click)="fechar()"></div>
    <aside class="lateral" id="menu-lateral" [class.aberta]="aberto()" [attr.inert]="celular() && !aberto() ? '' : null">
      <button type="button" class="btn-recolher" [attr.aria-label]="celular() ? 'Fechar menu' : recolhida() ? 'Expandir menu' : 'Recolher menu'" [attr.aria-expanded]="celular() ? aberto() : !recolhida()" (click)="celular() ? fechar() : recolher()">
        <app-ico [nome]="celular() ? 'x' : recolhida() ? 'panel-left-open' : 'panel-left-close'" />
      </button>
      <a class="marca" routerLink="/" aria-label="Início" (click)="fechar()">
        <img src="emblema-p.webp" alt="Associação Leste Pernambucana" width="480" height="306">
        <span class="rotulo"><small>Desbravadores · ALP</small><b>Planejamento 2027</b></span>
      </a>
      <nav class="nav-desk" aria-label="Menu">
        @for (l of menu.links(); track l.url) {
          <a [routerLink]="l.url" routerLinkActive="ativo" ariaCurrentWhenActive="page" [routerLinkActiveOptions]="{ exact: l.url === '/' }" [title]="recolhida() ? l.nome : ''" (click)="fechar()">
            <app-ico [nome]="l.ico" /><span class="rotulo">{{ l.nome }}</span>@if (l.novos) { <span class="novos">{{ l.novos }}</span> }
          </a>
        }
      </nav>
      <div class="usuario">
        @if (auth.perfil(); as p) {
          <a class="eu" routerLink="/perfil" title="Meu perfil e foto" (click)="fechar()"><span class="avatar" aria-hidden="true"><app-foto [uid]="p.uid" [nome]="p.nome" /></span><span class="nome rotulo"><b>{{ p.nome }}</b><span>{{ p.distrito }}</span></span></a>
        }
        <button class="btn-sair" (click)="sair()" title="Sair"><app-ico nome="log-out" /><span class="rotulo">Sair</span></button>
      </div>
    </aside>

    <main class="principal" [attr.inert]="aberto() ? '' : null">@if (ignorados().size) { <div class="erro" role="alert" style="margin:12px 16px 0">{{ ignorados().size === 1 ? 'Um registro está' : ignorados().size + ' registros estão' }} com dados inválidos no banco e não {{ ignorados().size === 1 ? 'aparece' : 'aparecem' }} aqui.{{ auth.isGeral() ? '' : ' Avise a coordenação geral.' }} <button type="button" class="btn peq sec" (click)="limparAviso()">Fechar</button></div> }<router-outlet /></main>

    <nav class="nav-mob" aria-label="Atalhos">
      @for (l of menu.barra(); track l.url) {
        <a [routerLink]="l.url" routerLinkActive="ativo" [routerLinkActiveOptions]="{ exact: l.url === '/' }"><app-ico [nome]="l.ico" />{{ l.curto }}@if (l.novos) { <span class="novos">{{ l.novos }}</span> }</a>
      }
      <a routerLink="/mais" routerLinkActive="ativo"><app-ico nome="ellipsis" />Mais{{ menu.novosExtras() ? ' (' + menu.novosExtras() + ')' : '' }}</a>
    </nav>
  </div>`,
})
export class ShellComponent implements OnInit, OnDestroy {
  auth = inject(AuthService);
  menu = inject(MenuService);
  readonly ignorados = ignorados;
  limparAviso() { ignorados.set(new Set()); }
  msgs = inject(MensagensService);
  private contatos = inject(ContatosService);
  private chat = inject(ChatService);
  private usuarios = inject(UsuariosService);
  private fotos = inject(FotoPerfilService);
  private arquivos = inject(ArquivosService);
  private cursos = inject(CursosService);
  private router = inject(Router);

  /** Computador: menu largo ou só ícones (a escolha fica guardada no aparelho). Celular: gaveta. */
  recolhida = signal(lerRecolhido());
  aberto = signal(false);
  private tela = matchMedia('(max-width: 899px)');
  celular = signal(this.tela.matches);
  private el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private aoMudar = (e: MediaQueryListEvent) => { this.celular.set(e.matches); this.aberto.set(false); };

  recolher() {
    this.recolhida.update((v) => !v);
    try { localStorage.setItem(CHAVE, this.recolhida() ? '1' : '0'); } catch { /* sem armazenamento: vale só nesta visita */ }
  }
  abrir() { this.aberto.set(true); setTimeout(() => this.el.querySelector<HTMLElement>('.btn-recolher')?.focus()); }
  @HostListener('document:keydown.escape') fechar() {
    if (!this.aberto()) return;
    this.aberto.set(false);
    this.el.querySelector<HTMLElement>('.btn-menu')?.focus();
  }
  ngOnDestroy() { this.tela.removeEventListener('change', this.aoMudar); this.chat.encerrar(); this.usuarios.encerrar(); }

  ngOnInit() {
    this.tela.addEventListener('change', this.aoMudar);
    this.chat.iniciar();
    this.usuarios.iniciar();
    this.msgs.listar('entrada').catch((e) => console.error('Mensagens não carregadas.', e));
  }

  async sair() {
    this.chat.encerrar();
    this.usuarios.encerrar();
    await this.auth.sair();
    this.contatos.esquecer();
    this.fotos.esquecer();
    this.arquivos.esquecer();
    this.cursos.esquecer();
    this.limparAviso();
    this.msgs.naoLidas.set(0);
    await this.router.navigateByUrl('/entrar');
  }
}
