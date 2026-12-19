// Nachgestellter Schreibtisch für den Probelauf und die Prüfseite: ein Monitor mit wanderndem Mauszeiger.
import { leinwand, stift, matrix, punkt, umkehr, MARKEN } from './bild.js';
import { SCHRIFTPROBE } from './lesen.js';

const SB = 1600, SH = 900;
export const SEITEN = [
  { titel: 'Sachkunde-Quiz, Seite 1', bloecke: [
    { x: 110, y: 190, kopf: 'Frage 1', zeilen: ['Welcher Planet ist der Sonne am nächsten?', 'a) Venus    b) Merkur    c) Mars'] },
    { x: 110, y: 420, kopf: 'Frage 2', zeilen: ['Wie viele Beine hat eine Spinne?', 'a) sechs    b) acht    c) zehn'] },
    { x: 110, y: 650, kopf: 'Hinweis', zeilen: ['Das Blaulicht eines Monitors flimmert im Kamerabild.', 'Stelle das Handy deshalb ruhig und fest auf.'] },
  ], halte: [[430, 262], [520, 492], [760, 730]] },
  { titel: 'Sachkunde-Quiz, Seite 2', bloecke: [
    { x: 110, y: 190, kopf: 'Frage 3', zeilen: ['Aus welchen Teilchen besteht ein Atomkern?', 'a) Protonen und Neutronen    b) nur Elektronen'] },
    { x: 110, y: 420, kopf: 'Frage 4', zeilen: ['Warum schwimmt Eis auf dem Wasser?', 'Antworte in einem Satz.'] },
  ], halte: [[610, 268], [480, 470]] },
];

export function zeichneSeite(x, seite, dunkel = false) {
  x.fillStyle = dunkel ? '#1d2126' : '#fbfaf6'; x.fillRect(0, 0, SB, SH);
  x.fillStyle = dunkel ? '#30363d' : '#dfe4e2'; x.fillRect(0, 0, SB, 64);
  x.fillStyle = dunkel ? '#e8e8e8' : '#26302e'; x.font = '600 30px "Segoe UI", Roboto, sans-serif'; x.fillText(seite.titel, 40, 43);
  for (const b of seite.bloecke) {
    x.fillStyle = dunkel ? '#e8e8e8' : '#26302e';
    x.font = '700 34px "Segoe UI", Roboto, sans-serif'; x.fillText(b.kopf, b.x, b.y);
    x.font = '32px "Segoe UI", Roboto, sans-serif';
    b.zeilen.forEach((z, i) => x.fillText(z, b.x, b.y + 54 + i * 50));
  }
}
export function zeichneZeiger(x, zx, zy, g = 1.5, farbe = '#fff') {
  x.save(); x.translate(zx, zy); x.scale(g, g);
  x.beginPath();
  for (const [a, b] of [[0, 0], [0, 17], [4, 13.4], [6.8, 19.6], [9.4, 18.5], [6.7, 12.4], [12, 12.4]]) x.lineTo(a, b);
  x.closePath(); x.fillStyle = farbe; x.strokeStyle = '#000'; x.lineWidth = 1.2; x.fill(); x.stroke();
  x.restore();
}

