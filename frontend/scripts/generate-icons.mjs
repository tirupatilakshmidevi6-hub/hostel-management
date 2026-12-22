// Makes the app icons (PNG) from the SVG sources in frontend/assets.
// Run from the frontend folder:  npm run icons
//
//   assets/icon.svg          -> public/icons/icon-192.png, icon-512.png, apple-touch-icon.png (180),
//                               public/favicon-32.png, public/favicon.svg
//   assets/icon-maskable.svg -> public/icons/icon-maskable-512.png
import { copyFile, mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const assets = path.join(root, 'assets');
const publicDir = path.join(root, 'public');
const iconsDir = path.join(publicDir, 'icons');

// Apple adds its own rounded corners and shows transparency as black: use a full square
// with the same light blue background for the apple-touch-icon.
const OUTPUTS = [
  { source: 'icon.svg', file: 'icons/icon-192.png', size: 192 },
  { source: 'icon.svg', file: 'icons/icon-512.png', size: 512 },
  { source: 'icon-maskable.svg', file: 'icons/icon-maskable-512.png', size: 512 },
  { source: 'icon-maskable.svg', file: 'icons/apple-touch-icon.png', size: 180 },
  { source: 'icon.svg', file: 'favicon-32.png', size: 32 },
];

await mkdir(iconsDir, { recursive: true });

for (const { source, file, size } of OUTPUTS) {
  const svg = await readFile(path.join(assets, source));
  await sharp(svg, { density: Math.max(72, Math.ceil((72 * size) / 512) * 2) })
    .resize(size, size)
    .png()
    .toFile(path.join(publicDir, file));
  console.log(`made public/${file} (${size}x${size})`);
}

await copyFile(path.join(assets, 'icon.svg'), path.join(publicDir, 'favicon.svg'));
console.log('copied public/favicon.svg');
