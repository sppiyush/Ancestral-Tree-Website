import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { DOCUMENT, Injector, inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, defer, from, switchMap, throwError } from 'rxjs';
import { AuthService } from './auth';

const COOKIE = /(?:^|; )XSRF-TOKEN=([^;]+)/;

/** Adds the CSRF header to every change, and sends people to log in when their session has ended. */
export const sessionInterceptor: HttpInterceptorFn = (request, next) => {
  const document = inject(DOCUMENT);
  const injector = inject(Injector);
  const token = () => COOKIE.exec(document.cookie)?.[1];

  const send = defer(() => {
    const value = token();
    return next(value && request.method !== 'GET' ? request.clone({ setHeaders: { 'X-XSRF-TOKEN': value } }) : request);
  });
  const response =
    request.method === 'GET' || token() ? send : from(fetch('/api/auth/csrf')).pipe(switchMap(() => send));

  return response.pipe(
    catchError((error: unknown) => {
      if (error instanceof HttpErrorResponse && error.error?.code === 'LOGIN_REQUIRED') {
        const router = injector.get(Router);
        injector.get(AuthService).sessionEnded();
        void router.navigate(['/login'], { queryParams: { next: router.url } });
      }
      return throwError(() => error);
    }),
  );
};
