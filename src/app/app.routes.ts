import { Routes } from '@angular/router';
import { authGuard, geralGuard, novaSenhaGuard, permissaoGuard, permissoesGuard, visitanteGuard } from './core/auth.guard';

export const routes: Routes = [
  {
    path: 'entrar',
    canActivate: [visitanteGuard],
    loadComponent: () => import('./pages/entrar/entrar.component').then((m) => m.EntrarComponent),
  },
  { path: 'nova-senha', canActivate: [novaSenhaGuard], loadComponent: () => import('./pages/senha/nova-senha.component').then((m) => m.NovaSenhaComponent) },
  {
    path: '',
    canActivate: [authGuard],
    loadComponent: () => import('./pages/shell/shell.component').then((m) => m.ShellComponent),
    children: [
      { path: '', pathMatch: 'full', loadComponent: () => import('./pages/inicio/inicio.component').then((m) => m.InicioComponent) },
      { path: 'estudos', loadComponent: () => import('./pages/estudos/estudos.component').then((m) => m.EstudosComponent) },
      { path: 'estudos/cursos', canActivate: [permissaoGuard('cursos')], loadComponent: () => import('./pages/estudos/gerir-cursos.component').then((m) => m.GerirCursosComponent) },
      { path: 'cartilha', loadComponent: () => import('./pages/cartilha/cartilha.component').then((m) => m.CartilhaComponent) },
      { path: 'planejamento', loadComponent: () => import('./pages/planejamento/planejamento.component').then((m) => m.PlanejamentoComponent) },
      { path: 'calendario', loadComponent: () => import('./pages/calendario/calendario.component').then((m) => m.CalendarioComponent) },
      { path: 'objetivos', loadComponent: () => import('./pages/objetivos/objetivos.component').then((m) => m.ObjetivosComponent) },
      { path: 'mensagens', redirectTo: 'email' }, // endereço antigo
      { path: 'email', loadComponent: () => import('./pages/mensagens/mensagens.component').then((m) => m.MensagensComponent) },
      { path: 'chat', loadComponent: () => import('./pages/chat/chat.component').then((m) => m.ChatComponent) },
      { path: 'comunidade', loadComponent: () => import('./pages/comunidade/comunidade.component').then((m) => m.ComunidadeComponent) },
      { path: 'excelente', loadComponent: () => import('./pages/excelente/excelente.component').then((m) => m.ExcelenteComponent) },
      { path: 'excelente/postagens', loadComponent: () => import('./pages/excelente/postagens.component').then((m) => m.PostagensComponent) },
      { path: 'excelente/requisito/:id', loadComponent: () => import('./pages/excelente/requisito.component').then((m) => m.RequisitoComponent) },
      { path: 'perfil', loadComponent: () => import('./pages/perfil/perfil.component').then((m) => m.PerfilComponent) },
      { path: 'mais', loadComponent: () => import('./pages/mais/mais.component').then((m) => m.MaisComponent) },
      { path: 'permissoes', canActivate: [permissoesGuard], loadComponent: () => import('./pages/permissoes/permissoes.component').then((m) => m.PermissoesComponent) },
      { path: 'usuarios', canActivate: [geralGuard], loadComponent: () => import('./pages/usuarios/usuarios.component').then((m) => m.UsuariosComponent) },
      { path: 'estrutura', canActivate: [permissaoGuard('clubes')], loadComponent: () => import('./pages/estrutura/estrutura.component').then((m) => m.EstruturaComponent) },
      { path: 'administrador', canActivate: [geralGuard], loadComponent: () => import('./pages/geral/geral.component').then((m) => m.GeralComponent) },
      { path: 'administrador/:uid', canActivate: [geralGuard], loadComponent: () => import('./pages/geral/geral-perfil.component').then((m) => m.GeralPerfilComponent) },
    ],
  },
  { path: '**', redirectTo: '' },
];
