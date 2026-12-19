// Bildgeometrie: Entzerren, Bildschirm finden, Text für die Erkennung aufbereiten.
// Ecken sind immer [oben links, oben rechts, unten rechts, unten links], 0..1 im Kamerabild.

export const VOLLBILD = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }];

export function leinwand(b, h) {
  const c = document.createElement('canvas');
  c.width = b; c.height = h;
  return c;
}
export const stift = c => c.getContext('2d', { willReadFrequently: true });

/** Abbildung Einheitsquadrat (Bildschirm) → Viereck (Kamerabild). */
export function matrix([a, b, c, d]) {
  const dx1 = b.x - c.x, dx2 = d.x - c.x, sx = a.x - b.x + c.x - d.x;
  const dy1 = b.y - c.y, dy2 = d.y - c.y, sy = a.y - b.y + c.y - d.y;
  const det = dx1 * dy2 - dx2 * dy1 || 1e-9;
  const g = (sx * dy2 - dx2 * sy) / det, h = (dx1 * sy - sx * dy1) / det;
  return [b.x - a.x + g * b.x, d.x - a.x + h * d.x, a.x,
          b.y - a.y + g * b.y, d.y - a.y + h * d.y, a.y, g, h, 1];
}
export function punkt(m, u, v) {
  const w = m[6] * u + m[7] * v + m[8];
  return { x: (m[0] * u + m[1] * v + m[2]) / w, y: (m[3] * u + m[4] * v + m[5]) / w };
}
export function umkehr(m) {
  const [a, b, c, d, e, f, g, h, i] = m;
  return [e * i - f * h, c * h - b * i, b * f - c * e,
          f * g - d * i, a * i - c * g, c * d - a * f,
          d * h - e * g, b * g - a * h, a * e - b * d];
}

const abstand = (p, q, b, h) => Math.hypot((p.x - q.x) * b, (p.y - q.y) * h);
/** Größe des Bildschirms in Kamerapixeln. */
export function masse(ecken, b, h) {
  const [o, r, u, l] = ecken;
  return {
    b: (abstand(o, r, b, h) + abstand(l, u, b, h)) / 2,
    h: (abstand(o, l, b, h) + abstand(r, u, b, h)) / 2,
  };
}

/** Kleines, schnelles Arbeitsbild des Bildschirms für die Zeigersuche. */
export class Arbeitsbild {
  constructor(flaeche = 640 * 360) { this.flaeche = flaeche; this.kennung = ''; }
  hole(quelle, qb, qh, ecken) {
    const kb = Math.min(qb, qb >= qh ? 1280 : 720), kh = Math.round(qh * kb / qb);
    const kennung = [kb, kh, ...ecken.flatMap(e => [e.x, e.y])].join();
    if (kennung !== this.kennung) this.#plane(kennung, kb, kh, ecken);
    this.ctx.drawImage(quelle, 0, 0, kb, kh);
    const q = this.ctx.getImageData(0, 0, kb, kh).data, { lut, grau, farbe } = this;
    for (let i = 0, j = 0; i < lut.length; i++, j += 3) {
      const p = lut[i], r = q[p], g = q[p + 1], b = q[p + 2];
      farbe[j] = r; farbe[j + 1] = g; farbe[j + 2] = b;
      grau[i] = (r * 77 + g * 150 + b * 29) >> 8;
    }
    return this;
  }
  #plane(kennung, kb, kh, ecken) {
    const g = masse(ecken, kb, kh), f = Math.min(1, Math.sqrt(this.flaeche / (g.b * g.h || 1)));
    this.b = Math.max(80, Math.round(g.b * f / 4) * 4);
    this.h = Math.max(48, Math.round(g.h * f / 4) * 4);
    const c = leinwand(kb, kh);
    this.ctx = stift(c);
    const m = matrix(ecken), n = this.b * this.h;
    this.lut = new Uint32Array(n); this.grau = new Uint8Array(n); this.farbe = new Uint8Array(n * 3);
    for (let y = 0, i = 0; y < this.h; y++) for (let x = 0; x < this.b; x++, i++) {
      const p = punkt(m, (x + .5) / this.b, (y + .5) / this.h);
      const px = Math.max(0, Math.min(kb - 1, Math.floor(p.x * kb)));
      const py = Math.max(0, Math.min(kh - 1, Math.floor(p.y * kh)));
      this.lut[i] = (py * kb + px) * 4;
    }
    this.kennung = kennung;
  }
}

/**
 * Schiebt die Ränder eines Ausschnitts in die nächste Textlücke, damit keine Zeile und kein Wort
 * angeschnitten wird. Seitlich nur nach außen, oben und unten zur nächstgelegenen Lücke.
 */
