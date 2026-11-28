import { Routes } from '@angular/router';
import { authGuard, guestGuard, roleGuard } from './core/auth/auth.guards';

const STAFF = ['owner', 'vet', 'assistant'] as const;

export const routes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./layouts/public-layout/public-layout.component').then((m) => m.PublicLayoutComponent),
    children: [
      {
        path: '',
        loadComponent: () => import('./features/home/home.component').then((m) => m.HomeComponent),
      },
      {
        path: 'login',
        canActivate: [guestGuard],
        title: 'Iniciar sesión · VetCare',
        loadComponent: () => import('./features/auth/login.component').then((m) => m.LoginComponent),
      },
      {
        path: 'registro',
        canActivate: [guestGuard],
        title: 'Crear cuenta · VetCare',
        loadComponent: () => import('./features/auth/register.component').then((m) => m.RegisterComponent),
      },
    ],
  },
  {
    path: 'portal',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./layouts/portal-layout/portal-layout.component').then((m) => m.PortalLayoutComponent),
    children: [
      {
        path: '',
        title: 'Inicio · VetCare',
        loadComponent: () =>
          import('./features/dashboard/dashboard.component').then((m) => m.DashboardComponent),
      },
      {
        path: 'agenda',
        canActivate: [roleGuard(...STAFF)],
        title: 'Agenda · VetCare',
        loadComponent: () =>
          import('./features/appointments/agenda.component').then((m) => m.AgendaComponent),
      },
      {
        path: 'mis-citas',
        canActivate: [roleGuard('client')],
        title: 'Mis citas · VetCare',
        loadComponent: () =>
          import('./features/appointments/my-appointments.component').then((m) => m.MyAppointmentsComponent),
      },
      {
        path: 'mascotas',
        title: 'Mascotas · VetCare',
        loadComponent: () => import('./features/pets/pets-list.component').then((m) => m.PetsListComponent),
      },
      {
        path: 'mascotas/:id',
        title: 'Ficha de la mascota · VetCare',
        loadComponent: () => import('./features/pets/pet-detail.component').then((m) => m.PetDetailComponent),
      },
      {
        path: 'tutores',
        canActivate: [roleGuard(...STAFF)],
        title: 'Tutores · VetCare',
        loadComponent: () =>
          import('./features/clients/clients-list.component').then((m) => m.ClientsListComponent),
      },
      {
        path: 'tutores/:id',
        canActivate: [roleGuard(...STAFF)],
        title: 'Tutor · VetCare',
        loadComponent: () =>
          import('./features/clients/client-detail.component').then((m) => m.ClientDetailComponent),
      },
      {
        path: 'personal',
        canActivate: [roleGuard('owner')],
        title: 'Personal · VetCare',
        loadComponent: () => import('./features/staff/staff-list.component').then((m) => m.StaffListComponent),
      },
    ],
  },
  { path: '**', redirectTo: '' },
];
