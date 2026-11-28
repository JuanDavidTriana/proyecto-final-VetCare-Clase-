import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { toApiError } from '../../core/utils/api-error';
import { HlmButtonDirective } from '../../shared/ui/button/button.directive';
import { HlmInputDirective } from '../../shared/ui/input/input.directive';
import { FormFieldComponent } from '../../shared/components/form-field/form-field.component';

/** HU-11 · Inicio de sesión con correo y contraseña. */
@Component({
  selector: 'app-login',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, RouterLink, HlmButtonDirective, HlmInputDirective, FormFieldComponent],
  templateUrl: './login.component.html',
})
export class LoginComponent {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly fb = inject(FormBuilder);

  /** Ruta a la que se vuelve después de iniciar sesión (viene del authGuard o del interceptor de 401). */
  readonly returnUrl = input<string>('');

  protected readonly submitting = signal(false);
  protected readonly errorMessage = signal<string | null>(null);

  protected readonly form = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(8)]],
  });

  protected fieldError(name: 'email' | 'password'): string | null {
    const control = this.form.controls[name];
    if (!control.touched || control.valid) return null;
    if (control.hasError('required')) return name === 'email' ? 'Escribe tu correo.' : 'Escribe tu contraseña.';
    if (control.hasError('email')) return 'Escribe un correo válido.';
    if (control.hasError('minlength')) return 'La contraseña tiene al menos 8 caracteres.';
    return null;
  }

  protected submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.submitting.set(true);
    this.errorMessage.set(null);
    const { email, password } = this.form.getRawValue();
    this.auth.signIn(email, password).subscribe({
      next: () => {
        const target = this.returnUrl()?.startsWith('/portal') ? this.returnUrl() : '/portal';
        void this.router.navigateByUrl(target);
      },
      error: (err) => {
        this.submitting.set(false);
        const error = toApiError(err);
        // Mensaje genérico ante credenciales inválidas (HU-02): no revela si el correo existe.
        this.errorMessage.set(
          error.status === 401 || error.status === 400 || error.status === 403
            ? 'Correo o contraseña incorrectos, o la cuenta está inactiva.'
            : error.message,
        );
      },
    });
  }
}
