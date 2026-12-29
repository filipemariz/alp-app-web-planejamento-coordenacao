import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { Permissao } from '../regras/permissoes';
import { AuthService } from './auth.service';

export const authGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  await auth.aguardar();
  if (!auth.user()) return router.createUrlTree(['/entrar']);
  return auth.perfil()?.senhaPropria ? true : router.createUrlTree(['/nova-senha']);
};

/** Tela da troca obrigatória de senha */
export const novaSenhaGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  await auth.aguardar();
  if (!auth.user()) return router.createUrlTree(['/entrar']);
  return auth.perfil()?.senhaPropria ? router.createUrlTree(['/']) : true;
};

export const visitanteGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  await auth.aguardar();
  return auth.user() ? router.createUrlTree(['/']) : true;
};

export const geralGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  await auth.aguardar();
  return auth.isGeral() ? true : router.createUrlTree(['/']);
};

/** Telas de tarefas que a coordenação geral pode liberar */
export const permissaoGuard = (p: Permissao): CanActivateFn => async () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  await auth.aguardar();
  return auth.pode(p) ? true : router.createUrlTree(['/']);
};

/** Módulo de permissões: só a coordenação geral e os regionais */
export const permissoesGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  await auth.aguardar();
  return auth.isGeral() || auth.eu()?.cargo === 'regional' ? true : router.createUrlTree(['/']);
};
