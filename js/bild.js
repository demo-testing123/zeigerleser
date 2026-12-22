// Bildgeometrie: Entzerren, Bildschirm finden, Text für die Erkennung aufbereiten.
// Ecken sind immer [oben links, oben rechts, unten rechts, unten links], 0..1 im Kamerabild.

export const VOLLBILD = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }];
/** Dieselben Ecken, um k Viertel weitergezählt: für ein Handy, das den Bildschirm quer oder kopfüber sieht. */
export const drehe = (e, k = 0) => [0, 1, 2, 3].map(i => e[(i + k) % 4]);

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

/** Kamerapixel je Bildschirmbreite (u) und Bildschirmhöhe (v) an einer Stelle. */
function dichte(m, u, v, b, h) {
  const e = 1e-3, p = punkt(m, u, v), q = punkt(m, u + e, v), r = punkt(m, u, v + e);
  return { u: Math.hypot((q.x - p.x) * b, (q.y - p.y) * h) / e, v: Math.hypot((r.x - p.x) * b, (r.y - p.y) * h) / e };
}
/** Größe eines Ausschnitts im echten Seitenverhältnis, so fein wie an der schärfsten Stelle. */
function zielgroesse(m, r, b, h, form) {
  let s = 1;
  for (const [u, v] of [[r.u0, r.v0], [r.u1, r.v0], [r.u1, r.v1], [r.u0, r.v1]]) {
    const d = dichte(m, u, v, b, h); s = Math.max(s, d.v, d.u / form);
  }
  return { b: (r.u1 - r.u0) * form * s, h: (r.v1 - r.v0) * s };
}

const FORMEN = [4 / 3, 3 / 2, 16 / 10, 16 / 9, 21 / 9];
/**
 * Schätzt aus den vier Ecken das echte Seitenverhältnis und den Blickwinkel (0° = genau davor).
 * Von der Seite gesehen ist das Bild gestaucht, ohne die Korrektur würden die Buchstaben zu schmal.
 * Angenommen wird eine übliche Brennweite von 0,8 Bildbreiten.
 */
export function schaetze(ecken, qb, qh) {
  const f = .8 * Math.max(qb, qh);
  const [m1, m2, m4, m3] = ecken.map(p => [(p.x - .5) * qb / f, (p.y - .5) * qh / f, 1]);
  const kreuz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const mal = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], lang = a => Math.sqrt(mal(a, a)) || 1e-9;
  const k2 = mal(kreuz(m1, m4), m3) / (mal(kreuz(m2, m4), m3) || 1e-9), k3 = mal(kreuz(m1, m4), m2) / (mal(kreuz(m3, m4), m2) || 1e-9);
  const quer = m2.map((w, i) => k2 * w - m1[i]), hoch = m3.map((w, i) => k3 * w - m1[i]);
  const roh = lang(quer) / lang(hoch), lot = kreuz(quer, hoch), mitte = m1.map((w, i) => w + (quer[i] + hoch[i]) / 2);
  const nah = FORMEN.reduce((a, w) => Math.abs(Math.log(w / roh)) < Math.abs(Math.log(a / roh)) ? w : a);
  return {
    form: Math.abs(Math.log(nah / roh)) < .12 ? nah : Math.max(.3, Math.min(4, roh)),
    winkel: Math.acos(Math.min(1, Math.abs(mal(lot, mitte)) / (lang(lot) * lang(mitte)))) * 180 / Math.PI,
  };
}

