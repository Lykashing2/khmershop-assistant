/**
 * Generates PWA icons (192x192 and 512x512 PNG) using pure Node.js — no extra deps.
 * Run: node scripts/generateIcons.js
 */
const zlib = require('zlib');
const fs = require('fs');
const path = require('path');

// CRC-32 for PNG chunks
function crc32(buf) {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let j = 0; j < 8; j++) c = (c & 1) ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[i] = c;
  }
  let c = 0xffffffff;
  for (const byte of buf) c = table[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function createPNG(size) {
  // Draw a rounded-ish icon: blue bg + white cart silhouette
  const BG_R = 0x00, BG_G = 0x3f, BG_B = 0x87;  // #003f87 (Khmer blue)
  const FG_R = 0xff, FG_G = 0xff, FG_B = 0xff;   // white

  const pixels = Buffer.alloc(size * size * 3);

  // Helper: fill background
  for (let i = 0; i < size * size; i++) {
    pixels[i * 3]     = BG_R;
    pixels[i * 3 + 1] = BG_G;
    pixels[i * 3 + 2] = BG_B;
  }

  // Draw a simple "K" letter (white) centered — using a pixel-art approach
  const s = size;
  const unit = Math.floor(s / 8);  // scale unit

  function setPixel(x, y) {
    if (x < 0 || y < 0 || x >= s || y >= s) return;
    pixels[(y * s + x) * 3]     = FG_R;
    pixels[(y * s + x) * 3 + 1] = FG_G;
    pixels[(y * s + x) * 3 + 2] = FG_B;
  }

  function fillRect(x, y, w, h) {
    for (let dy = 0; dy < h; dy++)
      for (let dx = 0; dx < w; dx++)
        setPixel(x + dx, y + dy);
  }

  const cx = Math.floor(s / 2);
  const cy = Math.floor(s / 2);
  const u = unit;

  // Letter "K" centered
  // Vertical stroke
  fillRect(cx - 2 * u, cy - 3 * u, u, 6 * u);
  // Upper diagonal
  fillRect(cx - u,     cy - 3 * u, u, u);
  fillRect(cx,         cy - 2 * u, u, u);
  fillRect(cx + u,     cy - 3 * u, u, u);
  // Middle join
  fillRect(cx - u,     cy - u,     u, u);
  fillRect(cx,         cy,         u, u);
  // Lower diagonal
  fillRect(cx - u,     cy + u,     u, u);
  fillRect(cx,         cy + u,     u, u);
  fillRect(cx + u,     cy + 2 * u, u, u);

  // Build PNG raw data (filter byte 0 per row)
  const rowSize = 1 + size * 3;
  const raw = Buffer.alloc(rowSize * size);
  for (let y = 0; y < size; y++) {
    raw[y * rowSize] = 0; // filter: None
    pixels.copy(raw, y * rowSize + 1, y * size * 3, (y + 1) * size * 3);
  }

  const idat = zlib.deflateSync(raw, { level: 9 });

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // color type: truecolor RGB
  // bytes 10-12 = 0 (compression, filter, interlace)

  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([
    sig,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', idat),
    makeChunk('IEND', Buffer.alloc(0))
  ]);
}

const outDir = path.join(__dirname, '../dashboard/public/icons');
fs.mkdirSync(outDir, { recursive: true });

for (const size of [192, 512]) {
  const outPath = path.join(outDir, `icon-${size}.png`);
  fs.writeFileSync(outPath, createPNG(size));
  console.log(`Created ${outPath} (${size}x${size})`);
}
console.log('Icons generated.');
