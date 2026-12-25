import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from './auth.service';

export const authGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  await auth.aguardar();
  return auth.user() ? true : router.createUrlTree(['/entrar']);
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