/** Kleines, schnelles Arbeitsbild des Bildschirms für die Zeigersuche. */
export class Arbeitsbild {
  constructor(flaeche = 640 * 360) { this.flaeche = flaeche; this.kennung = ''; }
  hole(quelle, qb, qh, ecken, form = schaetze(ecken, qb, qh).form) {
    const kennung = [qb, qh, form, this.flaeche, ...ecken.flatMap(e => [e.x, e.y])].join();
    if (kennung !== this.kennung) this.#plane(kennung, qb, qh, ecken, form);
    const { x0, y0, sb, sh, kb, kh } = this.feld;
    this.ctx.drawImage(quelle, x0, y0, sb, sh, 0, 0, kb, kh);
    const q = this.ctx.getImageData(0, 0, kb, kh).data, { lut, grau, farbe } = this;
    for (let i = 0, j = 0; i < lut.length; i++, j += 3) {
      const p = lut[i], r = q[p], g = q[p + 1], b = q[p + 2];
      farbe[j] = r; farbe[j + 1] = g; farbe[j + 2] = b;
      grau[i] = (r * 77 + g * 150 + b * 29) >> 8;
    }
    return this;
  }
  #plane(kennung, qb, qh, ecken, form) {
    const m = matrix(ecken), feld = umrahme(ecken, qb, qh), f = Math.min(1, 1280 / Math.max(feld.sb, feld.sh));
    const kb = Math.max(8, Math.round(feld.sb * f)), kh = Math.max(8, Math.round(feld.sh * f));
    const ziel = zielgroesse(m, { u0: 0, v0: 0, u1: 1, v1: 1 }, qb, qh, form);
    const flaeche = Math.min(this.flaeche, ziel.b * ziel.h);
    this.b = Math.max(80, Math.round(Math.sqrt(flaeche * form) / 4) * 4);
    this.h = Math.max(48, Math.round(Math.sqrt(flaeche / form) / 4) * 4);
    this.feld = { ...feld, kb, kh };
    this.ctx = stift(leinwand(kb, kh));
    const n = this.b * this.h;
    this.lut = new Uint32Array(n); this.grau = new Uint8Array(n); this.farbe = new Uint8Array(n * 3);
    for (let y = 0, i = 0; y < this.h; y++) for (let x = 0; x < this.b; x++, i++) {
      const p = punkt(m, (x + .5) / this.b, (y + .5) / this.h);
      const px = Math.max(0, Math.min(kb - 1, Math.floor((p.x * qb - feld.x0) / feld.sb * kb)));
      const py = Math.max(0, Math.min(kh - 1, Math.floor((p.y * qh - feld.y0) / feld.sh * kh)));
      this.lut[i] = (py * kb + px) * 4;
    }
    this.kennung = kennung;
  }
}
/** Rechteck in Kamerapixeln, das die Punkte umschließt. */
function umrahme(pkt, qb, qh) {
  const x = pkt.map(p => p.x * qb), y = pkt.map(p => p.y * qh);
  const x0 = Math.max(0, Math.min(qb - 2, Math.floor(Math.min(...x)) - 2)), y0 = Math.max(0, Math.min(qh - 2, Math.floor(Math.min(...y)) - 2));
  return { x0, y0, sb: Math.max(2, Math.min(qb, Math.ceil(Math.max(...x)) + 2) - x0), sh: Math.max(2, Math.min(qh, Math.ceil(Math.max(...y)) + 2) - y0) };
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
export function entzerre(quelle, qb, qh, ecken, r, maxKante = 1600, form = schaetze(ecken, qb, qh).form) {
  const m = matrix(ecken), g = zielgroesse(m, r, qb, qh, form);
  const f = Math.min(1.8, maxKante / Math.max(g.b, g.h));
  const b = Math.max(16, Math.round(g.b * f)), h = Math.max(16, Math.round(g.h * f));
  const { x0, y0, sb, sh } = umrahme([punkt(m, r.u0, r.v0), punkt(m, r.u1, r.v0), punkt(m, r.u1, r.v1), punkt(m, r.u0, r.v1)], qb, qh);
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
/** Übermalt im Ausschnitt r ein Feld des Bildschirms mit der Helligkeit der Umgebung. Liefert den verdeckten Anteil. */
export function decke(c, r, feld) {
  const k = z => Math.max(0, Math.min(1, z)), b = r.u1 - r.u0, h = r.v1 - r.v0, rand = .005;
  const x0 = k((feld.u0 - rand - r.u0) / b), x1 = k((feld.u1 + rand - r.u0) / b), y0 = k((feld.v0 - rand - r.v0) / h), y1 = k((feld.v1 + rand - r.v0) / h);
  const anteil = (x1 - x0) * (y1 - y0);
  if (anteil <= 0) return 0;
  const rundum = signatur(c).filter((_, i) => { const x = (i % 48 + .5) / 48, y = (Math.floor(i / 48) + .5) / 27; return x < x0 || x > x1 || y < y0 || y > y1; }).sort();
  const g = rundum.length ? rundum[rundum.length >> 1] : 255, x = stift(c);
  x.fillStyle = `rgb(${g}, ${g}, ${g})`;
  x.fillRect(x0 * c.width, y0 * c.height, (x1 - x0) * c.width, (y1 - y0) * c.height);
  return anteil;
}
/** Steht in diesem Ausschnitt (als Signatur) gar nichts? Helligkeitsverlauf, Rauschen und Rand zählen nicht, mit `zeigerEgal` auch kein einzelner Fleck von Zeigergröße. */
export function istLeer(s, zeigerEgal = false) {
  let x0 = 99, x1 = -1, y0 = 99, y1 = -1;
  for (let y = 1; y < 25; y++) for (let x = 1; x < 46; x++) {
    const w = s[y * 48 + x];
    if (Math.abs(w - s[y * 48 + x + 1]) <= 8 && Math.abs(w - s[y * 48 + x + 48]) <= 8) continue;
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  return x1 < 0 || (zeigerEgal && x1 - x0 < 4 && y1 - y0 < 9);
}
export function unterschied(a, b) {
  if (!a || !b) return 255;
  let s = 0;
  for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i]);
  return s / a.length;
}

const flaecheVon = e => Math.abs(e.reduce((a, p, i) => { const q = e[(i + 1) % e.length]; return a + p.x * q.y - q.x * p.y; }, 0)) / 2;

/** Ordnet vier Punkte: oben links, oben rechts, unten rechts, unten links. */
function ordne(pkt) {
  const mx = pkt.reduce((a, p) => a + p.x, 0) / 4, my = pkt.reduce((a, p) => a + p.y, 0) / 4;
  const wx = Math.max(...pkt.map(p => Math.abs(p.x - mx))) || 1, wy = Math.max(...pkt.map(p => Math.abs(p.y - my))) || 1;
  const r = [...pkt].sort((a, b) => Math.atan2((a.y - my) / wy, (a.x - mx) / wx) - Math.atan2((b.y - my) / wy, (b.x - mx) / wx));
  const start = r.reduce((s, p, i) => (p.x - mx) / wx + (p.y - my) / wy < (r[s].x - mx) / wx + (r[s].y - my) / wy ? i : s, 0);
  return [0, 1, 2, 3].map(i => r[(start + i) % 4]);
}

/** Sucht die größte helle Fläche und gibt ihre Ecken zurück, sonst null. */
export function findeBildschirm(quelle, qb, qh) {
  const b = qb >= qh ? 320 : Math.round(320 * qb / qh), h = Math.round(b * qh / qb), n = b * h;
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
  const marke = new Uint16Array(n), stapel = new Int32Array(n);
  let sieger = null, nr = 0;
  for (let i = 0; i < n && nr < 65000; i++) {
    if (marke[i] || g[i] <= schwelle) continue;
    let sp = 0, zahl = 0; nr++;
    stapel[sp++] = i; marke[i] = nr;
    while (sp) {
      const p = stapel[--sp], px = p % b, py = (p - px) / b; zahl++;
      const nimm = q => { if (!marke[q] && g[q] > schwelle) { marke[q] = nr; stapel[sp++] = q; } };
      if (px > 0) nimm(p - 1);
      if (px < b - 1) nimm(p + 1);
      if (py > 0) nimm(p - b);
      if (py < h - 1) nimm(p + b);
    }
    if (!sieger || zahl > sieger.zahl) sieger = { zahl, nr };
  }
  if (!sieger || sieger.zahl < n * .04) return null;
  // Umriss: je Zeile der erste und letzte Punkt, davon die Hülle, davon das größte Viereck
  const rand = [];
  for (let y = 0; y < h; y++) {
    let l = -1, r = -1;
    for (let k = 0, i = y * b; k < b; k++, i++) if (marke[i] === sieger.nr) { if (l < 0) l = k; r = k; }
    if (l >= 0) rand.push({ x: l, y }, { x: l, y: y + 1 }, { x: r + 1, y }, { x: r + 1, y: y + 1 });
  }
  const pkt = huelle(rand), ecken = groesstesViereck(pkt);
  if (!ecken) return null;
  const fl = flaecheVon(ecken);
  if (fl < n * .1 || sieger.zahl / fl < .6 || fl / flaecheVon(pkt) < .86) return null;
  return ordne(ecken.map(p => ({ x: p.x / b, y: p.y / h })));
}
function huelle(p) {
  p = [...p].sort((a, b) => a.x - b.x || a.y - b.y);
  const halb = liste => {
    const k = [];
    for (const q of liste) {
      while (k.length > 1) {
        const a = k.at(-2), c = k.at(-1);
        if ((c.x - a.x) * (q.y - a.y) - (c.y - a.y) * (q.x - a.x) > 0) break;
        k.pop();
      }
      k.push(q);
    }
    return k.slice(0, -1);
  };
  return [...halb(p), ...halb(p.reverse())];
}
function groesstesViereck(p) {
  const n = p.length;
  if (n < 4) return null;
  let best = null, wert = 0;
  for (let start = 0; start < 4; start++) {                            // mehrere Anfänge, damit es nicht hängen bleibt
    const v = [0, 1, 2, 3].map(i => Math.floor((i + start / 4) * n / 4) % n);
    for (let runde = 0, anders = true; anders && runde < 30; runde++) {
      anders = false;
      for (let i = 0; i < 4; i++) {
        const a = p[v[(i + 3) % 4]], c = p[v[(i + 1) % 4]]; let weit = -1, bei = v[i];
        for (let k = (v[(i + 3) % 4] + 1) % n; k !== v[(i + 1) % 4]; k = (k + 1) % n) {
          const d = Math.abs((c.x - a.x) * (p[k].y - a.y) - (c.y - a.y) * (p[k].x - a.x));
          if (d > weit) { weit = d; bei = k; }
        }
        if (bei !== v[i]) { v[i] = bei; anders = true; }
      }
    }
    const e = v.map(i => p[i]), f = flaecheVon(e);
    if (f > wert) { wert = f; best = e; }
  }
  return best;
}

/** Lage der vier Einrichtungsmarken: Mitte in Anteilen von Breite und Höhe, Kantenlänge in Anteilen der Höhe. */
export const MARKEN = { a: .1, b: .15, s: .22 };

/**
 * Findet die vier Marken der Einrichtungsseite (ineinander liegende Quadrate) und rechnet daraus
 * die Ecken des ganzen Bildschirms aus. Jede Gerade durch die Mitte einer Marke zeigt die Folge
 * 1:1:3:1:1, auch bei schrägem Blick.
 */
/**
 * Welche Marke ist oben links? Die vier Marken sehen gleich aus. Die drei Muster des QR-Codes dazwischen stehen aber
 * oben links, oben rechts und unten links. Daran erkennt man ein Handy, das den Bildschirm quer oder kopfüber filmt.
 * klein: kleine Muster im Bild, best: die vier Marken in der Reihenfolge des Kamerabilds. Gibt 0 bis 3 zurück, sonst null.
 */
function qrDrehung(klein, best, b, h) {
  const um = umkehr(matrix(best.map(q => ({ x: q.x / b, y: q.y / h }))));
  const pkt = klein.map(q => punkt(um, q.x / b, q.y / h)).filter(p => p.x > .12 && p.x < .88 && p.y > .12 && p.y < .88).slice(0, 14);
  if (pkt.length < 3) return null;
  const { a, b: c } = MARKEN, breit = (1 - 2 * a) * 16 / 9, hoch = 1 - 2 * c;     // Abstand der Marken in Bildschirmhöhen
  let rechts = null, wert = Infinity;
  for (const [su, sv] of [[breit, hoch], [hoch, breit]]) {                        // aufrecht oder quer
    const p = pkt.map(q => ({ x: q.x * su, y: q.y * sv }));
    for (let i = 0; i < p.length; i++) for (let j = i + 1; j < p.length; j++) for (let k = j + 1; k < p.length; k++) {
      for (const [e, f, g] of [[p[i], p[j], p[k]], [p[j], p[i], p[k]], [p[k], p[i], p[j]]]) {
        const v1 = { x: f.x - e.x, y: f.y - e.y }, v2 = { x: g.x - e.x, y: g.y - e.y }, l1 = Math.hypot(v1.x, v1.y), l2 = Math.hypot(v2.x, v2.y);
        if (!l1 || !l2 || (l1 + l2) / 2 < .1 || (l1 + l2) / 2 > .7) continue;
        const ungleich = Math.abs(Math.log(l1 / l2)), schief = Math.abs(v1.x * v2.x + v1.y * v2.y) / (l1 * l2);
        if (ungleich > .35 || schief > .25 || ungleich + schief >= wert) continue;
        wert = ungleich + schief; rechts = v1.x * v2.y - v1.y * v2.x > 0 ? v1 : v2;   // im Uhrzeigersinn: oben rechts vor unten links
      }
    }
  }
  if (!rechts) return null;
  return Math.abs(rechts.x) > Math.abs(rechts.y) ? (rechts.x > 0 ? 0 : 2) : (rechts.y > 0 ? 1 : 3);
}

/**
 * Sucht die vier Marken. drehung: wie das Handy zuletzt gehalten wurde (siehe drehe), gilt, wenn kein QR-Code zu sehen ist.
 * Das Ergebnis trägt .drehung und .ausQr (ob die Drehung diesmal am QR-Code erkannt wurde).
 */
export function findeMarken(quelle, qb, qh, maxKante = 1280, drehung = 0) {
  const f = Math.min(1, maxKante / Math.max(qb, qh)), b = Math.round(qb * f), h = Math.round(qh * f);
  const x = stift(leinwand(b, h)); x.imageSmoothingQuality = 'high'; x.drawImage(quelle, 0, 0, b, h);
  const d = x.getImageData(0, 0, b, h).data, sum = new Uint32Array((b + 1) * (h + 1)), g = new Uint8Array(b * h);
  for (let y = 0, i = 0; y < h; y++) {
    let zeile = 0;
    for (let k = 0; k < b; k++, i++) {
      g[i] = (d[i * 4] * 77 + d[i * 4 + 1] * 150 + d[i * 4 + 2] * 29) >> 8; zeile += g[i];
      sum[(y + 1) * (b + 1) + k + 1] = sum[y * (b + 1) + k + 1] + zeile;
    }
  }
  const r = Math.round(Math.max(b, h) / 14), dunkel = new Uint8Array(b * h);
  for (let y = 0, i = 0; y < h; y++) {
    const o = Math.max(0, y - r), u = Math.min(h, y + r + 1);
    for (let k = 0; k < b; k++, i++) {
      const l = Math.max(0, k - r), e = Math.min(b, k + r + 1);
      const mittel = (sum[u * (b + 1) + e] - sum[o * (b + 1) + e] - sum[u * (b + 1) + l] + sum[o * (b + 1) + l]) / ((u - o) * (e - l));
      dunkel[i] = g[i] < mittel * .86 ? 1 : 0;
    }
  }
  const passt = l => {
    const ganz = l[0] + l[1] + l[2] + l[3] + l[4], m = ganz / 7;
    return m >= 1.1 && Math.abs(l[2] - 3 * m) < 1.5 * m + .7 && [0, 1, 3, 4].every(i => Math.abs(l[i] - m) < .62 * m + .7);
  };
  // Folge dunkel-hell-dunkel-hell-dunkel rund um eine Stelle, längs einer Zeile (schritt 1) oder Spalte (schritt b)
  const miss = (px, py, quer) => {
    const schritt = quer ? 1 : b, weit = quer ? b : h, ort = quer ? px : py, i0 = py * b + px;
    if (!dunkel[i0]) return null;
    const lauf = (von, richtung, art) => { let k = von; while (ort + k * richtung >= 0 && ort + k * richtung < weit && dunkel[i0 + k * richtung * schritt] === art) k++; return k; };
    const a1 = lauf(1, -1, 1), a2 = lauf(a1, -1, 0), a3 = lauf(a2, -1, 1), c1 = lauf(1, 1, 1), c2 = lauf(c1, 1, 0), c3 = lauf(c2, 1, 1);
    const l = [a3 - a2, a2 - a1, a1 + c1 - 1, c2 - c1, c3 - c2];
    return passt(l) ? { mitte: ort + (c1 - a1) / 2, ganz: l[0] + l[1] + l[2] + l[3] + l[4] } : null;
  };
  const funde = [];
  for (let y = 1; y < h - 1; y += 2) {
    const l = [0, 0, 0, 0, 0]; let art = 0, n = 0;
    for (let k = 0; k <= b; k++) {
      const w = k < b ? dunkel[y * b + k] : 1 - art;
      if (w === art) { n++; continue; }
      l.shift(); l.push(n); n = 1;
      const ende = art === 1; art = w;
      if (!ende || !passt(l)) continue;
      const cx = Math.round(k - l[4] - l[3] - l[2] / 2 - .5);
      const s1 = miss(cx, y, false); if (!s1) continue;
      const q1 = miss(cx, Math.round(s1.mitte), true); if (!q1) continue;
      const s2 = miss(Math.round(q1.mitte), Math.round(s1.mitte), false); if (!s2) continue;
      const px = q1.mitte + .5, py = s2.mitte + .5;
      const alt = funde.find(q => Math.abs(q.x - px) < q1.ganz * .3 && Math.abs(q.y - py) < s2.ganz * .3);
      if (alt) { alt.x += (px - alt.x) / ++alt.n; alt.y += (py - alt.y) / alt.n; alt.hoch = Math.max(alt.hoch, s2.ganz); }
      else if (funde.length < 60) funde.push({ x: px, y: py, hoch: s2.ganz, n: 1 });
    }
  }
  // Der QR-Code in der Mitte hat ähnliche, aber viel kleinere Muster
  let gut = funde.filter(q => q.n >= 2);
  const gross = Math.max(0, ...gut.map(q => q.hoch));
  gut = gut.filter(q => q.hoch > gross * .38).sort((a, c) => c.n - a.n).slice(0, 10);
  if (gut.length < 4) return null;
  let best = null, wert = 0;
  for (let i = 0; i < gut.length; i++) for (let j = i + 1; j < gut.length; j++) for (let k = j + 1; k < gut.length; k++) for (let m = k + 1; m < gut.length; m++) {
    const e = ordne([gut[i], gut[j], gut[k], gut[m]]), fl = flaecheVon(e);
    if (fl > wert) { wert = fl; best = e; }
  }
  if (wert < b * h * .015) return null;
  const qr = qrDrehung(funde.filter(q => q.n >= 2 && q.hoch <= gross * .38), best, b, h), k = qr ?? drehung;
  best = drehe(best, k);
  const m = matrix(best.map(q => ({ x: q.x / b, y: q.y / h }))), { a, b: c, s } = MARKEN;
  const u = a / (1 - 2 * a), v = c / (1 - 2 * c), halb = s / 2 / (1 - 2 * c);
  // Passt die Größe der Marken zu ihrem Abstand? Buchstaben können zufällig dasselbe Muster zeigen, sind dafür aber viel zu klein.
  for (const [i, [x, y]] of [[0, 0], [1, 0], [1, 1], [0, 1]].entries()) {
    const o = punkt(m, x, y - halb), z = punkt(m, x, y + halb), soll = Math.hypot((o.x - z.x) * b, (o.y - z.y) * h);
    if (!(best[i].hoch > soll / 1.7 && best[i].hoch < soll * 1.7)) return null;
  }
  return Object.assign([punkt(m, -u, -v), punkt(m, 1 + u, -v), punkt(m, 1 + u, 1 + v), punkt(m, -u, 1 + v)], { drehung: k, ausQr: qr != null });
}
