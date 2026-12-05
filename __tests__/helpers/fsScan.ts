import * as fs from 'fs';
import * as path from 'path';

export const ROOT = path.resolve(__dirname, '..', '..');

export interface ScanFile {
  /** Proje köküne göre, "/" ayraçlı yol. */
  rel: string;
  text: string;
}

export interface Violation {
  where: string;
  match: string;
}

function walk(dir: string, exts: readonly string[], out: string[]): void {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, exts, out);
    else if (exts.some((e) => entry.name.endsWith(e))) out.push(full);
  }
}

/** Verilen kök dizinler altındaki dosyaları (node_modules hariç) okur. */
export function collect(dirs: readonly string[], exts: readonly string[]): ScanFile[] {
  const paths: string[] = [];
  for (const d of dirs) walk(path.join(ROOT, d), exts, paths);
  return paths
    .sort()
    .map((p) => ({ rel: path.relative(ROOT, p).split(path.sep).join('/'), text: fs.readFileSync(p, 'utf8') }));
}

export function readRel(rel: string): string {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

/** Satır bazlı alt dize taraması (Türkçe büyük/küçük harf duyarsız). */
export function findPhrases(files: readonly ScanFile[], phrases: readonly string[]): Violation[] {
  const out: Violation[] = [];
  const needles = phrases.map((p) => ({ p, n: p.toLocaleLowerCase('tr-TR') }));
  for (const f of files) {
    f.text.split('\n').forEach((line, i) => {
      const norm = line.toLocaleLowerCase('tr-TR');
      for (const { p, n } of needles) {
        if (norm.includes(n)) out.push({ where: `${f.rel}:${i + 1}`, match: `"${p}" -> ${line.trim()}` });
      }
    });
  }
  return out;
}

/** Satır bazlı regex taraması. */
export function findRegex(files: readonly ScanFile[], patterns: readonly RegExp[]): Violation[] {
  const out: Violation[] = [];
  for (const f of files) {
    f.text.split('\n').forEach((line, i) => {
      for (const re of patterns) {
        const m = new RegExp(re.source, re.flags.replace('g', '')).exec(line);
        if (m) out.push({ where: `${f.rel}:${i + 1}`, match: `${re} -> "${m[0]}" | ${line.trim()}` });
      }
    });
  }
  return out;
}

export function fmt(v: readonly Violation[]): string[] {
  return v.map((x) => `${x.where}  ${x.match}`);
}
