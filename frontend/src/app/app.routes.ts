import { Routes } from '@angular/router';
import { signedIn, signedOut } from './core/auth';
import { Landing } from './features/landing/landing';

export const routes: Routes = [
  { path: '', pathMatch: 'full', component: Landing, title: 'titles.landing' },
  {
    path: 'register',
    canActivate: [signedOut],
    title: 'titles.register',
    loadComponent: () => import('./features/auth/register').then((m) => m.Register),
  },
  {
    path: 'verify-email',
    canActivate: [signedOut],
    title: 'titles.verify',
    loadComponent: () => import('./features/auth/verify-email').then((m) => m.VerifyEmail),
  },
  {
    path: 'login',
    canActivate: [signedOut],
    title: 'titles.login',
    loadComponent: () => import('./features/auth/login').then((m) => m.Login),
  },
  {
    path: 'reset-password',
    title: 'titles.reset',
    loadComponent: () => import('./features/auth/reset-password').then((m) => m.ResetPassword),
  },
  {
    path: 'trees',
    canActivate: [signedIn],
    title: 'titles.trees',
    loadComponent: () => import('./features/trees/my-trees').then((m) => m.MyTrees),
  },
  {
    path: '**',
    title: 'titles.notFound',
    loadComponent: () => import('./features/not-found').then((m) => m.NotFound),
  },
];
