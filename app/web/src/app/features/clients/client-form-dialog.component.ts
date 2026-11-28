import { ChangeDetectionStrategy, Component, effect, inject, input, output, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { NgIconComponent, provideIcons } from '@ng-icons/core';
import { lucideKeyRound } from '@ng-icons/lucide';
import { ClientsApi } from '../../core/api/clients.api';
import type { Client, ClientInput } from '../../core/models/models';
import { ToastService } from '../../core/ui/toast.service';
import { toApiError } from '../../core/utils/api-error';
import { generatePassword } from '../../core/utils/password';
import { DialogComponent } from '../../shared/components/dialog/dialog.component';
import { FormFieldComponent } from '../../shared/components/form-field/form-field.component';
import { HlmButtonDirective } from '../../shared/ui/button/button.directive';
import { HlmInputDirective } from '../../shared/ui/input/input.directive';

const PASSWORD_PATTERN = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,72}$/;

/** HU-07 / HU-12 · Registrar o editar un tutor. */
@Component({
  selector: 'app-client-form-dialog',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, NgIconComponent, DialogComponent, FormFieldComponent, HlmButtonDirective, HlmInputDirective],
  providers: [provideIcons({ lucideKeyRound })],
  templateUrl: './client-form-dialog.component.html',
})
export class ClientFormDialogComponent {
  private readonly fb = inject(FormBuilder);
  private readonly api = inject(ClientsApi);
  private readonly toast = inject(ToastService);

  readonly open = input<boolean>(false);
  readonly client = input<Client | null>(null);
  readonly saved = output<Client>();
  readonly closed = output<void>();

  protected readonly submitting = signal(false);
  protected readonly serverError = signal<string | null>(null);
  protected readonly serverFields = signal<Record<string, string>>({});
  /** Contraseña temporal generada por el API: se muestra una sola vez (HU-07). */
  protected readonly temporaryPassword = signal<string | null>(null);
  private created: Client | null = null;

  protected readonly form = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(100)]],
    email: ['', [Validators.required, Validators.email]],
    phone: ['', Validators.pattern(/^\d{10}$/)],
    document: ['', [Validators.minLength(5), Validators.maxLength(20)]],
    password: ['', Validators.pattern(PASSWORD_PATTERN)],
    active: [true],
  });

  constructor() {
    effect(() => {
      if (!this.open()) return;
      const client = this.client();
      this.submitting.set(false);
      this.serverError.set(null);
      this.serverFields.set({});
      this.temporaryPassword.set(null);
      this.created = null;
      this.form.reset({
        name: client?.name ?? '',
        email: client?.email ?? '',
        phone: client?.phone ?? '',
        document: client?.document ?? '',
        password: '',
        active: client?.active ?? true,
      });
      if (client) this.form.controls.email.disable();
      else this.form.controls.email.enable();
    });
  }

  protected get isEdit(): boolean {
    return this.client() !== null;
  }

  protected generate(): void {
    this.form.controls.password.setValue(generatePassword());
    this.form.controls.password.markAsTouched();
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

  protected finish(): void {
    if (this.created) this.saved.emit(this.created);
  }

  protected submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const raw = this.form.getRawValue();
    const optional = (value: string) => (value.trim() ? value.trim() : undefined);
    const client = this.client();
    this.submitting.set(true);
    this.serverError.set(null);
    this.serverFields.set({});

    const onError = (err: unknown) => {
      this.submitting.set(false);
      const error = toApiError(err);
      if (error.status === 409) {
        this.serverFields.set({ email: 'Ya existe una cuenta con ese correo.' });
        return;
      }
      this.serverFields.set(error.fields);
      this.serverError.set(Object.keys(error.fields).length ? null : error.message);
    };

    if (client) {
      const body: Partial<ClientInput> = { name: raw.name.trim(), active: raw.active };
      if (optional(raw.phone)) body.phone = raw.phone.trim();
      if (optional(raw.document)) body.document = raw.document.trim();
      this.api.update(client.id, body).subscribe({
        next: (updated) => {
          this.toast.success('Tutor actualizado');
          this.saved.emit(updated);
        },
        error: onError,
      });
      return;
    }

    const body: ClientInput = {
      name: raw.name.trim(),
      email: raw.email.trim(),
      phone: optional(raw.phone),
      document: optional(raw.document),
      password: optional(raw.password),
    };
    this.api.create(body).subscribe({
      next: ({ client: createdClient, temporaryPassword }) => {
        this.toast.success('Tutor registrado');
        if (temporaryPassword) {
          this.created = createdClient;
          this.submitting.set(false);
          this.temporaryPassword.set(temporaryPassword);
        } else {
          this.saved.emit(createdClient);
        }
      },
      error: onError,
    });
  }
}
