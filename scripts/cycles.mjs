// Reports import cycles among the JS modules in a folder: node scripts/cycles.mjs src
// Also reports layer breaks: anything under sim/ importing from render/.
// Exits 1 if either count is above 0.

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';

const root = resolve(process.argv[2] ?? 'src');
const EXTS = ['.js', '.mjs'];

function listFiles(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) out.push(...listFiles(full));
    else if (EXTS.some((e) => name.endsWith(e))) out.push(full);
  }
  return out;
}

const IMPORT_RE = /(?:import|export)\s[^'"`;]*?from\s*['"]([^'"]+)['"]|import\s*['"]([^'"]+)['"]|import\s*\(\s*['"]([^'"]+)['"]\s*\)/g;

function stripComments(src) {
  return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"])\/\/.*$/gm, '$1');
}

function specifiers(file) {
  const src = stripComments(readFileSync(file, 'utf8'));
  const specs = [];
  for (const m of src.matchAll(IMPORT_RE)) specs.push(m[1] ?? m[2] ?? m[3]);
  return specs;
}

function resolveSpec(from, spec, known) {
  if (!spec.startsWith('.')) return null;
  const base = resolve(dirname(from), spec);
  for (const cand of [base, ...EXTS.map((e) => base + e), ...EXTS.map((e) => join(base, 'index' + e))]) {
    if (known.has(cand)) return cand;
  }
  return null;
}

const files = listFiles(root);
const known = new Set(files);
const graph = new Map();
for (const f of files) {
  graph.set(f, specifiers(f).map((s) => resolveSpec(f, s, known)).filter(Boolean));
}

// Tarjan's strongly connected components: each component with more than one module, or a module importing itself, is a cycle.
let index = 0;
const idx = new Map();
const low = new Map();
const onStack = new Set();
const stack = [];
const cycles = [];

function strongConnect(v) {
  idx.set(v, index);
  low.set(v, index);
  index++;
  stack.push(v);
  onStack.add(v);
  for (const w of graph.get(v)) {
    if (!idx.has(w)) {
      strongConnect(w);
      low.set(v, Math.min(low.get(v), low.get(w)));
    } else if (onStack.has(w)) {
      low.set(v, Math.min(low.get(v), idx.get(w)));
    }
  }
  if (low.get(v) === idx.get(v)) {
    const comp = [];
    let w;
    do {
      w = stack.pop();
      onStack.delete(w);
      comp.push(w);
    } while (w !== v);
    if (comp.length > 1 || graph.get(v).includes(v)) cycles.push(comp);
  }
}
for (const f of files) if (!idx.has(f)) strongConnect(f);

const rel = (f) => relative(process.cwd(), f);
const inDir = (f, d) => f.startsWith(join(root, d) + sep);
const layerBreaks = [];
for (const [f, deps] of graph) {
  if (!inDir(f, 'sim')) continue;
  for (const d of deps) if (inDir(d, 'render')) layerBreaks.push([f, d]);
}

for (const c of cycles) console.log('cycle: ' + c.map(rel).join(' <-> '));
for (const [f, d] of layerBreaks) console.log(`layer break: ${rel(f)} imports ${rel(d)}`);
console.log(`${files.length} modules, ${cycles.length} cycles, ${layerBreaks.length} layer breaks`);
process.exit(cycles.length || layerBreaks.length ? 1 : 0);
