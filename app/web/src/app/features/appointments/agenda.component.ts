import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { NgIconComponent, provideIcons } from '@ng-icons/core';
import { lucideBan, lucideCalendarClock, lucideCheck, lucideChevronLeft, lucideChevronRight, lucidePlus, lucideTrash2 } from '@ng-icons/lucide';
import { type Observable, catchError, of } from 'rxjs';
import { AppointmentsApi } from '../../core/api/appointments.api';
import { StaffApi } from '../../core/api/staff.api';
import { AuthService } from '../../core/auth/auth.service';
import { STATUS_LABELS } from '../../core/i18n/labels';
import type { Appointment, AppointmentStatus, VetOption } from '../../core/models/models';
import { ToastService } from '../../core/ui/toast.service';
import { toApiError } from '../../core/utils/api-error';
import { addDays, clinicDay, clinicNoon } from '../../core/utils/dates';
import { ConfirmDialogComponent } from '../../shared/components/confirm-dialog/confirm-dialog.component';
import { EmptyStateComponent } from '../../shared/components/empty-state/empty-state.component';
import { ErrorStateComponent } from '../../shared/components/error-state/error-state.component';
import { StatusBadgeComponent } from '../../shared/components/status-badge/status-badge.component';
import { HlmButtonDirective } from '../../shared/ui/button/button.directive';
import { HlmInputDirective } from '../../shared/ui/input/input.directive';
import { HlmLabelDirective } from '../../shared/ui/label/label.directive';
import { HlmSkeletonDirective } from '../../shared/ui/skeleton/skeleton.directive';
import { HLM_TABLE } from '../../shared/ui/table/table.directive';
import { AppointmentFormDialogComponent } from './appointment-form-dialog.component';

type PendingAction = { kind: 'cancel' | 'delete'; appointment: Appointment } | null;

/** HU-15 · Agenda del día con filtros y acciones por rol (RN-08 a RN-10, D-02, D-04). */
@Component({
  selector: 'app-agenda',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    RouterLink,
    NgIconComponent,
    HlmButtonDirective,
    HlmInputDirective,
    HlmLabelDirective,
    HlmSkeletonDirective,
    ...HLM_TABLE,
    StatusBadgeComponent,
    EmptyStateComponent,
    ErrorStateComponent,
    ConfirmDialogComponent,
    AppointmentFormDialogComponent,
  ],
  providers: [
    provideIcons({ lucidePlus, lucideChevronLeft, lucideChevronRight, lucideCheck, lucideBan, lucideCalendarClock, lucideTrash2 }),
  ],
  templateUrl: './agenda.component.html',
})
export class AgendaComponent {
  private readonly api = inject(AppointmentsApi);
  private readonly staffApi = inject(StaffApi);
  private readonly toast = inject(ToastService);
  protected readonly auth = inject(AuthService);

  protected readonly statuses: AppointmentStatus[] = ['scheduled', 'done', 'cancelled'];
  protected readonly statusLabels = STATUS_LABELS;
  protected readonly today = clinicDay();

  protected readonly day = signal(this.today);
  protected readonly dayTitle = computed(() => clinicNoon(this.day()));
  /** El veterinario arranca filtrado en sí mismo (plan 09). */
  protected readonly vetFilter = signal(this.auth.role() === 'vet' ? (this.auth.user()?.id ?? '') : '');
  protected readonly statusFilter = signal<AppointmentStatus | ''>('');
  protected readonly vets = signal<VetOption[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly items = signal<Appointment[]>([]);

  protected readonly formOpen = signal(false);
  protected readonly editing = signal<Appointment | null>(null);
  protected readonly pending = signal<PendingAction>(null);
  protected readonly busyId = signal<string | null>(null);

  protected readonly canCreate = computed(() => this.auth.can('appointments.create'));
  protected readonly canMarkDone = computed(() => this.auth.can('appointments.markDone'));
  protected readonly canCancel = computed(() => this.auth.can('appointments.cancel'));
  protected readonly canReschedule = computed(() => this.auth.can('appointments.update'));
  protected readonly canDelete = computed(() => this.auth.can('appointments.delete'));

  constructor() {
    this.staffApi
      .vets()
      .pipe(catchError(() => of([] as VetOption[])), takeUntilDestroyed())
      .subscribe((vets) => this.vets.set(vets));
    this.load();
  }

  protected shiftDay(delta: number): void {
    this.day.set(addDays(this.day(), delta));
    this.load();
  }

  protected setDay(value: string): void {
    if (!value) return;
    this.day.set(value);
    this.load();
  }

  protected goToday(): void {
    this.day.set(this.today);
    this.load();
  }

  protected setVet(value: string): void {
    this.vetFilter.set(value);
    this.load();
  }

  protected setStatus(value: string): void {
    this.statusFilter.set(value as AppointmentStatus | '');
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.api
      .list({ date: this.day(), vet: this.vetFilter() || undefined, status: this.statusFilter() || undefined, limit: 100 })
      .subscribe({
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

  protected openCreate(): void {
    this.editing.set(null);
    this.formOpen.set(true);
  }

  protected openReschedule(appointment: Appointment): void {
    this.editing.set(appointment);
    this.formOpen.set(true);
  }

  protected onSaved(): void {
    this.formOpen.set(false);
    this.editing.set(null);
    this.load();
  }

  protected markDone(appointment: Appointment): void {
    this.busyId.set(appointment.id);
    this.api.setStatus(appointment.id, 'done').subscribe({
      next: () => {
        this.busyId.set(null);
        this.toast.success(`Cita de ${appointment.pet?.name ?? 'la mascota'} atendida`);
        this.load();
      },
      error: (err) => {
        this.busyId.set(null);
        this.toast.error(toApiError(err).message);
      },
    });
  }

  protected confirmPending(): void {
    const action = this.pending();
    if (!action) return;
    const { appointment } = action;
    this.busyId.set(appointment.id);
    const request$: Observable<unknown> =
      action.kind === 'cancel' ? this.api.setStatus(appointment.id, 'cancelled') : this.api.remove(appointment.id);
    request$.subscribe({
      next: () => {
        this.busyId.set(null);
        this.pending.set(null);
        this.toast.success(action.kind === 'cancel' ? 'Cita cancelada' : 'Cita eliminada');
        this.load();
      },
      error: (err: unknown) => {
        this.busyId.set(null);
        this.pending.set(null);
        this.toast.error(toApiError(err).message);
      },
    });
  }

  protected pendingTitle(): string {
    const action = this.pending();
    if (!action) return '';
    const name = action.appointment.pet?.name ?? 'la mascota';
    return action.kind === 'cancel' ? `¿Cancelar la cita de ${name}?` : `¿Eliminar la cita de ${name}?`;
  }
}
