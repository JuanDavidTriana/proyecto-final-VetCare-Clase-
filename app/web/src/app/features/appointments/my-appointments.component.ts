import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AppointmentsApi } from '../../core/api/appointments.api';
import type { Appointment } from '../../core/models/models';
import { toApiError } from '../../core/utils/api-error';
import { EmptyStateComponent } from '../../shared/components/empty-state/empty-state.component';
import { ErrorStateComponent } from '../../shared/components/error-state/error-state.component';
import { StatusBadgeComponent } from '../../shared/components/status-badge/status-badge.component';
import { HlmCardContentDirective, HlmCardDirective, HlmCardHeaderDirective, HlmCardTitleDirective } from '../../shared/ui/card/card.directive';
import { HlmSkeletonDirective } from '../../shared/ui/skeleton/skeleton.directive';

/** Portal del tutor · Mis citas en solo lectura: sin agendar ni cancelar (D-04). */
@Component({
  selector: 'app-my-appointments',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    RouterLink,
    HlmCardDirective,
    HlmCardHeaderDirective,
    HlmCardTitleDirective,
    HlmCardContentDirective,
    HlmSkeletonDirective,
    StatusBadgeComponent,
    EmptyStateComponent,
    ErrorStateComponent,
  ],
  template: `
    <div class="space-y-6">
      <div>
        <h1 class="text-2xl font-bold tracking-tight text-slate-900">Mis citas</h1>
        <p class="text-sm text-slate-600">Para agendar, reprogramar o cancelar una cita, comunícate con la clínica.</p>
      </div>

      @if (loading()) {
        <span hlmSkeleton class="h-40 w-full"></span>
      } @else if (error()) {
        <app-error-state [message]="error()!" (retry)="load()" />
      } @else if (items().length === 0) {
        <app-empty-state illustration="undraw-calendar-booking" title="No tienes citas"
          description="Cuando la clínica agende una cita para tus mascotas aparecerá aquí." />
      } @else {
        @for (group of groups(); track group.title) {
          <section hlmCard>
            <div hlmCardHeader><h2 hlmCardTitle>{{ group.title }}</h2></div>
            <div hlmCardContent>
              @if (group.items.length === 0) {
                <p class="text-sm text-slate-500">{{ group.empty }}</p>
              } @else {
                <ul class="divide-y divide-slate-100">
                  @for (a of group.items; track a.id) {
                    <li class="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <p class="text-sm font-semibold text-slate-900">{{ a.date | date: "EEEE d 'de' MMMM, h:mm a" }}</p>
                        <p class="text-xs text-slate-500">
                          @if (a.pet) {
                            <a [routerLink]="['/portal/mascotas', a.pet.id]" class="text-emerald-700 hover:underline">{{ a.pet.name }}</a> ·
                          }
                          {{ a.reason }} · {{ a.vet?.name ?? 'Sin veterinario' }}
                        </p>
                      </div>
                      <app-status-badge [status]="a.status" />
                    </li>
                  }
                </ul>
              }
            </div>
          </section>
        }
      }
    </div>
  `,
})
export class MyAppointmentsComponent {
  private readonly api = inject(AppointmentsApi);

  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly items = signal<Appointment[]>([]);

  protected readonly groups = computed(() => {
    const now = Date.now();
    const upcoming = this.items()
      .filter((a) => a.status === 'scheduled' && new Date(a.date).getTime() >= now)
      .sort((a, b) => a.date.localeCompare(b.date));
    const history = this.items()
      .filter((a) => !upcoming.includes(a))
      .sort((a, b) => b.date.localeCompare(a.date));
    return [
      { title: 'Próximas', items: upcoming, empty: 'No tienes citas programadas.' },
      { title: 'Historial', items: history, empty: 'Aún no hay citas anteriores.' },
    ];
  });

  constructor() {
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.api.list({ limit: 100 }).subscribe({
      next: (page) => {
        this.items.set(page.items);
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set(toApiError(err).message);
        this.loading.set(false);
      },
    });
  }
}
