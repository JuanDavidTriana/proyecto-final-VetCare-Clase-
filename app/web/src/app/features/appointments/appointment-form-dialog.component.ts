import { ChangeDetectionStrategy, Component, effect, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Subject, catchError, debounceTime, distinctUntilChanged, map, of, switchMap } from 'rxjs';
import { AppointmentsApi } from '../../core/api/appointments.api';
import { PetsApi } from '../../core/api/pets.api';
import { StaffApi } from '../../core/api/staff.api';
import { AuthService } from '../../core/auth/auth.service';
import type { Appointment, AppointmentInput, VetOption } from '../../core/models/models';
import { ToastService } from '../../core/ui/toast.service';
import { toApiError } from '../../core/utils/api-error';
import { fromClinicDateTimeLocal, toClinicDateTimeLocal } from '../../core/utils/dates';
import { DialogComponent } from '../../shared/components/dialog/dialog.component';
import { FormFieldComponent } from '../../shared/components/form-field/form-field.component';
import { HlmButtonDirective } from '../../shared/ui/button/button.directive';
import { HlmInputDirective } from '../../shared/ui/input/input.directive';

export interface PetOption {
  id: string;
  name: string;
  tutor?: string;
}

export const CONFLICT_MESSAGE = 'El veterinario ya tiene una cita en ese horario (ventana de 30 min).';

/** HU-15 · Agendar o reprogramar una cita. Las horas se capturan en hora de Colombia (RN-15). */
@Component({
  selector: 'app-appointment-form-dialog',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, DialogComponent, FormFieldComponent, HlmButtonDirective, HlmInputDirective],
  templateUrl: './appointment-form-dialog.component.html',
})
export class AppointmentFormDialogComponent {
  private readonly fb = inject(FormBuilder);
  private readonly appointmentsApi = inject(AppointmentsApi);
  private readonly petsApi = inject(PetsApi);
  private readonly staffApi = inject(StaffApi);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);

  readonly open = input<boolean>(false);
  /** Cita a reprogramar; null para agendar una nueva. */
  readonly appointment = input<Appointment | null>(null);
  readonly presetPet = input<PetOption | null>(null);
  readonly saved = output<Appointment>();
  readonly closed = output<void>();

  protected readonly vets = signal<VetOption[]>([]);
  protected readonly petOptions = signal<PetOption[]>([]);
  protected readonly submitting = signal(false);
  protected readonly serverError = signal<string | null>(null);
  protected readonly serverFields = signal<Record<string, string>>({});
  protected readonly minDate = signal(toClinicDateTimeLocal(new Date()));
  private readonly petSearch$ = new Subject<string>();

  protected readonly form = this.fb.nonNullable.group({
    pet: ['', Validators.required],
    vet: ['', Validators.required],
    date: ['', Validators.required],
    reason: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(500)]],
  });

  constructor() {
    this.staffApi
      .vets()
      .pipe(catchError(() => of([] as VetOption[])), takeUntilDestroyed())
      .subscribe((vets) => this.vets.set(vets));

    effect(() => {
      if (!this.open()) return;
      const appt = this.appointment();
      const preset = this.presetPet();
      const me = this.auth.user();
      this.submitting.set(false);
      this.serverError.set(null);
      this.serverFields.set({});
      this.minDate.set(toClinicDateTimeLocal(new Date()));
      const petOption = appt?.pet ? { id: appt.pet.id, name: appt.pet.name } : preset;
      this.petOptions.set(petOption ? [petOption] : []);
      this.form.reset({
        pet: petOption?.id ?? '',
        vet: appt?.vet?.id ?? (me?.role === 'vet' ? me.id : ''),
        date: appt ? toClinicDateTimeLocal(appt.date) : '',
        reason: appt?.reason ?? '',
      });
    });

    this.petSearch$
      .pipe(
        debounceTime(300),
        distinctUntilChanged(),
        switchMap((search) =>
          search.trim().length < 2
            ? of([] as PetOption[])
            : this.petsApi.list({ search, limit: 10 }).pipe(
                map((page) => page.items.map((p) => ({ id: p.id, name: p.name, tutor: p.tutor?.name }))),
                catchError(() => of([] as PetOption[])),
              ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((options) => {
        this.petOptions.set(options);
        if (options.length === 1) this.form.controls.pet.setValue(options[0].id);
      });
  }

  protected get isEdit(): boolean {
    return this.appointment() !== null;
  }

  protected get hasFixedPet(): boolean {
    return this.isEdit || this.presetPet() !== null;
  }

  protected searchPet(value: string): void {
    this.petSearch$.next(value);
  }

  protected error(name: keyof typeof this.form.controls): string | null {
    const server = this.serverFields()[name];
    if (server) return server;
    const control = this.form.controls[name];
    if (!control.touched || control.valid) return null;
    if (control.hasError('required')) {
      const messages = { pet: 'Busca y elige la mascota.', vet: 'Elige el veterinario.', date: 'Elige fecha y hora.', reason: 'Escribe el motivo.' };
      return messages[name];
    }
    if (control.hasError('minlength')) return 'El motivo debe tener al menos 2 caracteres.';
    if (control.hasError('maxlength')) return 'El motivo no puede pasar de 500 caracteres.';
    return 'Revisa este campo.';
  }

  protected submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const raw = this.form.getRawValue();
    if (raw.date < toClinicDateTimeLocal(new Date())) {
      this.serverFields.set({ date: 'La fecha de la cita no puede estar en el pasado.' });
      return;
    }
    const body: AppointmentInput = {
      pet: raw.pet,
      vet: raw.vet,
      date: fromClinicDateTimeLocal(raw.date),
      reason: raw.reason.trim(),
    };
    const appt = this.appointment();
    const request$ = appt ? this.appointmentsApi.update(appt.id, body) : this.appointmentsApi.create(body);

    this.submitting.set(true);
    this.serverError.set(null);
    this.serverFields.set({});
    request$.subscribe({
      next: (saved) => {
        this.toast.success(appt ? 'Cita reprogramada' : 'Cita agendada');
        this.saved.emit(saved);
      },
      error: (err) => {
        this.submitting.set(false);
        const error = toApiError(err);
        if (error.status === 409) {
          // RN-09: el choque de horario se muestra en el campo de la hora.
          this.serverFields.set({ date: CONFLICT_MESSAGE });
          return;
        }
        this.serverFields.set(error.fields);
        this.serverError.set(Object.keys(error.fields).length ? null : error.message);
      },
    });
  }
}
