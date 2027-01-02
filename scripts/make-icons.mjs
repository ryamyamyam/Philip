// D-067 (0.42.4): the app icons are now Philip's pixel art ("Flex"), not a render of favicon.svg. The pixel
// masters are docs/brand/philip-icon-master-128.png (icon-192, icon-512, apple-touch-icon, favicon) and
// docs/brand/philip-icon-maskable-master-160.png (icon-maskable-480, Android's round crop). Do not run this
// script: it would overwrite them with a smooth render of the SVG. Kept for reference until the owner says
// whether to delete it.
// Regenerates PNG icons from public/favicon.svg. Requires `sharp` (npx or global install).
// WARNING (D-048): sharp writes these uncompressed (about 25 KB vs 12.6 KB for all three). After running it,
// recompress losslessly (e.g. `oxipng -o 6 -Z --strip safe public/*.png`), check pixels are unchanged, and run
// `npm run size`. The same applies to new character art in src/assets/character/.
import sharp from 'sharp';
import { readFileSync } from 'node:fs';
const svg = readFileSync(new URL('../public/favicon.svg', import.meta.url));
// Full-bleed square for iOS (iOS applies its own corner mask) and maskable Android icons.
const square = Buffer.from(svg.toString().replace('rx="112"', 'rx="0"'));
for (const [name, size, src] of [['icon-192.png', 192, svg], ['icon-512.png', 512, square], ['apple-touch-icon.png', 180, square]]) {
  await sharp(src).resize(size, size).png().toFile(new URL(`../public/${name}`, import.meta.url).pathname);
  console.log('wrote', name);
}
