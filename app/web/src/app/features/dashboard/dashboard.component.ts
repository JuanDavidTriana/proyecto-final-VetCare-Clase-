import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NgIconComponent, provideIcons } from '@ng-icons/core';
import { lucideCalendar, lucideCalendarCheck, lucidePawPrint } from '@ng-icons/lucide';
import { catchError, forkJoin, map, of } from 'rxjs';
import { AppointmentsApi } from '../../core/api/appointments.api';
import { PetsApi } from '../../core/api/pets.api';
import { AuthService } from '../../core/auth/auth.service';
import { clinicDay } from '../../core/utils/dates';
import { HlmButtonDirective } from '../../shared/ui/button/button.directive';
import { HlmCardContentDirective, HlmCardDirective } from '../../shared/ui/card/card.directive';
import { HlmSkeletonDirective } from '../../shared/ui/skeleton/skeleton.directive';

interface Kpi {
  label: string;
  value: number | null;
  icon: string;
  link: string;
}

/**
 * Inicio del portal por rol (plan 09, fase 4). Usa solo endpoints existentes; el dashboard con
 * aggregation pipeline es HU-24 (Sprint 4).
 */
@Component({
  selector: 'app-dashboard',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, NgIconComponent, HlmButtonDirective, HlmCardDirective, HlmCardContentDirective, HlmSkeletonDirective],
  providers: [provideIcons({ lucideCalendar, lucideCalendarCheck, lucidePawPrint })],
  template: `
    <div class="space-y-6">
      <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 class="text-2xl font-bold tracking-tight text-slate-900">Hola, {{ firstName() }}</h1>
          <p class="text-sm text-slate-600">{{ subtitle() }}</p>
        </div>
        @if (auth.isStaff()) {
          <a routerLink="/portal/agenda" hlmBtn>
            <ng-icon name="lucideCalendar" class="text-lg" />
            Ver agenda
          </a>
        } @else {
          <!-- check-design-ignore RD-02: rama @else, excluyente con la anterior -->
          <a routerLink="/portal/mis-citas" hlmBtn>
            <ng-icon name="lucideCalendarCheck" class="text-lg" />
            Ver mis citas
          </a>
        }
      </div>

      <div class="grid sm:grid-cols-3 gap-6">
        @for (kpi of kpis(); track kpi.label) {
          <a [routerLink]="kpi.link" hlmCard class="block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500">
            <div hlmCardContent class="flex items-center gap-4 pt-6">
              <div class="w-12 h-12 rounded-xl bg-emerald-100 flex items-center justify-center text-emerald-700">
                <ng-icon [name]="kpi.icon" class="text-2xl" />
              </div>
              <div>
                @if (kpi.value === null) {
                  <span hlmSkeleton class="h-8 w-12"></span>
                } @else {
                  <p class="text-2xl sm:text-3xl font-black text-emerald-700">{{ kpi.value }}</p>
                }
                <p class="text-sm text-slate-600">{{ kpi.label }}</p>
              </div>
            </div>
          </a>
        }
      </div>
    </div>
  `,
})
export class DashboardComponent {
  protected readonly auth = inject(AuthService);
  private readonly appointmentsApi = inject(AppointmentsApi);
  private readonly petsApi = inject(PetsApi);

  private readonly counts = signal<{ today: number; pending: number; pets: number } | null>(null);
  protected readonly firstName = computed(() => this.auth.user()?.name.split(' ')[0] ?? '');
  protected readonly subtitle = computed(() => {
    const role = this.auth.role();
    if (role === 'vet') return 'Este es el resumen de tu agenda de hoy.';
    if (role === 'client') return 'Aquí ves tus mascotas y sus próximas citas.';
    return 'Este es el resumen de la clínica hoy.';
  });

  protected readonly kpis = computed<Kpi[]>(() => {
    const c = this.counts();
    if (this.auth.isStaff()) {
      return [
        { label: 'Citas de hoy', value: c?.today ?? null, icon: 'lucideCalendar', link: '/portal/agenda' },
        { label: 'Pendientes de hoy', value: c?.pending ?? null, icon: 'lucideCalendarCheck', link: '/portal/agenda' },
        { label: 'Mascotas registradas', value: c?.pets ?? null, icon: 'lucidePawPrint', link: '/portal/mascotas' },
      ];
    }
    return [
      { label: 'Mis mascotas', value: c?.pets ?? null, icon: 'lucidePawPrint', link: '/portal/mascotas' },
      { label: 'Próximas citas', value: c?.pending ?? null, icon: 'lucideCalendarCheck', link: '/portal/mis-citas' },
    ];
  });

  constructor() {
    const today = clinicDay();
    const vet = this.auth.role() === 'vet' ? this.auth.user()?.id : undefined;
    const total = (obs: ReturnType<AppointmentsApi['list']>) => obs.pipe(map((p) => p.total), catchError(() => of(0)));
    const pets = this.petsApi.list({ limit: 1 }).pipe(map((p) => p.total), catchError(() => of(0)));

    if (this.auth.isStaff()) {
      forkJoin({
        today: total(this.appointmentsApi.list({ date: today, vet, limit: 1 })),
        pending: total(this.appointmentsApi.list({ date: today, vet, status: 'scheduled', limit: 1 })),
        pets,
      }).subscribe((counts) => this.counts.set(counts));
    } else {
      forkJoin({
        pending: this.appointmentsApi.list({ status: 'scheduled', limit: 100 }).pipe(
          map((p) => p.items.filter((a) => new Date(a.date).getTime() >= Date.now()).length),
          catchError(() => of(0)),
        ),
        pets,
      }).subscribe(({ pending, pets: petCount }) => this.counts.set({ today: 0, pending, pets: petCount }));
    }
  }
}
