import { ChangeDetectionStrategy, Component, effect, inject, input, output, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { StaffApi } from '../../core/api/staff.api';
import { ROLE_LABELS } from '../../core/i18n/labels';
import type { StaffInput, StaffMember } from '../../core/models/models';
import { ToastService } from '../../core/ui/toast.service';
import { toApiError } from '../../core/utils/api-error';
import { DialogComponent } from '../../shared/components/dialog/dialog.component';
import { FormFieldComponent } from '../../shared/components/form-field/form-field.component';
import { HlmButtonDirective } from '../../shared/ui/button/button.directive';
import { HlmInputDirective } from '../../shared/ui/input/input.directive';

const PASSWORD_PATTERN = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,72}$/;

/** HU-05 / HU-06 · Crear o editar veterinarios y auxiliares. Solo el dueño. */
@Component({
  selector: 'app-staff-form-dialog',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, DialogComponent, FormFieldComponent, HlmButtonDirective, HlmInputDirective],
  template: `
    <app-dialog [open]="open()" [title]="isEdit ? 'Editar integrante' : 'Agregar integrante'" (closed)="closed.emit()">
      <form class="space-y-4" [formGroup]="form" (ngSubmit)="submit()" novalidate>
        @if (serverError()) {
          <div role="alert" class="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{{ serverError() }}</div>
        }
        <div class="grid sm:grid-cols-2 gap-4">
          <app-form-field label="Nombre completo" for="staff-name" [error]="error('name')">
            <input hlmInput id="staff-name" formControlName="name" [error]="!!error('name')" />
          </app-form-field>
          <app-form-field label="Rol" for="staff-role">
            <select hlmInput id="staff-role" formControlName="role">
              <option value="vet">{{ roleLabels.vet }}</option>
              <option value="assistant">{{ roleLabels.assistant }}</option>
            </select>
          </app-form-field>
          <app-form-field label="Correo" for="staff-email" [error]="error('email')" [hint]="isEdit ? 'El correo no se puede cambiar.' : ''">
            <input hlmInput id="staff-email" type="email" formControlName="email" [error]="!!error('email')" />
          </app-form-field>
          <app-form-field label="Teléfono" for="staff-phone" [optional]="true" [error]="error('phone')">
            <input hlmInput id="staff-phone" type="tel" inputmode="numeric" formControlName="phone" [error]="!!error('phone')" />
          </app-form-field>
          <app-form-field label="Documento" for="staff-document" [optional]="true" [error]="error('document')">
            <input hlmInput id="staff-document" formControlName="document" [error]="!!error('document')" />
          </app-form-field>
          @if (!isEdit) {
            <app-form-field label="Contraseña inicial" for="staff-password" [error]="error('password')"
              hint="Mínimo 8 caracteres, con mayúscula, minúscula y número.">
              <input hlmInput id="staff-password" type="text" autocomplete="off" formControlName="password" [error]="!!error('password')" />
            </app-form-field>
          }
        </div>
        <div class="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2">
          <button hlmBtn variant="outline" type="button" (click)="closed.emit()">Cancelar</button>
          <button hlmBtn type="submit" [disabled]="submitting()">{{ submitting() ? 'Guardando…' : 'Guardar' }}</button>
        </div>
      </form>
    </app-dialog>
  `,
})
export class StaffFormDialogComponent {
  private readonly fb = inject(FormBuilder);
  private readonly api = inject(StaffApi);
  private readonly toast = inject(ToastService);

  readonly open = input<boolean>(false);
  readonly member = input<StaffMember | null>(null);
  readonly saved = output<StaffMember>();
  readonly closed = output<void>();

  protected readonly roleLabels = ROLE_LABELS;
  protected readonly submitting = signal(false);
  protected readonly serverError = signal<string | null>(null);
  protected readonly serverFields = signal<Record<string, string>>({});

  protected readonly form = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(100)]],
    role: this.fb.nonNullable.control<'vet' | 'assistant'>('vet'),
    email: ['', [Validators.required, Validators.email]],
    phone: ['', Validators.pattern(/^\d{10}$/)],
    document: ['', [Validators.minLength(5), Validators.maxLength(20)]],
    password: [''],
  });

  constructor() {
    effect(() => {
      if (!this.open()) return;
      const member = this.member();
      this.submitting.set(false);
      this.serverError.set(null);
      this.serverFields.set({});
      this.form.reset({
        name: member?.name ?? '',
        role: member?.role === 'assistant' ? 'assistant' : 'vet',
        email: member?.email ?? '',
        phone: member?.phone ?? '',
        document: member?.document ?? '',
        password: '',
      });
      const { email, password } = this.form.controls;
      if (member) email.disable();
      else email.enable();
      password.setValidators(member ? [] : [Validators.required, Validators.pattern(PASSWORD_PATTERN)]);
      password.updateValueAndValidity();
    });
  }

  protected get isEdit(): boolean {
    return this.member() !== null;
  }

  protected error(name: 'name' | 'email' | 'phone' | 'document' | 'password'): string | null {
    const server = this.serverFields()[name];
    if (server) return server;
    const control = this.form.controls[name];
    if (!control.touched || control.valid) return null;
    const messages = {
      name: 'Escribe el nombre (mínimo 2 caracteres).',
      email: 'Escribe un correo válido.',
      phone: 'El teléfono tiene 10 dígitos, sin espacios.',
      document: 'El documento tiene entre 5 y 20 caracteres.',
      password: 'Mínimo 8 caracteres, con mayúscula, minúscula y número.',
    };
    return messages[name];
  }

  protected submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const raw = this.form.getRawValue();
    const body: StaffInput = { name: raw.name.trim(), role: raw.role };
    if (raw.phone.trim()) body.phone = raw.phone.trim();
    if (raw.document.trim()) body.document = raw.document.trim();
    const member = this.member();
    const request$ = member
      ? this.api.update(member.id, body)
      : this.api.create({ ...body, email: raw.email.trim(), password: raw.password });

    this.submitting.set(true);
    this.serverError.set(null);
    request$.subscribe({
      next: (saved) => {
        this.toast.success(member ? 'Integrante actualizado' : 'Integrante agregado');
        this.saved.emit(saved);
      },
      error: (err) => {
        this.submitting.set(false);
        const error = toApiError(err);
        if (error.status === 409) {
          this.serverFields.set({ email: 'Ya existe una cuenta con ese correo.' });
          return;
        }
        this.serverFields.set(error.fields);
        this.serverError.set(Object.keys(error.fields).length ? null : error.message);
      },
    });
  }
}