export class Szene {
  constructor() {
    this.bild = leinwand(1920, 1080); this.x = this.bild.getContext('2d');
    this.schirm = leinwand(SB, SH); this.sx = stift(this.schirm);
    this.lage = [.985, .035, -.03, .975, 190, 60];
    this.zustand = { x: 900, y: 800 }; this.seite = 0; this.start = null;
  }
  /** Wahre Ecken im Bild, nur zum Nachprüfen. */
  get ecken() {
    const [a, b, c, d, e, f] = this.lage;
    return [[0, 0], [SB, 0], [SB, SH], [0, SH]].map(([x, y]) => ({ x: (a * x + c * y + e) / 1920, y: (b * x + d * y + f) / 1080 }));
  }
  /** Spielt die Vorführung: zum nächsten Halt gleiten, verweilen, am Ende umblättern. */
  spiele(t) {
    this.start ??= t;
    const plan = SEITEN.flatMap((s, i) => s.halte.map(h => ({ seite: i, h })));
    const takt = 6500, n = Math.floor((t - this.start) / takt), rest = (t - this.start) % takt;
    const ziel = plan[n % plan.length], vor = n ? plan[(n - 1) % plan.length] : { h: [900, 800], seite: 0 };
    const f = Math.max(0, Math.min(1, (rest - 700) / 1300)), e = f * f * (3 - 2 * f);
    this.seite = ziel.seite;
    this.zustand = { x: vor.h[0] + (ziel.h[0] - vor.h[0]) * e, y: vor.h[1] + (ziel.h[1] - vor.h[1]) * e + Math.sin(f * Math.PI) * 40 };
    this.zeichne();
  }
  zeichne({ zeigerfarbe, dunkel } = {}) {
    zeichneSeite(this.sx, SEITEN[this.seite], dunkel);
    zeichneZeiger(this.sx, this.zustand.x, this.zustand.y, 1.9, zeigerfarbe);
    const x = this.x;
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.fillStyle = '#12312f'; x.fillRect(0, 0, 1920, 1080);
    x.fillStyle = '#4a2f22'; x.fillRect(0, 985, 1920, 95);
    x.fillStyle = '#0a1a19'; x.fillRect(860, 960, 200, 60); x.fillRect(700, 1012, 520, 22);
    x.setTransform(...this.lage);
    x.fillStyle = '#0c0f0f'; x.beginPath(); x.roundRect(-26, -26, SB + 52, SH + 52, 18); x.fill();
    x.drawImage(this.schirm, 0, 0);
    x.setTransform(1, 0, 0, 1, 0, 0);
  }
}

// --- Nachgestellte Seitenkamera: nur für die Prüfseite -------------------------------------------

/** Einrichtungsseite wie in index.html, auf eine Leinwand gezeichnet. */
export function zeichneMarkenseite(x, b, h, { ohne = -1 } = {}) {
  x.fillStyle = '#fff'; x.fillRect(0, 0, b, h);
  const muster = (mx, my, s) => {
    const m = s / 7;
    x.fillStyle = '#000'; x.fillRect(mx - 3.5 * m, my - 3.5 * m, 7 * m, 7 * m);
    x.fillStyle = '#fff'; x.fillRect(mx - 2.5 * m, my - 2.5 * m, 5 * m, 5 * m);
    x.fillStyle = '#000'; x.fillRect(mx - 1.5 * m, my - 1.5 * m, 3 * m, 3 * m);
  };
  const { a, b: c, s } = MARKEN;
  [[a, c], [1 - a, c], [1 - a, 1 - c], [a, 1 - c]].forEach(([u, v], i) => i !== ohne && muster(u * b, v * h, s * h));
  // QR-Code in der Mitte: drei kleine Muster und Pixelsalat
  const g = h * .34, m = g / 33, l = (b - g) / 2, o = h * .3; let z = 5;
  for (let i = 0; i < 33; i++) for (let j = 0; j < 33; j++) { z = (z * 16807) % 2147483647; if (z % 2) { x.fillStyle = '#000'; x.fillRect(l + i * m, o + j * m, m + .5, m + .5); } }
  for (const [i, j] of [[0, 0], [25, 0], [0, 25]]) { x.fillStyle = '#fff'; x.fillRect(l + i * m, o + j * m, 8 * m, 8 * m); muster(l + (i + 3.5) * m, o + (j + 3.5) * m, 7 * m); }
  x.fillStyle = '#10201f';
  for (const seite of ['links', 'rechts']) {
    const f = SCHRIFTPROBE[seite]; let y = f.v0 * h;
    f.worte.forEach((w, i) => { const px = SCHRIFTPROBE.px[i]; x.font = `${px}px "Segoe UI", Roboto, sans-serif`; y += px * 1.9; x.fillText(w, (f.u0 + .01) * b, y); });
  }
}

