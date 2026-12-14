import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService, HOME } from './auth.service';
import { Role } from './models';

/** Must be signed in. */
export const authGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  return auth.isLoggedIn() ? true : inject(Router).createUrlTree(['/login']);
};

/** Signed-in users never see the login page again; they go straight to their portal. */
export const guestGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const u = auth.user();
  return u ? inject(Router).createUrlTree([HOME[u.role]]) : true;
};

/** Only the designated role may open a portal (a nurse can never open the doctor portal). */
export const roleGuard = (role: Role): CanActivateFn => () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const u = auth.user();
  if (!u) return router.createUrlTree(['/login']);
  return u.role === role ? true : router.createUrlTree(['/forbidden']);
};
