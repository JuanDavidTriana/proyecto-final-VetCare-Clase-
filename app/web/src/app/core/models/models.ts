export type Role = 'owner' | 'vet' | 'assistant' | 'client';
export type Species = 'dog' | 'cat' | 'bird' | 'rabbit' | 'other';
export type Sex = 'M' | 'F';
export type AppointmentStatus = 'scheduled' | 'done' | 'cancelled';

export const ROLES: readonly Role[] = ['owner', 'vet', 'assistant', 'client'];
export const STAFF_ROLES: readonly Role[] = ['owner', 'vet', 'assistant'];
export const SPECIES: readonly Species[] = ['dog', 'cat', 'bird', 'rabbit', 'other'];

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  role: Role;
  active?: boolean;
  phone?: string | null;
}

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
  pages: number;
}

export interface TutorSummary {
  id: string;
  name: string;
  phone: string | null;
}

export interface Pet {
  id: string;
  name: string;
  species: Species;
  breed?: string;
  sex: Sex;
  birthDate?: string;
  weightKg?: number;
  notes?: string;
  owner: string;
  tutor: TutorSummary | null;
  createdAt?: string;
}

export interface PetInput {
  name: string;
  species: Species;
  sex: Sex;
  breed?: string;
  birthDate?: string;
  weightKg?: number;
  notes?: string;
  owner?: string;
}

export interface Client {
  id: string;
  name: string;
  email: string;
  phone?: string;
  document?: string;
  active: boolean;
  role: 'client';
  pets?: Omit<Pet, 'tutor'>[];
  createdAt?: string;
}

export interface ClientInput {
  name: string;
  email?: string;
  phone?: string;
  document?: string;
  password?: string;
  active?: boolean;
}

export interface StaffMember {
  id: string;
  name: string;
  email: string;
  role: Role;
  phone?: string;
  document?: string;
  active: boolean;
}

export interface StaffInput {
  name: string;
  email?: string;
  password?: string;
  role?: 'vet' | 'assistant';
  phone?: string;
  document?: string;
  active?: boolean;
}

export interface VetOption {
  id: string;
  name: string;
}

export interface Appointment {
  id: string;
  pet: { id: string; name: string; species: Species; breed?: string; owner: string } | null;
  vet: { id: string; name: string; email?: string; phone?: string } | null;
  createdBy?: { id: string; name: string; role: Role } | null;
  date: string;
  reason: string;
  status: AppointmentStatus;
}

export interface AppointmentInput {
  pet: string;
  vet: string;
  date: string;
  reason: string;
}

export interface AppointmentFilters {
  date?: string;
  vet?: string;
  pet?: string;
  status?: AppointmentStatus;
  page?: number;
  limit?: number;
}
