// 배포 주소로 바로 가는 QR 코드를 만든다 (외부 패키지 없음, QR 표준 ISO/IEC 18004 바이트 모드 + 오류 정정 M).
// 사용: node scripts/make-qr.mjs [주소] [파일 이름]  → docs/qr/파일이름.svg, .png(1200px, 검정·흰색)
// 예: node scripts/make-qr.mjs https://github.com/rlawnsgur0216-byte/jeju-haru/releases/latest/download/jeju-haru.apk qr-apk-download
import fs from "node:fs";
import zlib from "node:zlib";

const TEXT = process.argv[2] ?? "https://jeju-haru.vercel.app";
const OUT = process.argv[3] ?? "jeju-haru-qr";
const ECL = { bits: 0, idx: 1 }; // M (L=1, M=0, Q=3, H=2 형식 비트)

// 버전 1~6 표 (인덱스 0은 안 씀). [L, M, Q, H]
const ECC_PER_BLOCK = [
  [-1, 7, 10, 15, 20, 26, 18],
  [-1, 10, 16, 26, 18, 24, 16],
  [-1, 13, 22, 18, 26, 18, 24],
  [-1, 17, 28, 22, 16, 22, 28],
];
const NUM_BLOCKS = [
  [-1, 1, 1, 1, 1, 1, 2],
  [-1, 1, 1, 1, 2, 2, 4],
  [-1, 1, 1, 2, 2, 4, 4],
  [-1, 1, 1, 2, 4, 4, 4],
];

const rawModules = (v) => {
  let r = (16 * v + 128) * v + 64;
  if (v >= 2) {
    const n = Math.floor(v / 7) + 2;
    r -= (25 * n - 10) * n - 55;
  }
  return r;
};
const dataCodewords = (v) => Math.floor(rawModules(v) / 8) - ECC_PER_BLOCK[ECL.idx][v] * NUM_BLOCKS[ECL.idx][v];

// GF(256) 곱셈과 리드-솔로몬
const mul = (x, y) => {
  let z = 0;
  for (let i = 7; i >= 0; i--) {
    z = (z << 1) ^ ((z >>> 7) * 0x11d);
    z ^= ((y >>> i) & 1) * x;
  }
  return z & 0xff;
};
const divisor = (deg) => {
  const r = new Array(deg).fill(0);
  r[deg - 1] = 1;
  let root = 1;
  for (let i = 0; i < deg; i++) {
    for (let j = 0; j < deg; j++) {
      r[j] = mul(r[j], root);
      if (j + 1 < deg) r[j] ^= r[j + 1];
    }
    root = mul(root, 0x02);
  }
  return r;
};
const remainder = (data, div) => {
  const r = new Array(div.length).fill(0);
  for (const b of data) {
    const f = b ^ r.shift();
    r.push(0);
    div.forEach((c, i) => (r[i] ^= mul(c, f)));
  }
  return r;
};

// 1) 데이터 비트
const bytes = [...new TextEncoder().encode(TEXT)];
let ver = 1;
while (ver <= 6 && 4 + 8 + bytes.length * 8 > dataCodewords(ver) * 8) ver++;
if (ver > 6) throw new Error("주소가 너무 길어요");
const bits = [];
const push = (val, len) => { for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1); };
push(0b0100, 4);
push(bytes.length, 8);
bytes.forEach((b) => push(b, 8));
const cap = dataCodewords(ver) * 8;
push(0, Math.min(4, cap - bits.length));
push(0, (8 - (bits.length % 8)) % 8);
for (let pad = 0xec; bits.length < cap; pad ^= 0xec ^ 0x11) push(pad, 8);
const data = [];
for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(""), 2));

// 2) 오류 정정 + 블록 섞기
const nb = NUM_BLOCKS[ECL.idx][ver];
const eccLen = ECC_PER_BLOCK[ECL.idx][ver];
const rawCw = Math.floor(rawModules(ver) / 8);
const numShort = nb - (rawCw % nb);
const shortLen = Math.floor(rawCw / nb);
const div = divisor(eccLen);
const blocks = [];
for (let i = 0, k = 0; i < nb; i++) {
  const dat = data.slice(k, k + shortLen - eccLen + (i < numShort ? 0 : 1));
  k += dat.length;
  const ecc = remainder(dat, div);
  if (i < numShort) dat.push(0);
  blocks.push(dat.concat(ecc));
}
const codewords = [];
for (let i = 0; i < blocks[0].length; i++)
  blocks.forEach((b, j) => { if (i !== shortLen - eccLen || j >= numShort) codewords.push(b[i]); });

