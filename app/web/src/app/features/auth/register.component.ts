import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { toApiError } from '../../core/utils/api-error';
import { HlmButtonDirective } from '../../shared/ui/button/button.directive';
import { HlmInputDirective } from '../../shared/ui/input/input.directive';
import { FormFieldComponent } from '../../shared/components/form-field/form-field.component';

export const PASSWORD_PATTERN = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,72}$/;

function passwordsMatch(group: AbstractControl): ValidationErrors | null {
  const password = group.get('password')?.value;
  const confirm = group.get('confirm')?.value;
  return password && confirm && password !== confirm ? { mismatch: true } : null;
}

/** HU-03 · Registro público. El backend siempre crea un tutor (`client`). */
@Component({
  selector: 'app-register',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, RouterLink, HlmButtonDirective, HlmInputDirective, FormFieldComponent],
  templateUrl: './register.component.html',
})
export class RegisterComponent {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly fb = inject(FormBuilder);

  protected readonly submitting = signal(false);
  protected readonly errorMessage = signal<string | null>(null);

  protected readonly form = this.fb.nonNullable.group(
    {
      name: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(100)]],
      email: ['', [Validators.required, Validators.email]],
      phone: ['', [Validators.pattern(/^\d{10}$/)]],
      password: ['', [Validators.required, Validators.pattern(PASSWORD_PATTERN)]],
      confirm: ['', [Validators.required]],
    },
    { validators: passwordsMatch },
  );

  protected fieldError(name: 'name' | 'email' | 'phone' | 'password' | 'confirm'): string | null {
    const control = this.form.controls[name];
    if (!control.touched) return null;
    if (name === 'confirm' && this.form.hasError('mismatch')) return 'Las contraseñas no coinciden.';
    if (control.valid) return null;
    const messages: Record<typeof name, string> = {
      name: 'Escribe tu nombre (mínimo 2 caracteres).',
      email: 'Escribe un correo válido.',
      phone: 'El teléfono tiene 10 dígitos, sin espacios.',
      password: 'Mínimo 8 caracteres, con mayúscula, minúscula y número.',
      confirm: 'Repite la contraseña.',
    };
    return messages[name];
  }

  protected submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.submitting.set(true);
    this.errorMessage.set(null);
    const { name, email, phone, password } = this.form.getRawValue();
    this.auth.signUp({ name, email, password, ...(phone ? { phone } : {}) }).subscribe({
      next: () => void this.router.navigateByUrl('/portal'),
      error: (err) => {
        this.submitting.set(false);
        const error = toApiError(err);
        this.errorMessage.set(
          error.status === 409 || error.status === 422 ? 'El correo ya está registrado.' : error.message,
        );
      },
    });
  }
}
