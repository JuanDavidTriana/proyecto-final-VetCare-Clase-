#!/usr/bin/env node
/**
 * T-05 · Carga el backlog de docs/backlog.json en GitHub:
 *   1. Un milestone por sprint (Sprint 0 a Sprint 4).
 *   2. Un issue por historia o tarea, con criterios de aceptación y milestone.
 *   3. Un proyecto de GitHub Projects con columnas Backlog, Ready, In progress, Review y Done.
 *   4. Campos Épica (texto), Sprint (texto) y Story points (número) en cada ítem.
 *
 * Requisitos: gh CLI autenticado con permisos de repo y de proyectos
 *   gh auth refresh -s project
 *
 * Uso (desde la raíz del repo):
 *   node scripts/crear-backlog.mjs --dry-run      # muestra qué haría, sin tocar GitHub
 *   node scripts/crear-backlog.mjs                 # ejecuta
 *
 * Es idempotente en issues y milestones: si ya existe un issue con el mismo título, no lo duplica.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const OWNER = 'JuanDavidTriana';
const REPO = 'proyecto-final-VetCare-Clase-';
const PROJECT_TITLE = 'VetCare · Backlog';
const COLUMNS = ['Backlog', 'Ready', 'In progress', 'Review', 'Done'];

// Estado inicial provisional. Lo confirma el Scrum Master (tarea 2.3, revisión):
// "Done" exige PR aprobado y aceptación del PO (DoD), y eso no se puede comprobar desde los archivos.
const INITIAL_STATUS = { 'T-04': 'In progress', 'T-05': 'In progress' };

const dryRun = process.argv.includes('--dry-run');
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const backlog = JSON.parse(readFileSync(join(root, 'docs', 'backlog.json'), 'utf8'));

function gh(args, { input } = {}) {
  return execFileSync('gh', args, { encoding: 'utf8', input, stdio: ['pipe', 'pipe', 'pipe'] }).trim();
}

function ghJson(args) {
  return JSON.parse(gh(args));
}

function log(msg) {
  console.log(dryRun ? `[simulación] ${msg}` : msg);
}

const sprintTitle = (n) => {
  const s = backlog.sprints.find((x) => x.id === n) ?? backlog.sprints[n];
  return s?.title ?? s?.name ?? `Sprint ${n}`;
};

// El estado registrado en backlog.json manda sobre el provisional ("review" → Review, "done" → Done).
const STATUS_COLUMN = { review: 'Review', done: 'Done', 'in-progress': 'In progress', ready: 'Ready' };

const stories = backlog.stories.map((s) => ({
  ...s,
  milestone: sprintTitle(s.sprint),
  status: STATUS_COLUMN[s.status] ?? INITIAL_STATUS[s.id] ?? 'Backlog',
}));

// --- 1. Vista previa -------------------------------------------------------
console.log(`Backlog: ${stories.length} ítems, ${stories.reduce((a, s) => a + s.sp, 0)} SP`);
for (const s of stories) {
  console.log(`  ${s.id.padEnd(6)} S${s.sprint} ${String(s.sp).padStart(2)} SP  ${s.status.padEnd(12)} ${s.title}`);
}
if (dryRun) {
  const milestones = [...new Set(stories.map((s) => s.milestone))];
  log(`milestones: ${milestones.join(' | ')}`);
  log(`proyecto "${PROJECT_TITLE}" con columnas: ${COLUMNS.join(', ')}`);
  log(`campos: Épica (texto), Sprint (texto), Story points (número)`);
  log('no se modificó nada en GitHub');
  process.exit(0);
}

// --- 2. Milestones ---------------------------------------------------------
const existingMilestones = ghJson(['api', `repos/${OWNER}/${REPO}/milestones?state=all&per_page=100`]);
const milestoneNames = new Set(existingMilestones.map((m) => m.title));
for (const title of [...new Set(stories.map((s) => s.milestone))]) {
  if (milestoneNames.has(title)) {
    log(`milestone existente: ${title}`);
    continue;
  }
  gh(['api', '-X', 'POST', `repos/${OWNER}/${REPO}/milestones`, '-f', `title=${title}`]);
  log(`milestone creado: ${title}`);
}

// --- 3. Proyecto y campos --------------------------------------------------
const projects = ghJson(['project', 'list', '--owner', OWNER, '--format', 'json', '--limit', '100']).projects;
let project = projects.find((p) => p.title === PROJECT_TITLE);
if (!project) {
  project = ghJson(['project', 'create', '--owner', OWNER, '--title', PROJECT_TITLE, '--format', 'json']);
  log(`proyecto creado: #${project.number}`);
} else {
  log(`proyecto existente: #${project.number}`);
}

const fieldList = ghJson(['project', 'field-list', String(project.number), '--owner', OWNER, '--format', 'json']).fields;
const ensureField = (name, type) => {
  const found = fieldList.find((f) => f.name === name);
  if (found) return found;
  const created = ghJson([
    'project', 'field-create', String(project.number), '--owner', OWNER,
    '--name', name, '--data-type', type, '--format', 'json',
  ]);
  return created;
};
const epicField = ensureField('Épica', 'TEXT');
const sprintField = ensureField('Sprint', 'TEXT');
const spField = ensureField('Story points', 'NUMBER');

// Columnas del tablero: el campo Status por defecto se reemplaza por las opciones del plan.
const statusField = fieldList.find((f) => f.name === 'Status');
const colors = ['GRAY', 'BLUE', 'YELLOW', 'PURPLE', 'GREEN'];
// Las opciones van dentro de la consulta: `gh api -f` enviaría la lista como texto y GraphQL la rechazaría.
const optionsLiteral = COLUMNS.map((name, i) => `{name: ${JSON.stringify(name)}, color: ${colors[i]}, description: ""}`).join(', ');
const optionsQuery = `
mutation($field: ID!) {
  updateProjectV2Field(input: {fieldId: $field, singleSelectOptions: [${optionsLiteral}]}) {
    projectV2Field { ... on ProjectV2SingleSelectField { id options { id name } } }
  }
}`;
const updated = ghJson(['api', 'graphql', '-f', `query=${optionsQuery}`, '-F', `field=${statusField.id}`]);
const statusOptions = updated.data.updateProjectV2Field.projectV2Field.options;
const optionId = (name) => statusOptions.find((o) => o.name === name)?.id;

// --- 4. Issues, milestones y elementos del proyecto ------------------------
const existingIssues = ghJson(['issue', 'list', '--repo', `${OWNER}/${REPO}`, '--state', 'all', '--limit', '500', '--json', 'title,url']);
const issueByTitle = new Map(existingIssues.map((i) => [i.title, i.url]));

for (const s of stories) {
  const title = `[${s.id}] ${s.title}`;
  let url = issueByTitle.get(title);
  if (!url) {
    const body = [
      `> ${s.story}`,
      '',
      '**Criterios de aceptación**',
      ...s.criteria.map((c) => `- [ ] ${c}`),
      '',
      `Épica: ${s.epic} · Sprint: ${s.sprint} · ${s.sp} SP`,
    ].join('\n');
    url = gh(['issue', 'create', '--repo', `${OWNER}/${REPO}`, '--title', title, '--body', body, '--milestone', s.milestone]);
    log(`issue creado: ${title}`);
  } else {
    log(`issue existente: ${title}`);
  }

  const item = ghJson([
    'project', 'item-add', String(project.number), '--owner', OWNER, '--url', url, '--format', 'json',
  ]);
  const itemId = item.id;
  const projectId = project.id;

  gh(['project', 'item-edit', '--id', itemId, '--project-id', projectId, '--field-id', epicField.id, '--text', s.epic]);
  gh(['project', 'item-edit', '--id', itemId, '--project-id', projectId, '--field-id', sprintField.id, '--text', s.milestone]);
  gh(['project', 'item-edit', '--id', itemId, '--project-id', projectId, '--field-id', spField.id, '--number', String(s.sp)]);
  gh(['project', 'item-edit', '--id', itemId, '--project-id', projectId, '--field-id', statusField.id, '--single-select-option-id', optionId(s.status)]);
}

console.log(`\nListo: ${stories.length} ítems cargados en el proyecto "${PROJECT_TITLE}".`);
console.log('Siguiente paso: el Scrum Master revisa las columnas y mueve a Done solo lo que tenga PR aprobado y aceptación del PO.');