// 3) 모듈 배치
const size = ver * 4 + 17;
const mod = Array.from({ length: size }, () => new Array(size).fill(false));
const fn = Array.from({ length: size }, () => new Array(size).fill(false));
const setFn = (x, y, dark) => { mod[y][x] = dark; fn[y][x] = true; };
for (let i = 0; i < size; i++) { setFn(6, i, i % 2 === 0); setFn(i, 6, i % 2 === 0); }
const finder = (cx, cy) => {
  for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
    const x = cx + dx, y = cy + dy;
    if (x < 0 || y < 0 || x >= size || y >= size) continue;
    const d = Math.max(Math.abs(dx), Math.abs(dy));
    setFn(x, y, d !== 2 && d !== 4);
  }
};
finder(3, 3); finder(size - 4, 3); finder(3, size - 4);
if (ver > 1) {
  const n = Math.floor(ver / 7) + 2;
  const step = Math.ceil((ver * 4 + 4) / (n * 2 - 2)) * 2;
  const pos = [6];
  for (let p = size - 7; pos.length < n; p -= step) pos.splice(1, 0, p);
  pos.forEach((y, i) => pos.forEach((x, j) => {
    if ((i === 0 && j === 0) || (i === 0 && j === n - 1) || (i === n - 1 && j === 0)) return;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) setFn(x + dx, y + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
  }));
}
const drawFormat = (mask) => {
  const d = (ECL.bits << 3) | mask;
  let r = d;
  for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >>> 9) * 0x537);
  const b = ((d << 10) | r) ^ 0x5412;
  const bit = (i) => ((b >>> i) & 1) === 1;
  for (let i = 0; i <= 5; i++) setFn(8, i, bit(i));
  setFn(8, 7, bit(6)); setFn(8, 8, bit(7)); setFn(7, 8, bit(8));
  for (let i = 9; i < 15; i++) setFn(14 - i, 8, bit(i));
  for (let i = 0; i < 8; i++) setFn(size - 1 - i, 8, bit(i));
  for (let i = 8; i < 15; i++) setFn(8, size - 15 + i, bit(i));
  setFn(8, size - 8, true);
};
drawFormat(0); // 자리 확보
for (let right = size - 1, i = 0; right >= 1; right -= 2) {
  if (right === 6) right = 5;
  for (let v = 0; v < size; v++) for (let j = 0; j < 2; j++) {
    const x = right - j;
    const y = ((right + 1) & 2) === 0 ? size - 1 - v : v;
    if (!fn[y][x] && i < codewords.length * 8) { mod[y][x] = ((codewords[i >>> 3] >>> (7 - (i & 7))) & 1) === 1; i++; }
  }
}

// 4) 마스크: 8개 중 벌점이 가장 낮은 것
const MASKS = [
  (x, y) => (x + y) % 2 === 0, (x, y) => y % 2 === 0, (x) => x % 3 === 0, (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0, (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0, (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
];
const applyMask = (m) => { for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (!fn[y][x] && MASKS[m](x, y)) mod[y][x] = !mod[y][x]; };
const penalty = () => {
  let p = 0;
  const lines = [...mod, ...mod[0].map((_, x) => mod.map((r) => r[x]))];
  for (const line of lines) {
    for (let i = 0, run = 1; i < size; i++) {
      if (i + 1 < size && line[i + 1] === line[i]) run++;
      else { if (run >= 5) p += run - 2; run = 1; }
    }
    const s = line.map((d) => (d ? 1 : 0)).join("");
    for (const pat of ["00001011101", "10111010000"]) for (let i = s.indexOf(pat); i >= 0; i = s.indexOf(pat, i + 1)) p += 40;
  }
  for (let y = 0; y + 1 < size; y++) for (let x = 0; x + 1 < size; x++) {
    const c = mod[y][x];
    if (c === mod[y][x + 1] && c === mod[y + 1][x] && c === mod[y + 1][x + 1]) p += 3;
  }
  const dark = mod.flat().filter(Boolean).length;
  p += Math.floor(Math.abs(dark * 20 - size * size * 10) / (size * size)) * 10;
  return p;
};
let best = 0, bestP = Infinity;
for (let m = 0; m < 8; m++) {
  applyMask(m); drawFormat(m);
  const p = penalty();
  if (p < bestP) { bestP = p; best = m; }
  applyMask(m);
}
applyMask(best); drawFormat(best);

// 5) SVG (여백 4칸)
const q = 4, n = size + q * 2;
let path = "";
mod.forEach((row, y) => row.forEach((d, x) => { if (d) path += `M${x + q},${y + q}h1v1h-1z`; }));
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges"><rect width="${n}" height="${n}" fill="#fff"/><path d="${path}" fill="#000"/></svg>\n`;
fs.mkdirSync("docs/qr", { recursive: true });
fs.writeFileSync(`docs/qr/${OUT}.svg`, svg);

// 6) PNG (흑백, 한 칸을 여러 픽셀로 키워 1200px 안팎)
const scale = Math.ceil(1200 / n), W = n * scale;
const raw = Buffer.alloc((W + 1) * W);
for (let py = 0; py < W; py++) {
  raw[py * (W + 1)] = 0;
  const y = Math.floor(py / scale) - q;
  for (let px = 0; px < W; px++) {
    const x = Math.floor(px / scale) - q;
    const dark = y >= 0 && y < size && x >= 0 && x < size && mod[y][x];
    raw[py * (W + 1) + 1 + px] = dark ? 0 : 255;
  }
}
const crcTable = Array.from({ length: 256 }, (_, k) => { let c = k; for (let i = 0; i < 8; i++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (b) => { let c = 0xffffffff; for (const x of b) c = crcTable[(c ^ x) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(W, 4); ihdr[8] = 8; ihdr[9] = 0; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
const png = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", zlib.deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
fs.writeFileSync(`docs/qr/${OUT}.png`, png);
console.log(`QR 버전 ${ver}(${size}×${size}), 오류 정정 M, 마스크 ${best}, ${bytes.length}바이트, PNG ${W}px → docs/qr/${OUT}.svg, .png`);
