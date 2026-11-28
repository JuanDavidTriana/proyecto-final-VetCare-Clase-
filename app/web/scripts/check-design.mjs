#!/usr/bin/env node
/**
 * Puerta G4 · Revisa las plantillas y el código del frontend contra las reglas de diseño
 * de app/web/AGENTS.md (docs/10-plan-trabajo.md §3.2). Sale con código 1 si encuentra errores.
 *
 *   RD-01  Solo `emerald-*` para la marca: nada de `green-*` ni colores hex en plantillas.
 *   RD-02  Una sola acción primaria (`hlmBtn` sin variante o `variant="default"`) por plantilla del portal.
 *          La landing pública repite su CTA por sección y queda fuera de esta regla.
 *   RD-04  Botones de solo icono (`size="icon"`) con `aria-label`.
 *   RD-08  Traducciones del dominio solo en core/i18n/labels.ts.
 *   RD-09  permissions.generated.ts sincronizado con docs/permisos.json.
 *   RD-13  HTTP solo desde core/ (nunca `HttpClient` en componentes).
 *   RD-14  En el portal: sin `shadow-2xl`, blobs (`blur-3xl`) ni `-translate-y-1`.
 *
 * Para excepciones justificadas, agrega en la misma línea o en la anterior: `check-design-ignore RD-XX: motivo`.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const appDir = join(root, 'src/app');

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
}

const files = walk(appDir).filter((f) => /\.(ts|html)$/.test(f) && !f.endsWith('.spec.ts'));
const errors = [];
const rel = (f) => relative(root, f).replaceAll('\\', '/');

function report(rule, file, lineNo, message) {
  errors.push(`${rel(file)}:${lineNo}  ${rule}  ${message}`);
}

function ignored(lines, index, rule) {
  const marker = `check-design-ignore ${rule}`;
  return lines[index]?.includes(marker) || lines[index - 1]?.includes(marker);
}

/** Extrae el HTML de una plantilla: el .html completo o el `template:` en línea de un .ts. */
function templateOf(file, source) {
  if (file.endsWith('.html')) return { text: source, offset: 0 };
  const match = source.match(/template:\s*`([\s\S]*?)`\s*,?\s*\n\s*\}\)/);
  if (!match) return null;
  const offset = source.slice(0, match.index).split('\n').length - 1;
  return { text: match[1], offset };
}

/** Recorre las etiquetas de apertura de un HTML con su número de línea. */
function* tags(html) {
  const re = /<([a-zA-Z][\w-]*)((?:\s+[^>]*?)?)\s*\/?>/gs;
  let m;
  while ((m = re.exec(html))) {
    const line = html.slice(0, m.index).split('\n').length;
    yield { name: m[1], attrs: m[2] ?? '', line };
  }
}

const isPortal = (f) => !/features\/home\/|shared\/components\/(navbar|footer)\//.test(rel(f));
const isSvgIllustration = (f) => /features\/home\/illustrations\//.test(rel(f));

for (const file of files) {
  const source = readFileSync(file, 'utf8');
  const lines = source.split('\n');
  const r = rel(file);

  // RD-13: HTTP solo en core/ (la configuración de app.config.ts puede registrar provideHttpClient)
  if (file.endsWith('.ts') && !r.startsWith('src/app/core/') && /import\s*\{[^}]*\bHttpClient\b[^}]*\}\s*from '@angular\/common\/http'/.test(source)) {
    const i = lines.findIndex((l) => l.includes('@angular/common/http'));
    if (!ignored(lines, i, 'RD-13')) report('RD-13', file, i + 1, 'importa HttpClient fuera de core/: usa un servicio de core/api/');
  }

  // RD-08: mapas de traducción fuera de labels.ts
  if (file.endsWith('.ts') && !r.endsWith('core/i18n/labels.ts')) {
    lines.forEach((line, i) => {
      if (/\b(scheduled|done|cancelled|dog|cat|owner|vet|assistant|client)\s*:\s*['"](Programada|Atendida|Cancelada|Perro|Gato|Dueño|Veterinario|Auxiliar|Tutor)['"]/.test(line) && !ignored(lines, i, 'RD-08')) {
        report('RD-08', file, i + 1, 'mapa de traducción fuera de core/i18n/labels.ts');
      }
    });
  }

  const tpl = templateOf(file, source);
  if (!tpl) continue;
  const tplLines = tpl.text.split('\n');

  // RD-01: green-* y hex en plantillas (las ilustraciones SVG de la landing están permitidas)
  tplLines.forEach((line, i) => {
    const abs = tpl.offset + i;
    if (/\b(?:bg|text|border|ring|from|to|via|shadow|fill|stroke|decoration)-green-\d/.test(line) && !ignored(lines, abs, 'RD-01')) {
      report('RD-01', file, abs + 1, 'usa green-*: la marca es emerald-*');
    }
    if (!isSvgIllustration(file) && /class="[^"]*#[0-9a-fA-F]{3,8}\b/.test(line) && !ignored(lines, abs, 'RD-01')) {
      report('RD-01', file, abs + 1, 'color hex en una clase: usa clases de Tailwind');
    }
  });

  // RD-14: estilos de landing dentro del portal
  if (isPortal(file)) {
    tplLines.forEach((line, i) => {
      const abs = tpl.offset + i;
      const hit = line.match(/\b(shadow-2xl|blur-3xl|-translate-y-1)\b/);
      if (hit && !ignored(lines, abs, 'RD-14')) report('RD-14', file, abs + 1, `"${hit[1]}" no se usa en el portal`);
    });
  }

  // RD-02 (solo portal) y RD-04: botones
  const checkPrimaries = isPortal(file);
  let primaries = 0;
  let firstPrimaryLine = 0;
  for (const tag of tags(tpl.text)) {
    if (!/\bhlmBtn\b/.test(tag.attrs)) continue;
    const abs = tpl.offset + tag.line - 1;
    const variant = tag.attrs.match(/\bvariant="([^"]*)"/)?.[1];
    const boundVariant = /\[variant\]=/.test(tag.attrs);
    if (checkPrimaries && !boundVariant && (!variant || variant === 'default')) {
      primaries += 1;
      if (primaries === 1) firstPrimaryLine = abs + 1;
      if (primaries === 2 && !ignored(lines, abs, 'RD-02')) {
        report('RD-02', file, abs + 1, `segunda acción primaria en la misma plantilla (la primera está en la línea ${firstPrimaryLine}); usa outline o secondary`);
      }
    }
    if (/\bsize="icon"/.test(tag.attrs) && !/\baria-label=|\[attr\.aria-label\]=/.test(tag.attrs) && !ignored(lines, abs, 'RD-04')) {
      report('RD-04', file, abs + 1, 'botón de solo icono sin aria-label');
    }
  }
}

// RD-09: permisos sincronizados con docs/permisos.json
try {
  execFileSync(process.execPath, [join(here, 'sync-permissions.mjs'), '--check'], { stdio: 'pipe' });
} catch (error) {
  errors.push(`src/app/core/permissions/permissions.generated.ts  RD-09  ${String(error.stderr || error.message).trim()}`);
}

if (errors.length) {
  console.error(`check-design: ${errors.length} incumplimiento(s) de AGENTS.md\n`);
  for (const e of errors) console.error(`  ${e}`);
  process.exit(1);
}
console.log(`check-design: ${files.length} archivos revisados, sin incumplimientos (RD-01, 02, 04, 08, 09, 13, 14).`);
