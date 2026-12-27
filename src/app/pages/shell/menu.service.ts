import { Injectable, computed, inject } from '@angular/core';
import { AuthService } from '../../core/auth.service';
import { ChatService } from '../../core/chat.service';
import { MensagensService } from '../../core/mensagens.service';
import { UsuariosService } from '../../core/usuarios.service';

@Injectable({ providedIn: 'root' })
export class MenuService {
  private auth = inject(AuthService);
  private msgs = inject(MensagensService);
  private chat = inject(ChatService);
  private usuarios = inject(UsuariosService);
  readonly links = computed(() => {
    const l = [
      { url: '/', nome: 'Início', curto: 'Início', ico: 'house', novos: 0, barra: true },
      { url: '/planejamento', nome: 'Meu planejamento', curto: 'Plano', ico: 'target', novos: 0, barra: true },
      { url: '/calendario', nome: 'Calendário', curto: 'Agenda', ico: 'calendar-days', novos: 0, barra: true },
      { url: '/comunidade', nome: 'Comunidade', curto: 'Comunidade', ico: 'camera', novos: 0, barra: true },
      { url: '/chat', nome: 'Chat', curto: 'Chat', ico: 'message-circle', novos: this.chat.naoLidos(), barra: false },
      { url: '/excelente', nome: 'Excelente', curto: 'Excelente', ico: 'trophy', novos: 0, barra: false },
      { url: '/objetivos', nome: 'Objetivos', curto: 'Objetivos', ico: 'trending-up', novos: 0, barra: false },
      { url: '/email', nome: 'E-mail', curto: 'E-mail', ico: 'mail', novos: this.msgs.naoLidas(), barra: false },
      { url: '/estudos', nome: 'Estudos', curto: 'Estudos', ico: 'graduation-cap', novos: 0, barra: false },
      { url: '/cartilha', nome: 'Cartilha', curto: 'Cartilha', ico: 'book-open', novos: 0, barra: false },
    ];
    if (this.auth.isGeral()) {
      l.push({ url: '/administrador', nome: 'Administrador', curto: 'Admin', ico: 'shield', novos: 0, barra: false },
        { url: '/usuarios', nome: 'Usuários', curto: 'Usuários', ico: 'users', novos: this.usuarios.quantos(), barra: false });
    }
    if (this.auth.isGeral() || this.auth.eu()?.cargo === 'regional') l.push({ url: '/permissoes', nome: 'Permissões', curto: 'Permissões', ico: 'lock', novos: 0, barra: false });
    if (this.auth.pode('clubes')) l.push({ url: '/estrutura', nome: 'Estrutura', curto: 'Estrutura', ico: 'map', novos: 0, barra: false });
    return l;
  });
  readonly barra = computed(() => this.links().filter((l) => l.barra));
  readonly extras = computed(() => this.links().filter((l) => !l.barra));
  /** Avisos das páginas que, no celular, ficam em Mais */
  readonly novosExtras = computed(() => this.extras().reduce((s, l) => s + l.novos, 0));
}
