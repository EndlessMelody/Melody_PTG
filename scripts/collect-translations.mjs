import { parse } from 'parse5';
import { mkdir, writeFile } from 'node:fs/promises';
const texts = new Set();
for (const path of ['/', '/sample/', '/about/', '/guide/', '/demo/']) {
  const response = await fetch(
    `${process.env.MELODY_VERIFY_URL || 'http://127.0.0.1:4321'}${path}`,
  );
  if (!response.ok) throw new Error(`${path}: ${response.status}`);
  const doc = parse(await response.text());
  function visit(node, skip = false) {
    skip ||= ['script', 'style', 'code', 'pre'].includes(node.tagName);
    if (!skip) {
      if (node.nodeName === '#text') add(node.value);
      for (const attr of node.attrs || [])
        if (['alt', 'aria-label', 'placeholder', 'title', 'data-section-label'].includes(attr.name))
          add(attr.value);
      node.childNodes?.forEach((child) => visit(child, skip));
    }
  }
  visit(doc);
}
function add(text) {
  text = text.replace(/\s+/g, ' ').trim();
  if (/[À-ỹđĐ]/.test(text)) texts.add(text);
}
await mkdir('artifacts/i18n', { recursive: true });
await writeFile('artifacts/i18n/source.json', JSON.stringify([...texts], null, 2));
console.log(`${texts.size} public Vietnamese strings → artifacts/i18n/source.json`);
