// Checks the rules in web/ARCHITECTURE.md for the web app: which layer may
// import which, no cycles between contexts, no packages, imports that resolve,
// the same design tokens in every theme, and tidy whitespace.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, posix, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = join(root, 'src');

/** @param {string} dir */
const walk = (dir) =>
  readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile())
    .map((e) => relative(dir, join(e.parentPath, e.name)).replaceAll('\\', '/'));

const files = walk(src).filter((f) => f.endsWith('.js'));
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
  const entry = rest === 'index.js' ? 'index' : rest === 'routes.js' ? 'routes' : null;
  return { top, context, entry };
}

/** Comments are removed first, so examples in them are not taken for imports. */
const importsOf = (code) =>
  [
    ...code
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/^\s*\/\/.*$/gm, '')
      .matchAll(/(?:^\s*(?:import|export)\s+(?:[^'";]*?\sfrom\s+)?|\bimport\(\s*)['"]([^'"]+)['"]/gm),
  ].map((m) => m[1]);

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

function why(from, to, target) {
  if (from.top === 'shared')
    return to.top === 'shared' ? null : 'shared code imports only shared code';
  if (from.top === 'http')
    return ['shared', 'http'].includes(to.top) ? null : 'the HTTP client imports only shared code';
  if (from.top === 'app') {
    if (to.top === 'api') return 'the app reaches the API through use cases';
    if (to.context && !to.entry) return 'the app uses a context through its index.js or routes.js';
    return null;
  }
  const rule = rules[from.top];
  if (!rule) return `${from.top} is not a layer`;
  if (to.top === 'app') return 'layers do not import the app';
  if (to.top === 'shared') {
    if (from.top === 'domain' && !/^shared\/(domain|lib)\//.test(target))
      return 'domain code uses only shared/domain and shared/lib';
    return null;
  }
  if (to.top === 'http') return rule.http ? null : `${from.top} does not use the HTTP client`;
  if (!to.context) return `${to.top} is not a layer`;
  const same = to.context === from.context;
  if (!(same ? rule.own : rule.others).includes(to.top))
    return `${from.top} does not import ${same ? 'its' : "another context's"} ${to.top}`;
  if (!same && to.entry !== 'index')
    return "another context's layer is used only through its index.js";
  return null;
}

const dependencies = new Map();
for (const file of files) {
  const from = place(file);
  const test = file.endsWith('.test.js');
  for (const spec of importsOf(readFileSync(join(src, file), 'utf8'))) {
    let target;
    if (spec.startsWith('@/')) target = spec.slice(2);
    else if (spec.startsWith('.')) target = posix.join(posix.dirname(file), spec);
    else {
      if (!(test && spec.startsWith('node:')))
        problems.push(`${file} → ${spec}: the app uses no packages`);
      continue;
    }
    if (!/\.(js|css)$/.test(target))
      problems.push(`${file} → ${spec}: browsers need the file's extension`);
    else if (!existsSync(join(src, target)) || !statSync(join(src, target)).isFile())
      problems.push(`${file} → ${spec}: no such file`);
    if (target.endsWith('.css')) continue;
    const to = place(target);
    const reason = why(from, to, target);
    if (reason) problems.push(`${file} → ${spec}: ${reason}`);
    if (!test && from.context && to.context && from.context !== to.context) {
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
const tokens = existsSync(themes)
  ? readdirSync(themes).map((name) => ({
      name,
      set: new Set(
        [...readFileSync(join(themes, name), 'utf8').matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]),
      ),
    }))
  : [];
const all = new Set(tokens.flatMap((t) => [...t.set]));
for (const theme of tokens) {
  const missing = [...all].filter((t) => !theme.set.has(t));
  if (missing.length) problems.push(`theme ${theme.name} lacks ${missing.join(', ')}`);
}

// Formatting is left to editors (.editorconfig); this catches what slips through.
const text = walk(root).filter(
  (f) =>
    /\.(js|mjs|css|html|json|svg|md)$/.test(f) && !/^src\/shared\/ui\/(fonts|icons)\//.test(f),
);
for (const file of text) {
  const body = readFileSync(join(root, file), 'utf8');
  if (body.includes('\r')) problems.push(`${file}: use LF line endings`);
  if (body && !body.endsWith('\n')) problems.push(`${file}: end with a newline`);
  body.split('\n').forEach((line, i) => {
    if (line.includes('\t')) problems.push(`${file}:${i + 1}: indent with spaces`);
    if (/[ \t]$/.test(line) && !file.endsWith('.md'))
      problems.push(`${file}:${i + 1}: trailing whitespace`);
    // The page's CSP blocks inline styles; templates bind style=${…} instead.
    if (file.startsWith('src/') && file.endsWith('.js') && /<[a-z][^>]*\sstyle="/.test(line))
      problems.push(`${file}:${i + 1}: static style attribute (bind style=\${…})`);
  });
}

if (problems.length) {
  console.error(problems.join('\n'));
  process.exit(1);
}
console.log(
  `Architecture holds across ${files.length} modules and ${tokens.length} themes; ${text.length} files are tidy.`,
);
for (const [context, uses] of dependencies) console.log(`  ${context} → ${[...uses].join(', ')}`);
