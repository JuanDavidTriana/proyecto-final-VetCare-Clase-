import { MENU } from '../../core/permissions/permissions.generated';
import type { Role } from '../../core/models/models';

export interface PortalMenuItem {
  label: string;
  path: string;
  icon: string;
}

const ICONS: Record<string, string> = {
  '/portal': 'lucideLayoutDashboard',
  '/portal/agenda': 'lucideCalendar',
  '/portal/mascotas': 'lucidePawPrint',
  '/portal/tutores': 'lucideUsers',
  '/portal/personal': 'lucideStethoscope',
  '/portal/mis-citas': 'lucideCalendarCheck',
};

/** Menú del portal para un rol, generado desde docs/permisos.json (RD-09). */
export function menuFor(role: Role | null): PortalMenuItem[] {
  if (!role) return [];
  return MENU.filter((item) => item.roles.includes(role)).map((item) => ({
    label: item.labelByRole?.[role] ?? item.label,
    path: item.path,
    icon: ICONS[item.path] ?? 'lucideLayoutDashboard',
  }));
}