export function anLuecken({ grau, b, h }, r) {
  const px = (w, g) => Math.max(1, Math.min(g - 2, Math.round(w * g)));
  let x0 = px(r.u0, b), x1 = px(r.u1, b), y0 = px(r.v0, h), y1 = px(r.v1, h);
  const spalteLeer = x => {
    const duldet = (y1 - y0) * .01 + 1; let n = 0;
    for (let y = y0, i = y0 * b + x; y < y1; y++, i += b) if (Math.abs(grau[i + 1] - grau[i - 1]) > 26 && ++n > duldet) return false;
    return true;
  };
  const zeileLeer = y => {
    const duldet = (x1 - x0) * .004 + 1; let n = 0;
    for (let i = y * b + x0, e = y * b + x1; i < e; i++) if (Math.abs(grau[i + b] - grau[i - b]) > 26 && ++n > duldet) return false;
    return true;
  };
  const luecke = Math.round(b * .025), weit = Math.round(b * .4);
  const seitlich = (start, richtung) => {
    let lauf = 0;
    for (let k = 0; k <= weit; k++) {
      const x = start + richtung * k;
      if (x <= 1 || x >= b - 2) return richtung < 0 ? 0 : b;
      lauf = spalteLeer(x) ? lauf + 1 : 0;
      if (lauf >= luecke) return x - richtung * Math.round(luecke / 2);
    }
    return start;
  };
  const links = seitlich(x0, -1), rechts = seitlich(x1, 1);
  x0 = Math.max(1, links); x1 = Math.min(b - 2, rechts);
  const hoch = Math.round((y1 - y0) * .22);
  const senkrecht = start => {
    if (start <= 2 || start >= h - 3) return start;
    for (let k = 0; k <= hoch; k++) for (const y of [start - k, start + k]) {
      if (y <= 2) return 0;
      if (y >= h - 3) return h;
      if (zeileLeer(y - 1) && zeileLeer(y) && zeileLeer(y + 1)) return y;
    }
    return start;
  };
  return { u0: links / b, u1: rechts / b, v0: senkrecht(y0) / h, v1: senkrecht(y1) / h };
}

/** Schneidet rect {u0,v0,u1,v1} gerade aus dem Kamerabild. */
export function entzerre(quelle, qb, qh, ecken, r, maxKante = 1600) {
  const m = matrix(ecken), g = masse(ecken, qb, qh);
  const nb = g.b * (r.u1 - r.u0), nh = g.h * (r.v1 - r.v0);
  const f = Math.min(1.8, maxKante / Math.max(nb, nh));
  const b = Math.max(16, Math.round(nb * f)), h = Math.max(16, Math.round(nh * f));
  const e = [punkt(m, r.u0, r.v0), punkt(m, r.u1, r.v0), punkt(m, r.u1, r.v1), punkt(m, r.u0, r.v1)];
  const x0 = Math.max(0, Math.floor(Math.min(...e.map(p => p.x)) * qb) - 2);
  const y0 = Math.max(0, Math.floor(Math.min(...e.map(p => p.y)) * qh) - 2);
  const x1 = Math.min(qb, Math.ceil(Math.max(...e.map(p => p.x)) * qb) + 2);
  const y1 = Math.min(qh, Math.ceil(Math.max(...e.map(p => p.y)) * qh) + 2);
  const sb = Math.max(2, x1 - x0), sh = Math.max(2, y1 - y0);
  const zc = stift(leinwand(sb, sh));
  zc.drawImage(quelle, x0, y0, sb, sh, 0, 0, sb, sh);
  const q = zc.getImageData(0, 0, sb, sh).data;
  const ziel = leinwand(b, h), zctx = stift(ziel), bild = zctx.createImageData(b, h), z = bild.data;
  const su = (r.u1 - r.u0) / b, sv = (r.v1 - r.v0) / h;
  for (let y = 0, i = 0; y < h; y++) {
    const v = r.v0 + (y + .5) * sv;
    for (let x = 0; x < b; x++, i += 4) {
      const u = r.u0 + (x + .5) * su, w = m[6] * u + m[7] * v + 1;
      let px = (m[0] * u + m[1] * v + m[2]) / w * qb - x0 - .5;
      let py = (m[3] * u + m[4] * v + m[5]) / w * qh - y0 - .5;
      px = px < 0 ? 0 : px > sb - 1.001 ? sb - 1.001 : px;
      py = py < 0 ? 0 : py > sh - 1.001 ? sh - 1.001 : py;
      const ix = px | 0, iy = py | 0, fx = px - ix, fy = py - iy, o = (iy * sb + ix) * 4, p = o + sb * 4;
      for (let k = 0; k < 3; k++) {
        const oben = q[o + k] + (q[o + 4 + k] - q[o + k]) * fx;
        const unten = q[p + k] + (q[p + 4 + k] - q[p + k]) * fx;
        z[i + k] = oben + (unten - oben) * fy;
      }
      z[i + 3] = 255;
    }
  }
  zctx.putImageData(bild, 0, 0);
  return ziel;
}

