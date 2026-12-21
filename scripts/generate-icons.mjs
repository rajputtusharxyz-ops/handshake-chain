import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { deflateSync } from "node:zlib";

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, "ascii");
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function drawIcon(size) {
  const raw = Buffer.alloc(size * (1 + size * 4));
  const bg = [23, 20, 18]; // #171412
  const gold = [224, 165, 72]; // #E0A548
  const cream = [247, 243, 234]; // #F7F3EA
  const rope = [156, 114, 59]; // #9C723B

  const c1x = size * 0.31;
  const c2x = size * 0.69;
  const cy = size * 0.5;
  const rOuter = size * 0.145;
  const rInner = size * 0.115;

  for (let y = 0; y < size; y++) {
    const rowStart = y * (1 + size * 4);
    raw[rowStart] = 0; // filter type 0
    for (let x = 0; x < size; x++) {
      const idx = rowStart + 1 + x * 4;
      let [r, g, b, a] = [...bg, 255];

      // Rounded border frame
      const margin = size * 0.08;
      const inBox =
        x >= margin && x <= size - margin && y >= margin && y <= size - margin;
      const onBorder =
        inBox &&
        (x < margin + 3 ||
          x > size - margin - 3 ||
          y < margin + 3 ||
          y > size - margin - 3);
      if (onBorder) {
        [r, g, b] = rope;
      }

      // Rope wave connecting c1x..c2x
      if (x >= c1x && x <= c2x) {
        const t = (x - c1x) / (c2x - c1x);
        const yWave = cy + Math.sin(t * Math.PI * 2) * (size * 0.045);
        if (Math.abs(y - yWave) <= size * 0.025) {
          [r, g, b] = gold;
        }
      }

      // Two portrait medallions
      const d1 = Math.hypot(x - c1x, y - cy);
      const d2 = Math.hypot(x - c2x, y - cy);
      if (d1 <= rOuter || d2 <= rOuter) {
        if (d1 <= rInner || d2 <= rInner) {
          [r, g, b] = cream;
        } else {
          [r, g, b] = gold;
        }
      }

      raw[idx] = r;
      raw[idx + 1] = g;
      raw[idx + 2] = b;
      raw[idx + 3] = a;
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const compressed = deflateSync(raw);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    makeChunk("IHDR", ihdr),
    makeChunk("IDAT", compressed),
    makeChunk("IEND", Buffer.alloc(0)),
  ]);
}

const dir = resolve("public/icons");
mkdirSync(dir, { recursive: true });
writeFileSync(resolve(dir, "icon-192.png"), drawIcon(192));
writeFileSync(resolve(dir, "icon-512.png"), drawIcon(512));
console.log("Generated icon-192.png and icon-512.png");
