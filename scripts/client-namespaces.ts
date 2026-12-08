// Which next-intl message namespaces does each page send to the browser?
//
// Every page passes its client components only the namespaces they use (components/ClientMessages.tsx): the whole
// message file in every prerendered page made each deployment hundreds of MB. This walks the import graph from an entry
// file, finds every module on the client side of a "use client" boundary and collects the top-level namespaces they ask
// for with useTranslations("Namespace") / useTranslations("Namespace.sub").
// tests/clientNamespaces.test.ts checks each page's list against it.
//
// Usage: npx tsx scripts/client-namespaces.ts   (prints what every page needs)
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";

const ROOT = path.resolve(__dirname, "..");
const EXTENSIONS = [".tsx", ".ts", "/index.tsx", "/index.ts"];

function resolveImport(from: string, spec: string): string | null {
  let base: string;
  if (spec.startsWith("@/")) base = path.join(ROOT, spec.slice(2));
  else if (spec.startsWith(".")) base = path.resolve(path.dirname(from), spec);
  else return null; // a package: none of them read the app's messages
  if (existsSync(base) && statSync(base).isFile()) return base;
  for (const ext of EXTENSIONS) if (existsSync(base + ext)) return base + ext;
  return null; // JSON and other assets
}

type Module = { client: boolean; namespaces: string[]; imports: string[] };
const cache = new Map<string, Module>();

function readModule(file: string): Module {
  const hit = cache.get(file);
  if (hit) return hit;
  const src = readFileSync(file, "utf8");
  const client = /^\s*(?:\/\/[^\n]*\n\s*|\/\*[\s\S]*?\*\/\s*)*["']use client["']/.test(src);
  const namespaces = [...src.matchAll(/useTranslations\(\s*["']([^"'.]+)/g)].map((m) => m[1]);
  if (/useTranslations\(\s*(?:\)|[^"'\s])/.test(src)) {
    throw new Error(`${path.relative(ROOT, file)}: useTranslations() needs a literal namespace for scripts/client-namespaces.ts`);
  }
  const imports: string[] = [];
  // Static imports and re-exports (not `import type`), and dynamic import().
  for (const m of src.matchAll(/^\s*(?:import|export)\s+(?!type\s)(?:[^"';]*?\sfrom\s+)?["']([^"']+)["']/gm)) imports.push(m[1]);
  for (const m of src.matchAll(/import\(\s*["']([^"']+)["']\s*\)/g)) imports.push(m[1]);
  const mod = {
    client,
    namespaces,
    imports: imports.map((s) => resolveImport(file, s)).filter((f): f is string => f !== null),
  };
  cache.set(file, mod);
  return mod;
}

/** Top-level namespaces used by client modules reachable from `entry` (a path relative to the project root). */
export function clientNamespaces(entry: string): string[] {
  const found = new Set<string>();
  const seen = new Set<string>();
  const visit = (file: string, inClient: boolean) => {
    const key = `${inClient}:${file}`;
    if (seen.has(key)) return;
    seen.add(key);
    const mod = readModule(file);
    const client = inClient || mod.client;
    if (client) mod.namespaces.forEach((n) => found.add(n));
    mod.imports.forEach((f) => visit(f, client));
  };
  visit(path.join(ROOT, entry), false);
  return [...found].sort();
}

/** Every page under app/[locale], relative to the project root, with forward slashes. */
export function pageFiles(dir = "app/[locale]"): string[] {
  return readdirSync(path.join(ROOT, dir)).flatMap((name) => {
    const rel = `${dir}/${name}`;
    if (statSync(path.join(ROOT, rel)).isDirectory()) return pageFiles(rel);
    return name === "page.tsx" ? [rel] : [];
  });
}

/** Namespaces a page declares: the array literal passed to <ClientMessages namespaces={[...]}>. */
export function declaredNamespaces(page: string): string[] | null {
  const src = readFileSync(path.join(ROOT, page), "utf8");
  const m = src.match(/<ClientMessages\s+namespaces=\{\[([^\]]*)\]\}/);
  if (!m) return null;
  return [...m[1].matchAll(/["']([^"']+)["']/g)].map((x) => x[1]).sort();
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename)) {
  console.log("layout:", clientNamespaces("app/[locale]/layout.tsx").join(", "));
  for (const page of pageFiles()) console.log(`${page}: ${clientNamespaces(page).join(", ")}`);
}
