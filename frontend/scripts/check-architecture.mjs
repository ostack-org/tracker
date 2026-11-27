// Checks the rules in ARCHITECTURE.md: which layer may import which, no cycles
// between contexts, and the same design tokens in every theme.
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, posix, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const src = join(dirname(fileURLToPath(import.meta.url)), '..', 'src');
const files = readdirSync(src, { recursive: true, withFileTypes: true })
  .filter((e) => e.isFile() && /\.(ts|vue)$/.test(e.name))
  .map((e) => relative(src, join(e.parentPath, e.name)).replaceAll('\\', '/'));

const problems = [];

/** Layers that hold one folder per context. */
const layered = /^(domain|application|presentation|infrastructure\/api)\/([^/]+)(?:\/(.*))?$/;

/** Where a file or an import target sits. */
function place(path) {
  const match = path.match(layered);
  if (!match) {
    const [top, second] = path.split('/');
    return { top: top === 'infrastructure' && second === 'http' ? 'http' : top };
  }
  const [, folder, context, rest = ''] = match;
  const top = folder === 'infrastructure/api' ? 'api' : folder;
  // A bare '@/domain/x' names that context's index.
  const entry = ['', 'index', 'index.ts'].includes(rest)
    ? 'index'
    : rest === 'routes' || rest === 'routes.ts'
      ? 'routes'
      : null;
  return { top, context, entry };
}

const importsOf = (code) =>
  [
    ...code.matchAll(
      /(?:^\s*(?:import|export)\s+(type\s+)?(?:[^'";]*?\sfrom\s+)?|\bimport\(\s*)['"]([^'"]+)['"]/gm,
    ),
  ].map((m) => ({ typeOnly: !!m[1], spec: m[2] }));

/** What each layer may use: its own context's files, and other contexts' entries. */
const rules = {
  domain: { own: ['domain'], others: ['domain'] },
  api: { own: ['api', 'domain'], others: ['domain'], http: true },
  application: {
    own: ['application', 'api', 'domain'],
    others: ['application', 'domain'],
    http: true,
  },
  presentation: {
    own: ['presentation', 'application', 'domain'],
    others: ['presentation', 'application', 'domain'],
  },
};

function why(from, to, spec) {
  if (from.top === 'shared')
    return to.top === 'shared' ? null : 'shared code imports only shared code';
  if (from.top === 'http')
    return ['shared', 'http'].includes(to.top) ? null : 'the HTTP client imports only shared code';
  if (from.top === 'app') {
    if (to.top === 'api') return 'the app reaches the API through use cases';
    if (to.context && !to.entry) return 'the app uses a context through its index.ts or routes.ts';
    return null;
  }
  const rule = rules[from.top];
  if (!rule) return `${from.top} is not a layer`;
  if (to.top === 'app') return 'layers do not import the app';
  if (to.top === 'shared') {
    if (from.top === 'domain' && !/^@\/shared\/(domain|lib)\//.test(spec))
      return 'domain code uses only shared/domain and shared/lib';
    return null;
  }
  if (to.top === 'http') return rule.http ? null : `${from.top} does not use the HTTP client`;
  if (!to.context) return `${to.top} is not a layer`;
  const same = to.context === from.context;
  if (!(same ? rule.own : rule.others).includes(to.top))
    return `${from.top} does not import ${same ? 'its' : "another context's"} ${to.top}`;
  if (!same && to.entry !== 'index')
    return "another context's layer is used only through its index.ts";
  return null;
}

const dependencies = new Map();
for (const file of files) {
  const from = place(file);
  for (const { spec, typeOnly } of importsOf(readFileSync(join(src, file), 'utf8'))) {
    let target;
    if (spec.startsWith('@/')) target = spec.slice(2);
    else if (spec.startsWith('.')) target = posix.join(posix.dirname(file), spec);
    else {
      if (from.top === 'domain' && !typeOnly)
        problems.push(`${file}: domain code does not depend on packages (${spec})`);
      continue;
    }
    if (target.endsWith('.css')) continue;
    const to = place(target);
    const reason = why(from, to, spec);
    if (reason) problems.push(`${file} → ${spec}: ${reason}`);
    if (from.context && to.context && from.context !== to.context) {
      if (!dependencies.has(from.context)) dependencies.set(from.context, new Set());
      dependencies.get(from.context).add(to.context);
    }
  }
}

const seen = new Set();
function visit(context, path) {
  if (path.includes(context)) {
    problems.push(
      `contexts depend on each other: ${[...path.slice(path.indexOf(context)), context].join(' → ')}`,
    );
    return;
  }
  if (seen.has(context)) return;
  for (const next of dependencies.get(context) ?? []) visit(next, [...path, context]);
  seen.add(context);
}
for (const context of dependencies.keys()) visit(context, []);

const themes = join(src, 'shared/ui/theme/themes');
const tokens = readdirSync(themes).map((name) => ({
  name,
  set: new Set(
    [...readFileSync(join(themes, name), 'utf8').matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]),
  ),
}));
const all = new Set(tokens.flatMap((t) => [...t.set]));
for (const theme of tokens) {
  const missing = [...all].filter((t) => !theme.set.has(t));
  if (missing.length) problems.push(`theme ${theme.name} lacks ${missing.join(', ')}`);
}

if (problems.length) {
  console.error(problems.join('\n'));
  process.exit(1);
}
console.log(`Architecture holds across ${files.length} files and ${tokens.length} themes.`);
for (const [context, uses] of dependencies) console.log(`  ${context} → ${[...uses].join(', ')}`);
