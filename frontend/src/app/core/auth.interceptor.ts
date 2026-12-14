import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { AuthService } from './auth.service';

/** Adds the JWT to every API call; an expired / invalid token (401) sends the user back to the login page. */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const token = auth.token;
  const isLogin = req.url.endsWith('/auth/login') || req.url.endsWith('/auth/patient-login');
  const authed = token && !isLogin ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : req;
  return next(authed).pipe(
    catchError((err: HttpErrorResponse) => {
      if (err.status === 401 && !isLogin && token) auth.forceLogout();
      return throwError(() => err);
    }));
};

/** Pulls a readable message out of an API error. */
export function errMsg(e: unknown, fallback = 'Something went wrong. Please try again.'): string {
  const err = e as HttpErrorResponse;
  if (err?.status === 0) return 'Cannot reach the server. Is the API running?';
  return err?.error?.message ?? fallback;
}
