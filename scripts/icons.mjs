// Draws the app icon in every size: the n of the wordmark with the o under its arch. Run: node scripts/icons.mjs
import { createRequire } from "node:module";
import { writeFileSync } from "node:fs";

// sharp comes with Next.
const sharp = createRequire(createRequire(import.meta.url).resolve("next/package.json"))("sharp");
const GROUND = "#121312", MARK = "#f1f0eb";

const draw = ({ ground = GROUND, mark = MARK, scale = 1 } = {}) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">${ground ? `<path fill="${ground}" d="M0 0h64v64H0z"/>` : ""}<g transform="translate(32 32) scale(${scale}) translate(-32 -31.5)"><path fill="none" stroke="${mark}" stroke-width="7" d="M15.5 12V51M15.5 31A16.5 16.5 0 0 1 48.5 31V51"/><circle cx="32" cy="36" r="7" fill="${mark}"/></g></svg>\n`;
const png = (svg, size, file) => sharp(Buffer.from(svg), { density: 72 * size / 64 }).resize(size, size).png().toFile(file);

writeFileSync("src/app/icon.svg", draw());
await Promise.all([
  png(draw({ scale: .92 }), 180, "src/app/apple-icon.png"),
  png(draw(), 192, "public/icon-192.png"),
  png(draw(), 512, "public/icon-512.png"),
  // Android crops this one to any shape, so the mark stays inside the middle circle.
  png(draw({ scale: .8 }), 512, "public/icon-maskable.png"),
  // Only the shape counts here: the phone fills it with its own colour.
  png(draw({ ground: null, mark: "#fff", scale: .8 }), 512, "public/icon-mono.png"),
]);
