#!/usr/bin/env node
/**
 * RD-09 · Genera src/app/core/permissions/permissions.generated.ts desde docs/permisos.json,
 * la fuente única de verdad de permisos. El menú del portal y los botones por rol leen ese archivo.
 *
 *   node scripts/sync-permissions.mjs          → regenera el archivo
 *   node scripts/sync-permissions.mjs --check  → falla si el archivo no coincide con permisos.json (CI)
 *
 * El archivo generado se versiona porque el build de Docker solo ve la carpeta app/web.
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const source = resolve(here, '../../../docs/permisos.json');
const target = resolve(here, '../src/app/core/permissions/permissions.generated.ts');

export function render(matrix) {
  const endpoints = Object.fromEntries(
    matrix.endpoints.filter((e) => e.roles).map((e) => [e.id, e.roles]),
  );
  const menu = matrix.menu.map((item) => ({
    label: item.label,
    ...(item.labelByRole ? { labelByRole: item.labelByRole } : {}),
    path: item.path,
    roles: item.roles,
  }));
  return `// ARCHIVO GENERADO por scripts/sync-permissions.mjs desde docs/permisos.json. No editar a mano.
// Versión de la matriz: ${matrix.version} (${matrix.updatedAt}).
import type { Role } from '../models/models';

export type Access = 'allow' | 'own' | 'deny';

export interface MenuEntry {
  label: string;
  labelByRole?: Partial<Record<Role, string>>;
  path: string;
  roles: Role[];
}

export const ENDPOINT_ACCESS = ${JSON.stringify(endpoints, null, 2)} as const satisfies Record<string, Record<Role, Access>>;

export type EndpointId = keyof typeof ENDPOINT_ACCESS;

export const MENU: MenuEntry[] = ${JSON.stringify(menu, null, 2)};
`;
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const output = render(JSON.parse(readFileSync(source, 'utf8')));
  if (process.argv.includes('--check')) {
    const current = existsSync(target) ? readFileSync(target, 'utf8') : '';
    if (current !== output) {
      console.error('RD-09: permissions.generated.ts no coincide con docs/permisos.json. Ejecuta: npm run permissions:sync');
      process.exit(1);
    }
    console.log('RD-09: permisos sincronizados con docs/permisos.json');
  } else {
    writeFileSync(target, output);
    console.log(`Generado ${target}`);
  }
}