/** Ecken eines Bildschirms, den eine Kamera um `winkel` Grad seitlich und `hoch` Grad von oben sieht. */
export function schraegeEcken({ winkel = 0, hoch = 0, form = 1.6, fuellung = .85, qb = 1920, qh = 1080 }) {
  const w = winkel * Math.PI / 180, n = hoch * Math.PI / 180, f = .8 * Math.max(qb, qh);
  const raum = [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 0]].map(([i, j]) => {
    const x = i * form / 2, y = j / 2, x1 = x * Math.cos(w), z1 = x * Math.sin(w);
    return [x1, y * Math.cos(n) - z1 * Math.sin(n), y * Math.sin(n) + z1 * Math.cos(n)];
  });
  const sicht = (d, tx, ty) => raum.map(([x, y, z]) => [(x + tx) / (z + d) * f, (y + ty) / (z + d) * f]);
  let d = 20, tx = 0, ty = 0;
  for (let k = 0; k < 200; k++) {
    const p = sicht(d, tx, ty).slice(0, 4), xs = p.map(q => q[0]), ys = p.map(q => q[1]);
    const bb = Math.max(...xs) - Math.min(...xs), hh = Math.max(...ys) - Math.min(...ys);
    d *= 1 + .5 * (Math.max(bb / qb, hh / qh) / fuellung - 1);
    tx -= (Math.max(...xs) + Math.min(...xs)) / 2 * d / f * .7; ty -= (Math.max(...ys) + Math.min(...ys)) / 2 * d / f * .7;
  }
  const p = sicht(d, tx, ty), [a, c, , e] = raum, quer = c.map((q, i) => q - a[i]), runter = e.map((q, i) => q - a[i]);
  const lot = [quer[1] * runter[2] - quer[2] * runter[1], quer[2] * runter[0] - quer[0] * runter[2], quer[0] * runter[1] - quer[1] * runter[0]], blick = [tx, ty, d];
  const mal = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
  return {
    ecken: p.slice(0, 4).map(([x, y]) => ({ x: x / qb + .5, y: y / qh + .5 })),
    winkel: Math.acos(Math.abs(mal(lot, blick)) / Math.sqrt(mal(lot, lot) * mal(blick, blick))) * 180 / Math.PI,
  };
}

/** Filmt eine Leinwand perspektivisch richtig ab, mit Flächenmittelung und etwas Objektivunschärfe. */
export class Film {
  constructor(ecken, qb, qh, sb, sh) {
    Object.assign(this, { qb, qh, sb, sh }); this.bild = leinwand(qb, qh); this.x = stift(this.bild);
    const um = umkehr(matrix(ecken));
    const x0 = Math.max(0, Math.floor(Math.min(...ecken.map(p => p.x)) * qb)), x1 = Math.min(qb, Math.ceil(Math.max(...ecken.map(p => p.x)) * qb));
    const y0 = Math.max(0, Math.floor(Math.min(...ecken.map(p => p.y)) * qh)), y1 = Math.min(qh, Math.ceil(Math.max(...ecken.map(p => p.y)) * qh));
    const feld = Math.max(0, x1 - x0) * Math.max(0, y1 - y0), ort = new Uint32Array(feld), quelle = new Uint32Array(feld * 6);
    let n = 0;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      let innen = true, k = n * 6;
      for (const [dx, dy] of [[.17, .25], [.5, .25], [.83, .25], [.17, .75], [.5, .75], [.83, .75]]) {
        const p = punkt(um, (x + dx) / qb, (y + dy) / qh);
        if (p.x < 0 || p.y < 0 || p.x >= 1 || p.y >= 1) { innen = false; break; }
        quelle[k++] = (Math.floor(p.y * sh) * sb + Math.floor(p.x * sb)) * 4;
      }
      if (innen) ort[n++] = (y * qb + x) * 4;
    }
    this.ort = ort.subarray(0, n); this.quelle = quelle;
    this.ziel = this.x.createImageData(qb, qh);
    for (let i = 0; i < this.ziel.data.length; i += 4) { this.ziel.data[i] = 34; this.ziel.data[i + 1] = 38; this.ziel.data[i + 2] = 40; this.ziel.data[i + 3] = 255; }
  }
  nimm(canvas, { rauschen = 0, unschaerfe = 0 } = {}) {
    const q = stift(canvas).getImageData(0, 0, this.sb, this.sh).data, z = this.ziel.data, { ort, quelle } = this;
    for (let i = 0, k = 0; i < ort.length; i++, k += 6) {
      const o = ort[i], r = rauschen ? (Math.random() - .5) * 2 * rauschen : 0;
      for (let c = 0; c < 3; c++) z[o + c] = (q[quelle[k] + c] + q[quelle[k + 1] + c] + q[quelle[k + 2] + c] + q[quelle[k + 3] + c] + q[quelle[k + 4] + c] + q[quelle[k + 5] + c]) / 6 + r;
    }
    this.x.putImageData(this.ziel, 0, 0);
    if (unschaerfe) { this.x.filter = `blur(${unschaerfe}px)`; this.x.drawImage(this.bild, 0, 0); this.x.filter = 'none'; }
    return this.bild;
  }
}
