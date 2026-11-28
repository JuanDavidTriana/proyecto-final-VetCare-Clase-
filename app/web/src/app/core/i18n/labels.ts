/**
 * RD-08 · Única fuente de traducciones de los valores del dominio (AGENTS.md §9).
 * Ningún componente debe tener su propio mapa: siempre se importa desde aquí.
 */
import type { AppointmentStatus, Role, Sex, Species } from '../models/models';

export const ROLE_LABELS: Record<Role, string> = {
  owner: 'Dueño',
  vet: 'Veterinario',
  assistant: 'Auxiliar',
  client: 'Tutor',
};

export const SPECIES_LABELS: Record<Species, string> = {
  dog: 'Perro',
  cat: 'Gato',
  bird: 'Ave',
  rabbit: 'Conejo',
  other: 'Otro',
};

export const SEX_LABELS: Record<Sex, string> = {
  M: 'Macho',
  F: 'Hembra',
};

export const STATUS_LABELS: Record<AppointmentStatus, string> = {
  scheduled: 'Programada',
  done: 'Atendida',
  cancelled: 'Cancelada',
};

export const ACTIVE_LABELS = {
  true: 'Activo',
  false: 'Inactivo',
} as const;

/** Traduce un valor del dominio. Si llega algo desconocido devuelve un guion, nunca el valor técnico. */
export function label<K extends string>(map: Record<K, string>, value: K | null | undefined): string {
  return value != null && value in map ? map[value] : '—';
}
