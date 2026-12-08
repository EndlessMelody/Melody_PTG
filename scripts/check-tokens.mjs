// Keeps the design-token migration moving in one direction.
// Raw hex colours belong in src/styles/system/tokens.css; everywhere else should use
// var(--color-*) / var(--mel-*) or color-mix() over them. The budget may only go down:
// after removing literals, lower BUDGET to the new count.
import { readdir, readFile } from 'node:fs/promises';

const BUDGET = 634;
const dir = new URL('../src/styles/', import.meta.url);
const hex = /:[^;{}]*?#[0-9a-fA-F]{3,8}\b/g;
const counts = {};
let total = 0;
// Top-level stylesheets plus the section files of site.css (system/ holds the tokens themselves).
const names = [
  ...(await readdir(dir)).filter((f) => f.endsWith('.css')),
  ...(await readdir(new URL('site/', dir)))
    .filter((f) => f.endsWith('.css'))
    .map((f) => 'site/' + f),
].sort();
for (const name of names) {
  const css = (await readFile(new URL(name, dir), 'utf8')).replace(/\/\*[\s\S]*?\*\//g, '');
  const n = [...css.matchAll(hex)].reduce(
    (sum, m) => sum + (m[0].match(/#[0-9a-fA-F]{3,8}\b/g)?.length ?? 0),
    0,
  );
  if (n) counts[name] = n;
  total += n;
}
if (total > BUDGET) {
  console.error(`Raw colour literals: ${total} (budget ${BUDGET}).`);
  console.error('Use a token from src/styles/system/tokens.css instead of a new hex value.');
  console.table(counts);
  process.exit(1);
}
console.log(
  `Raw colour literals: ${total}/${BUDGET}.` +
    (total < BUDGET ? ` Lower BUDGET in scripts/check-tokens.mjs to ${total}.` : ''),
);
