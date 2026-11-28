// ARCHIVO GENERADO por scripts/sync-permissions.mjs desde docs/permisos.json. No editar a mano.
// Versión de la matriz: 2 (2026-11-20).
import type { Role } from '../models/models';

export type Access = 'allow' | 'own' | 'deny';

export interface MenuEntry {
  label: string;
  labelByRole?: Partial<Record<Role, string>>;
  path: string;
  roles: Role[];
}

export const ENDPOINT_ACCESS = {
  "auth.signOut": {
    "owner": "allow",
    "vet": "allow",
    "assistant": "allow",
    "client": "allow"
  },
  "auth.session": {
    "owner": "allow",
    "vet": "allow",
    "assistant": "allow",
    "client": "allow"
  },
  "users.list": {
    "owner": "allow",
    "vet": "deny",
    "assistant": "deny",
    "client": "deny"
  },
  "users.create": {
    "owner": "allow",
    "vet": "deny",
    "assistant": "deny",
    "client": "deny"
  },
  "users.get": {
    "owner": "allow",
    "vet": "deny",
    "assistant": "deny",
    "client": "deny"
  },
  "users.update": {
    "owner": "allow",
    "vet": "deny",
    "assistant": "deny",
    "client": "deny"
  },
  "users.vets": {
    "owner": "allow",
    "vet": "allow",
    "assistant": "allow",
    "client": "deny"
  },
  "clients.list": {
    "owner": "allow",
    "vet": "allow",
    "assistant": "allow",
    "client": "deny"
  },
  "clients.create": {
    "owner": "allow",
    "vet": "allow",
    "assistant": "allow",
    "client": "deny"
  },
  "clients.get": {
    "owner": "allow",
    "vet": "allow",
    "assistant": "allow",
    "client": "deny"
  },
  "clients.update": {
    "owner": "allow",
    "vet": "allow",
    "assistant": "allow",
    "client": "deny"
  },
  "pets.list": {
    "owner": "allow",
    "vet": "allow",
    "assistant": "allow",
    "client": "own"
  },
  "pets.create": {
    "owner": "allow",
    "vet": "allow",
    "assistant": "allow",
    "client": "deny"
  },
  "pets.get": {
    "owner": "allow",
    "vet": "allow",
    "assistant": "allow",
    "client": "own"
  },
  "pets.update": {
    "owner": "allow",
    "vet": "allow",
    "assistant": "allow",
    "client": "deny"
  },
  "pets.delete": {
    "owner": "allow",
    "vet": "deny",
    "assistant": "deny",
    "client": "deny"
  },
  "appointments.list": {
    "owner": "allow",
    "vet": "allow",
    "assistant": "allow",
    "client": "own"
  },
  "appointments.create": {
    "owner": "allow",
    "vet": "allow",
    "assistant": "allow",
    "client": "deny"
  },
  "appointments.get": {
    "owner": "allow",
    "vet": "allow",
    "assistant": "allow",
    "client": "own"
  },
  "appointments.update": {
    "owner": "allow",
    "vet": "allow",
    "assistant": "allow",
    "client": "deny"
  },
  "appointments.markDone": {
    "owner": "allow",
    "vet": "allow",
    "assistant": "deny",
    "client": "deny"
  },
  "appointments.cancel": {
    "owner": "allow",
    "vet": "allow",
    "assistant": "allow",
    "client": "deny"
  },
  "appointments.delete": {
    "owner": "allow",
    "vet": "deny",
    "assistant": "deny",
    "client": "deny"
  },
  "records.list": {
    "owner": "allow",
    "vet": "allow",
    "assistant": "allow",
    "client": "own"
  },
  "records.create": {
    "owner": "deny",
    "vet": "allow",
    "assistant": "deny",
    "client": "deny"
  },
  "vaccinations.list": {
    "owner": "allow",
    "vet": "allow",
    "assistant": "allow",
    "client": "own"
  },
  "vaccinations.create": {
    "owner": "deny",
    "vet": "allow",
    "assistant": "allow",
    "client": "deny"
  },
  "vaccinations.due": {
    "owner": "allow",
    "vet": "allow",
    "assistant": "allow",
    "client": "deny"
  },
  "dashboard.get": {
    "owner": "allow",
    "vet": "own",
    "assistant": "allow",
    "client": "deny"
  }
} as const satisfies Record<string, Record<Role, Access>>;

export type EndpointId = keyof typeof ENDPOINT_ACCESS;

export const MENU: MenuEntry[] = [
  {
    "label": "Inicio",
    "path": "/portal",
    "roles": [
      "owner",
      "vet",
      "assistant",
      "client"
    ]
  },
  {
    "label": "Agenda",
    "path": "/portal/agenda",
    "roles": [
      "owner",
      "vet",
      "assistant"
    ]
  },
  {
    "label": "Mascotas",
    "labelByRole": {
      "client": "Mis mascotas"
    },
    "path": "/portal/mascotas",
    "roles": [
      "owner",
      "vet",
      "assistant",
      "client"
    ]
  },
  {
    "label": "Tutores",
    "path": "/portal/tutores",
    "roles": [
      "owner",
      "vet",
      "assistant"
    ]
  },
  {
    "label": "Personal",
    "path": "/portal/personal",
    "roles": [
      "owner"
    ]
  },
  {
    "label": "Mis citas",
    "path": "/portal/mis-citas",
    "roles": [
      "client"
    ]
  }
];
