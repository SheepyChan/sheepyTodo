'use strict';

/* 用纯 Node 绘制 yyTodo 的 Q 版小羊图标（PNG + 多尺寸 ICO），不依赖任何图形库 */

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const OUT = path.join(__dirname, '..', 'assets');

const BG = [76, 111, 255];          // 蓝底
const EAR = [255, 240, 223];        // 耳朵
const INNER_EAR = [255, 194, 207];  // 内耳粉
const WOOL = [255, 255, 255];       // 卷毛
const FACE = [255, 246, 236];       // 奶油脸
const BLUSH = [255, 179, 193];      // 腮红
const INK = [58, 63, 82];           // 眼睛与嘴
const SPARK = [255, 255, 255];      // 眼睛高光

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([len, body, crc]);
}

function encodePng(size, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;  // bit depth
  ihdr[9] = 6;  // RGBA
  const stride = size * 4 + 1;
  const raw = Buffer.alloc(stride * size);
  for (let y = 0; y < size; y++) {
    raw[y * stride] = 0; // filter: none
    rgba.copy(raw, y * stride + 1, y * size * 4, (y + 1) * size * 4);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function inRoundedRect(nx, ny, r) {
  const cx = Math.min(Math.max(nx, r), 1 - r);
  const cy = Math.min(Math.max(ny, r), 1 - r);
  const dx = nx - cx, dy = ny - cy;
  return dx * dx + dy * dy <= r * r;
}

function inCircle(nx, ny, cx, cy, r) {
  const dx = nx - cx, dy = ny - cy;
  return dx * dx + dy * dy <= r * r;
}

function inEllipse(nx, ny, cx, cy, rx, ry, deg) {
  const a = ((deg || 0) * Math.PI) / 180;
  const dx = nx - cx, dy = ny - cy;
  const x = dx * Math.cos(a) + dy * Math.sin(a);
  const y = -dx * Math.sin(a) + dy * Math.cos(a);
  return (x * x) / (rx * rx) + (y * y) / (ry * ry) <= 1;
}

function distanceToSegment(px, py, ax, ay, bx, by) {
  const vx = bx - ax, vy = by - ay;
  const wx = px - ax, wy = py - ay;
  const len = vx * vx + vy * vy;
  let t = len ? (wx * vx + wy * vy) / len : 0;
  t = Math.max(0, Math.min(1, t));
  const dx = px - (ax + t * vx), dy = py - (ay + t * vy);
  return Math.sqrt(dx * dx + dy * dy);
}

const WOOL_CIRCLES = [
  [0.340, 0.335, 0.115],
  [0.500, 0.285, 0.135],
  [0.660, 0.335, 0.115],
  [0.265, 0.450, 0.100],
  [0.735, 0.450, 0.100],
  [0.500, 0.365, 0.125],
];

// 按绘制顺序返回该点最上层的颜色，null 表示透明
function sampleColor(nx, ny) {
  let c = null;
  if (inRoundedRect(nx, ny, 0.22)) c = BG;

  // 耳朵（位于卷毛下层）
  if (inEllipse(nx, ny, 0.245, 0.435, 0.105, 0.062, -22)) c = EAR;
  if (inEllipse(nx, ny, 0.755, 0.435, 0.105, 0.062, 22)) c = EAR;
  if (inEllipse(nx, ny, 0.245, 0.435, 0.060, 0.031, -22)) c = INNER_EAR;
  if (inEllipse(nx, ny, 0.755, 0.435, 0.060, 0.031, 22)) c = INNER_EAR;

  // 蓬松卷毛
  for (const [cx, cy, r] of WOOL_CIRCLES) {
    if (inCircle(nx, ny, cx, cy, r)) c = WOOL;
  }

  // 圆脸
  if (inEllipse(nx, ny, 0.5, 0.575, 0.265, 0.245)) c = FACE;

  // 腮红
  if (inEllipse(nx, ny, 0.315, 0.635, 0.045, 0.027)) c = BLUSH;
  if (inEllipse(nx, ny, 0.685, 0.635, 0.045, 0.027)) c = BLUSH;

  // 豆豆眼 + 高光
  if (inCircle(nx, ny, 0.405, 0.555, 0.029)) c = INK;
  if (inCircle(nx, ny, 0.595, 0.555, 0.029)) c = INK;
  if (inCircle(nx, ny, 0.413, 0.547, 0.010)) c = SPARK;
  if (inCircle(nx, ny, 0.603, 0.547, 0.010)) c = SPARK;

  // 微笑
  if (
    distanceToSegment(nx, ny, 0.468, 0.652, 0.5, 0.675) <= 0.011 ||
    distanceToSegment(nx, ny, 0.5, 0.675, 0.532, 0.652) <= 0.011
  ) c = INK;

  return c;
}

// 4×4 子采样抗锯齿，小尺寸下边缘也平滑
function render(size) {
  const rgba = Buffer.alloc(size * size * 4);
  const samples = [0.125, 0.375, 0.625, 0.875];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let r = 0, g = 0, b = 0, n = 0;
      for (const ox of samples) {
        for (const oy of samples) {
          const c = sampleColor((x + ox) / size, (y + oy) / size);
          if (c) { r += c[0]; g += c[1]; b += c[2]; n++; }
        }
      }
      const i = (y * size + x) * 4;
      if (n > 0) {
        rgba[i] = Math.round(r / n);
        rgba[i + 1] = Math.round(g / n);
        rgba[i + 2] = Math.round(b / n);
        rgba[i + 3] = Math.round((n / 16) * 255);
      }
    }
  }
  return rgba;
}

function buildIco(sizes) {
  const images = sizes.map((size) => ({ size, data: encodePng(size, render(size)) }));
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2); // type: icon
  header.writeUInt16LE(images.length, 4);

  const dir = Buffer.alloc(16 * images.length);
  let offset = 6 + 16 * images.length;
  images.forEach((img, i) => {
    const o = i * 16;
    dir[o] = img.size >= 256 ? 0 : img.size;
    dir[o + 1] = img.size >= 256 ? 0 : img.size;
    dir[o + 2] = 0; // palette
    dir[o + 3] = 0; // reserved
    dir.writeUInt16LE(1, o + 4);  // planes
    dir.writeUInt16LE(32, o + 6); // bit count
    dir.writeUInt32LE(img.data.length, o + 8);
    dir.writeUInt32LE(offset, o + 12);
    offset += img.data.length;
  });
  return Buffer.concat([header, dir, ...images.map((img) => img.data)]);
}

fs.mkdirSync(OUT, { recursive: true });
const ico = buildIco([16, 32, 48, 64, 128, 256]);
fs.writeFileSync(path.join(OUT, 'icon.ico'), ico);
fs.writeFileSync(path.join(OUT, 'icon.png'), encodePng(256, render(256)));
fs.writeFileSync(path.join(OUT, 'tray.png'), encodePng(32, render(32)));
console.log(`[icon] Q版小羊 icon.ico (${ico.length} bytes), icon.png, tray.png -> ${OUT}`);
