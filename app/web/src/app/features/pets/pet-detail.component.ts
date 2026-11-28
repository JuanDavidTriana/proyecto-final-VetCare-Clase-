import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { NgIconComponent, provideIcons } from '@ng-icons/core';
import { lucideArrowLeft, lucideCalendar, lucidePencil, lucidePhone, lucideTrash2 } from '@ng-icons/lucide';
import { forkJoin, of, catchError } from 'rxjs';
import { AppointmentsApi } from '../../core/api/appointments.api';
import { PetsApi } from '../../core/api/pets.api';
import { AuthService } from '../../core/auth/auth.service';
import { SEX_LABELS, SPECIES_LABELS, label } from '../../core/i18n/labels';
import type { Appointment, Pet } from '../../core/models/models';
import { ToastService } from '../../core/ui/toast.service';
import { toApiError } from '../../core/utils/api-error';
import { ConfirmDialogComponent } from '../../shared/components/confirm-dialog/confirm-dialog.component';
import { ErrorStateComponent } from '../../shared/components/error-state/error-state.component';
import { StatusBadgeComponent } from '../../shared/components/status-badge/status-badge.component';
import { HlmButtonDirective } from '../../shared/ui/button/button.directive';
import {
  HlmCardContentDirective,
  HlmCardDirective,
  HlmCardHeaderDirective,
  HlmCardTitleDirective,
} from '../../shared/ui/card/card.directive';
import { HlmSkeletonDirective } from '../../shared/ui/skeleton/skeleton.directive';
import { AppointmentFormDialogComponent } from '../appointments/appointment-form-dialog.component';
import { PetFormDialogComponent } from './pet-form-dialog.component';

/** HU-12 · Ficha de la mascota: datos, tutor y próximas citas. Botones según el rol (D-01, D-03, D-04). */
@Component({
  selector: 'app-pet-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    RouterLink,
    NgIconComponent,
    HlmButtonDirective,
    HlmCardDirective,
    HlmCardHeaderDirective,
    HlmCardTitleDirective,
    HlmCardContentDirective,
    HlmSkeletonDirective,
    ErrorStateComponent,
    StatusBadgeComponent,
    ConfirmDialogComponent,
    PetFormDialogComponent,
    AppointmentFormDialogComponent,
  ],
  providers: [provideIcons({ lucideArrowLeft, lucidePencil, lucideTrash2, lucideCalendar, lucidePhone })],
  templateUrl: './pet-detail.component.html',
})
export class PetDetailComponent {
  private readonly petsApi = inject(PetsApi);
  private readonly appointmentsApi = inject(AppointmentsApi);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  protected readonly auth = inject(AuthService);

  /** Id de la ruta (withComponentInputBinding). */
  readonly id = input.required<string>();

  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly pet = signal<Pet | null>(null);
  protected readonly upcoming = signal<Appointment[]>([]);
  protected readonly editOpen = signal(false);
  protected readonly scheduleOpen = signal(false);
  protected readonly deleteOpen = signal(false);
  protected readonly deleting = signal(false);

  protected readonly canEdit = computed(() => this.auth.can('pets.update'));
  protected readonly canDelete = computed(() => this.auth.can('pets.delete'));
  protected readonly canSchedule = computed(() => this.auth.can('appointments.create'));
  protected readonly backLabel = computed(() => (this.auth.isStaff() ? 'Mascotas' : 'Mis mascotas'));

  constructor() {
    effect(() => this.load(this.id()));
  }

  protected speciesText(pet: Pet): string {
    return label(SPECIES_LABELS, pet.species);
  }

  protected sexText(pet: Pet): string {
    return label(SEX_LABELS, pet.sex);
  }

  protected load(id: string = this.id()): void {
    this.loading.set(true);
    this.error.set(null);
    forkJoin({
      pet: this.petsApi.get(id),
      appointments: this.appointmentsApi
        .list({ pet: id, status: 'scheduled', limit: 50 })
        .pipe(catchError(() => of({ items: [] as Appointment[] }))),
    }).subscribe({
      next: ({ pet, appointments }) => {
        this.pet.set(pet);
        // El API ya filtra por mascota para el personal; para el tutor filtramos aquí por si trae varias mascotas.
        const now = Date.now();
        this.upcoming.set(
          appointments.items
            .filter((a) => a.pet?.id === id && new Date(a.date).getTime() >= now)
            .sort((a, b) => a.date.localeCompare(b.date)),
        );
        this.loading.set(false);
      },
      error: (err) => {
        const apiError = toApiError(err);
        this.error.set(apiError.status === 404 ? 'No encontramos esta mascota.' : apiError.message);
        this.loading.set(false);
      },
    });
  }

  protected onEdited(pet: Pet): void {
    this.editOpen.set(false);
    // Editar no cambia el tutor: si la respuesta no lo trae, se conserva el que ya se mostraba.
    this.pet.update((current) => ({ ...pet, tutor: pet.tutor ?? current?.tutor ?? null }));
  }

  protected onScheduled(): void {
    this.scheduleOpen.set(false);
    this.load();
  }

  protected confirmDelete(): void {
    const pet = this.pet();
    if (!pet) return;
    this.deleting.set(true);
    this.petsApi.remove(pet.id).subscribe({
      next: () => {
        this.toast.success(`${pet.name} fue eliminada`);
        void this.router.navigate(['/portal/mascotas']);
      },
      error: (err) => {
        this.deleting.set(false);
        this.deleteOpen.set(false);
        this.toast.error(toApiError(err).message);
      },
    });
  }
}