/** Gleicht Helligkeitsverläufe aus, streckt den Kontrast, dreht helle Schrift auf dunklem Grund um. */
export function fuerTexterkennung(c) {
  const { width: b, height: h } = c;
  const klein = leinwand(Math.max(2, Math.round(b / 48)), Math.max(2, Math.round(h / 48)));
  const kx = stift(klein); kx.imageSmoothingQuality = 'high';
  kx.drawImage(c, 0, 0, klein.width, klein.height);
  const grund = leinwand(b, h), gx = stift(grund);
  gx.imageSmoothingQuality = 'high';
  gx.drawImage(klein, 0, 0, b, h);
  const ziel = leinwand(b, h), zx = stift(ziel);
  zx.drawImage(c, 0, 0);
  const bild = zx.getImageData(0, 0, b, h), q = bild.data, g = gx.getImageData(0, 0, b, h).data;
  const n = b * h, diff = new Int16Array(n), hist = new Uint32Array(511);
  let mitte = 0;
  for (let i = 0, j = 0; i < n; i++, j += 4) {
    const v = (q[j] * 77 + q[j + 1] * 150 + q[j + 2] * 29) >> 8;
    const w = (g[j] * 77 + g[j + 1] * 150 + g[j + 2] * 29) >> 8;
    mitte += w; diff[i] = v - w; hist[v - w + 255]++;
  }
  const dunkel = mitte / n < 105;
  let rest = n * .02, k = dunkel ? 510 : 0;
  while (rest > 0 && k >= 0 && k < 511) { rest -= hist[k]; k += dunkel ? -1 : 1; }
  const faktor = 215 / Math.max(22, Math.abs(k - 255));
  for (let i = 0, j = 0; i < n; i++, j += 4) {
    const v = 225 + (dunkel ? -diff[i] : diff[i]) * faktor;
    q[j] = q[j + 1] = q[j + 2] = v < 0 ? 0 : v > 255 ? 255 : v;
  }
  zx.putImageData(bild, 0, 0);
  return ziel;
}

/** Winziger Fingerabdruck, um „schon gelesen“ zu erkennen. */
export function signatur(c) {
  const k = leinwand(48, 27), x = stift(k);
  x.imageSmoothingQuality = 'high';
  x.drawImage(c, 0, 0, 48, 27);
  const d = x.getImageData(0, 0, 48, 27).data, s = new Uint8Array(48 * 27);
  for (let i = 0; i < s.length; i++) s[i] = (d[i * 4] + d[i * 4 + 1] * 2 + d[i * 4 + 2]) >> 2;
  return s;
}
export function unterschied(a, b) {
  if (!a || !b) return 255;
  let s = 0;
  for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i]);
  return s / a.length;
}

/** Sucht die größte helle Fläche und gibt ihre Ecken zurück, sonst null. */
export function findeBildschirm(quelle, qb, qh) {
  const b = qb >= qh ? 240 : Math.round(240 * qb / qh), h = Math.round(b * qh / qb), n = b * h;
  const x = stift(leinwand(b, h));
  x.imageSmoothingQuality = 'high';
  x.drawImage(quelle, 0, 0, b, h);
  const d = x.getImageData(0, 0, b, h).data, g = new Uint8Array(n), hist = new Uint32Array(256);
  let summe = 0;
  for (let i = 0; i < n; i++) { g[i] = Math.max(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]); hist[g[i]]++; summe += g[i]; }
  let w = 0, s = 0, best = -1, schwelle = 128;                       // Otsu
  for (let t = 0; t < 256; t++) {
    w += hist[t]; s += t * hist[t];
    if (!w || w === n) continue;
    const z = (s / w - (summe - s) / (n - w)) ** 2 * w * (n - w);
    if (z > best) { best = z; schwelle = t; }
  }
  const gesehen = new Uint8Array(n), stapel = new Int32Array(n);
  let sieger = null;
  for (let i = 0; i < n; i++) {
    if (gesehen[i] || g[i] <= schwelle) continue;
    let sp = 0, zahl = 0, o = [1e9, 0], r = [-1e9, 0], u = [-1e9, 0], l = [1e9, 0];
    stapel[sp++] = i; gesehen[i] = 1;
    while (sp) {
      const p = stapel[--sp], px = p % b, py = (p - px) / b;
      zahl++;
      if (px + py < o[0]) o = [px + py, p];
      if (px - py > r[0]) r = [px - py, p];
      if (px + py > u[0]) u = [px + py, p];
      if (px - py < l[0]) l = [px - py, p];
      const nimm = q => { if (!gesehen[q] && g[q] > schwelle) { gesehen[q] = 1; stapel[sp++] = q; } };
      if (px > 0) nimm(p - 1);
      if (px < b - 1) nimm(p + 1);
      if (py > 0) nimm(p - b);
      if (py < h - 1) nimm(p + b);
    }
    if (!sieger || zahl > sieger.zahl) sieger = { zahl, e: [o[1], r[1], u[1], l[1]] };
  }
  if (!sieger) return null;
  const rand = [[0, 0], [1, 0], [1, 1], [0, 1]];
  const ecken = sieger.e.map((p, i) => ({ x: (p % b + rand[i][0]) / b, y: (Math.floor(p / b) + rand[i][1]) / h }));
  const flaeche = Math.abs(ecken.reduce((a, p, i) => {
    const q = ecken[(i + 1) % 4];
    return a + p.x * q.y - q.x * p.y;
  }, 0)) / 2;
  return flaeche > .1 && sieger.zahl / n / flaeche > .6 ? ecken : null;
}
