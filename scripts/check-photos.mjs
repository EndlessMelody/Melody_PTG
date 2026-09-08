import { readdir, stat } from 'node:fs/promises';
import { extname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const photoRoot = fileURLToPath(new URL('../src/assets/photos/', import.meta.url));
const supported = new Set(['.jpg', '.jpeg', '.png', '.webp', '.avif']);
const maxBytes = 18 * 1024 * 1024;
const minLongEdge = 1600;

async function findPhotos(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const nested = await Promise.all(
    entries.map((entry) => {
      const path = join(directory, entry.name);
      return entry.isDirectory() ? findPhotos(path) : [path];
    }),
  );
  return nested.flat().filter((path) => supported.has(extname(path).toLowerCase()));
}

const files = await findPhotos(photoRoot);
const warnings = [];

for (const file of files) {
  const [fileStat, metadata] = await Promise.all([stat(file), sharp(file).metadata()]);
  const label = relative(photoRoot, file);
  const longEdge = Math.max(metadata.width ?? 0, metadata.height ?? 0);

  if (fileStat.size > maxBytes) warnings.push(`${label}: lớn hơn 18 MB`);
  if (longEdge < minLongEdge) warnings.push(`${label}: cạnh dài nhỏ hơn ${minLongEdge}px`);
  if (metadata.space && metadata.space !== 'srgb') {
    warnings.push(`${label}: color space là ${metadata.space}, nên export sRGB`);
  }
}

if (warnings.length > 0) {
  console.warn(`Photo check: ${warnings.length} cảnh báo`);
  warnings.forEach((warning) => console.warn(`- ${warning}`));
} else {
  console.log(`Photo check: OK (${files.length} ảnh)`);
}
