import { ChangeDetectionStrategy, Component, effect, inject, input, output, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Subject, debounceTime, distinctUntilChanged, switchMap, of, catchError, map } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ClientsApi } from '../../core/api/clients.api';
import { PetsApi } from '../../core/api/pets.api';
import { SEX_LABELS, SPECIES_LABELS } from '../../core/i18n/labels';
import { SPECIES, type Pet, type PetInput, type Sex, type Species, type TutorSummary } from '../../core/models/models';
import { ToastService } from '../../core/ui/toast.service';
import { toApiError } from '../../core/utils/api-error';
import { clinicDay } from '../../core/utils/dates';
import { DialogComponent } from '../../shared/components/dialog/dialog.component';
import { FormFieldComponent } from '../../shared/components/form-field/form-field.component';
import { HlmButtonDirective } from '../../shared/ui/button/button.directive';
import { HlmInputDirective } from '../../shared/ui/input/input.directive';

/** HU-12 · Alta y edición de mascota. Solo el personal llega aquí (D-01). */
@Component({
  selector: 'app-pet-form-dialog',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, DialogComponent, FormFieldComponent, HlmButtonDirective, HlmInputDirective],
  templateUrl: './pet-form-dialog.component.html',
})
export class PetFormDialogComponent {
  private readonly fb = inject(FormBuilder);
  private readonly petsApi = inject(PetsApi);
  private readonly clientsApi = inject(ClientsApi);
  private readonly toast = inject(ToastService);

  readonly open = input<boolean>(false);
  /** Mascota a editar; null para crear. */
  readonly pet = input<Pet | null>(null);
  /** Tutor ya elegido (desde la ficha del tutor). */
  readonly presetTutor = input<TutorSummary | null>(null);
  readonly saved = output<Pet>();
  readonly closed = output<void>();

  protected readonly species = SPECIES;
  protected readonly speciesLabels = SPECIES_LABELS;
  protected readonly sexLabels = SEX_LABELS;
  protected readonly today = clinicDay();
  protected readonly submitting = signal(false);
  protected readonly serverError = signal<string | null>(null);
  protected readonly serverFields = signal<Record<string, string>>({});
  protected readonly tutorOptions = signal<TutorSummary[]>([]);
  private readonly tutorSearch$ = new Subject<string>();

  protected readonly form = this.fb.group({
    name: this.fb.nonNullable.control('', [Validators.required, Validators.maxLength(100)]),
    species: this.fb.nonNullable.control<Species>('dog', Validators.required),
    sex: this.fb.nonNullable.control<Sex>('M', Validators.required),
    breed: this.fb.nonNullable.control('', Validators.maxLength(100)),
    birthDate: this.fb.nonNullable.control(''),
    weightKg: this.fb.control<number | null>(null, Validators.min(0)),
    notes: this.fb.nonNullable.control('', Validators.maxLength(1000)),
    owner: this.fb.nonNullable.control(''),
  });

  constructor() {
    effect(() => {
      if (!this.open()) return;
      const pet = this.pet();
      const preset = this.presetTutor();
      this.serverError.set(null);
      this.serverFields.set({});
      this.submitting.set(false);
      this.form.reset({
        name: pet?.name ?? '',
        species: pet?.species ?? 'dog',
        sex: pet?.sex ?? 'M',
        breed: pet?.breed ?? '',
        birthDate: pet?.birthDate ? pet.birthDate.slice(0, 10) : '',
        weightKg: pet?.weightKg ?? null,
        notes: pet?.notes ?? '',
        owner: preset?.id ?? '',
      });
      this.tutorOptions.set(preset ? [preset] : []);
      const owner = this.form.controls.owner;
      owner.setValidators(pet ? [] : [Validators.required]);
      owner.updateValueAndValidity();
    });

    this.tutorSearch$
      .pipe(
        debounceTime(300),
        distinctUntilChanged(),
        switchMap((search) =>
          search.trim().length < 2
            ? of([] as TutorSummary[])
            : this.clientsApi.list({ search, active: true, limit: 10 }).pipe(
                map((page) => page.items.map((c) => ({ id: c.id, name: c.name, phone: c.phone ?? null }))),
                catchError(() => of([] as TutorSummary[])),
              ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((options) => {
        this.tutorOptions.set(options);
        if (options.length === 1) this.form.controls.owner.setValue(options[0].id);
      });
  }

  protected get isEdit(): boolean {
    return this.pet() !== null;
  }

  protected searchTutor(value: string): void {
    this.tutorSearch$.next(value);
  }

  protected error(name: keyof typeof this.form.controls): string | null {
    const control = this.form.controls[name];
    const server = this.serverFields()[name];
    if (server) return server;
    if (!control.touched || control.valid) return null;
    if (control.hasError('required')) return name === 'owner' ? 'Busca y elige el tutor.' : 'Este campo es obligatorio.';
    if (control.hasError('min')) return 'El peso no puede ser negativo.';
    if (control.hasError('maxlength')) return 'El texto es demasiado largo.';
    return 'Revisa este campo.';
  }

  protected submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const raw = this.form.getRawValue();
    if (raw.birthDate && raw.birthDate > this.today) {
      this.serverFields.set({ birthDate: 'La fecha de nacimiento no puede ser futura.' });
      return;
    }
    const body: PetInput = {
      name: raw.name.trim(),
      species: raw.species,
      sex: raw.sex,
      ...(raw.breed.trim() ? { breed: raw.breed.trim() } : {}),
      ...(raw.birthDate ? { birthDate: raw.birthDate } : {}),
      ...(raw.weightKg !== null && raw.weightKg !== undefined ? { weightKg: Number(raw.weightKg) } : {}),
      ...(raw.notes.trim() ? { notes: raw.notes.trim() } : {}),
    };
    const pet = this.pet();
    const request$ = pet ? this.petsApi.update(pet.id, body) : this.petsApi.create({ ...body, owner: raw.owner });

    this.submitting.set(true);
    this.serverError.set(null);
    request$.subscribe({
      next: (savedPet) => {
        this.toast.success(pet ? 'Mascota actualizada' : 'Mascota registrada');
        this.saved.emit(savedPet);
      },
      error: (err) => {
        this.submitting.set(false);
        const error = toApiError(err);
        this.serverFields.set(error.fields);
        this.serverError.set(Object.keys(error.fields).length ? null : error.message);
      },
    });
  }
}
