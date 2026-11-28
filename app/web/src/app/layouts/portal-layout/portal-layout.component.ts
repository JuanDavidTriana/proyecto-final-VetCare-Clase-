import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { NgIconComponent, provideIcons } from '@ng-icons/core';
import {
  lucideCalendar,
  lucideCalendarCheck,
  lucideLayoutDashboard,
  lucideLogOut,
  lucideMenu,
  lucidePawPrint,
  lucideStethoscope,
  lucideUsers,
  lucideX,
} from '@ng-icons/lucide';
import { AuthService } from '../../core/auth/auth.service';
import { ROLE_LABELS, label } from '../../core/i18n/labels';
import { HlmBadgeDirective } from '../../shared/ui/badge/badge.directive';
import { HlmButtonDirective } from '../../shared/ui/button/button.directive';
import { ToastOutletComponent } from '../../shared/components/toast-outlet/toast-outlet.component';
import { menuFor } from './portal-menu';

/** Layout del portal: sidebar por rol (drawer en móvil) y topbar con usuario y rol (AGENTS.md §6). */
@Component({
  selector: 'app-portal-layout',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, NgIconComponent, HlmBadgeDirective, HlmButtonDirective, ToastOutletComponent],
  providers: [
    provideIcons({
      lucideLayoutDashboard,
      lucideCalendar,
      lucidePawPrint,
      lucideUsers,
      lucideStethoscope,
      lucideCalendarCheck,
      lucideLogOut,
      lucideMenu,
      lucideX,
    }),
  ],
  templateUrl: './portal-layout.component.html',
})
export class PortalLayoutComponent {
  protected readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  protected readonly drawerOpen = signal(false);
  protected readonly menu = computed(() => menuFor(this.auth.role()));
  protected readonly roleLabel = computed(() => label(ROLE_LABELS, this.auth.role()));

  protected signOut(): void {
    this.auth.signOut().subscribe(() => void this.router.navigate(['/login']));
  }
}
