// Macht lesbar, was unter dem Mauszeiger steht: Merkt sich Aufnahmen, auf denen er woanders war,
// und setzt die verdeckte Stelle daraus ein. Passt der Rand nicht zusammen, bleibt alles, wie es ist.
import { leinwand, stift, entzerre } from './bild.js';

const FERN = .08;              // so weit (in Bildschirmbreiten) muss der Zeiger auf der alten Aufnahme weg sein
const ANZAHL = 4, GROESSTE = 2048;

export class Zeigerfrei {
  constructor() { this.liste = []; this.frei = []; this.neu = null; this.zuletzt = -1e9; }
  /** Nach einem Seitenwechsel oder neuen Ecken passen die alten Aufnahmen nicht mehr. */
  vergiss() { this.frei.push(...this.liste.splice(0).map(s => s.bild)); this.zuletzt = -1e9; }

  /** Vor der Zeigersuche, damit Aufnahme und gefundene Stelle aus demselben Kamerabild stammen. */
  fange(quelle, qb, qh, t, ruht) {
    if (t - this.zuletzt < (ruht ? 1000 : 250)) return;
    const f = Math.min(1, GROESSTE / Math.max(qb, qh)), b = Math.round(qb * f), h = Math.round(qh * f);
    let bild = this.neu ?? this.frei.pop();
    if (!bild || bild.width !== b || bild.height !== h) bild = leinwand(b, h);
    bild.getContext('2d').drawImage(quelle, 0, 0, b, h);
    this.neu = bild;
  }
  /** Danach: behält die Aufnahme mit der gefundenen Stelle. pos: { x, y, versatz } wie vom Finder. */
  behalte(ecken, pos, t, ruht) {
    if (!this.neu) return;
    if (this.liste[0] && this.liste[0].ecken !== ecken) this.vergiss();
    const jung = this.liste.at(-1);
    let weg = -1;
    if (jung && nah(jung, pos)) weg = ruht || !jung.ruht ? this.liste.length - 1 : -2;       // eine ruhende Aufnahme nicht durch eine bewegte ersetzen
    else if (this.liste.length >= ANZAHL) weg = Math.max(0, this.liste.findIndex(s => !s.ruht));
    if (weg === -2) return;
    if (weg >= 0) this.frei.push(this.liste.splice(weg, 1)[0].bild);
    this.liste.push({ bild: this.neu, ecken, ruht, x: pos.x, y: pos.y, vx: pos.versatz.x, vy: pos.versatz.y });
    this.neu = null; this.zuletzt = t;
  }

  /** Setzt im Ausschnitt c (Feld r) die Stelle unter dem Zeiger ein. Liefert, ob es geklappt hat. */
  raeume(c, r, ecken, pos, form, gross = false) {
    const hb = gross ? .06 : .03, hh = hb * 1.9, { x: vx, y: vy } = pos.versatz;
    for (const s of [...this.liste.filter(s => !s.ruht), ...this.liste.filter(s => s.ruht)].reverse()) {     // ruhende zuerst, sie sind am verlässlichsten
      if (s.ecken !== ecken || nah(s, pos)) continue;
      const u0 = Math.max(r.u0, pos.x + vx - hb), u1 = Math.min(r.u1, pos.x + vx + hb), v0 = Math.max(r.v0, pos.y + vy - hh), v1 = Math.min(r.v1, pos.y + vy + hh);
      if (u1 - u0 < .01 || v1 - v0 < .01) return false;
      const x0 = Math.round((u0 - r.u0) / (r.u1 - r.u0) * c.width), x1 = Math.round((u1 - r.u0) / (r.u1 - r.u0) * c.width);
      const y0 = Math.round((v0 - r.v0) / (r.v1 - r.v0) * c.height), y1 = Math.round((v1 - r.v0) / (r.v1 - r.v0) * c.height);
      const dx = s.vx - vx, dy = s.vy - vy, b = x1 - x0, h = y1 - y0, k = leinwand(b, h), kx = stift(k);
      kx.imageSmoothingQuality = 'high';
      kx.drawImage(entzerre(s.bild, s.bild.width, s.bild.height, ecken, { u0: u0 + dx, u1: u1 + dx, v0: v0 + dy, v1: v1 + dy }, 1600, form), 0, 0, b, h);
      if (setzeEin(c, kx.getImageData(0, 0, b, h), x0, y0)) return true;
    }
    return false;
  }
}

const nah = (a, b) => Math.abs(a.x - b.x) < FERN && Math.abs(a.y - b.y) < FERN * 1.7;

/** Der Rand ringsum zeigt, ob Lage und Inhalt stimmen; seine mittlere Abweichung gleicht die Belichtung aus. */
function setzeEin(c, alt, x0, y0) {
  const { width: b, height: h } = alt, x = stift(c), neu = x.getImageData(x0, y0, b, h), n = neu.data, a = alt.data;
  const rb = Math.max(2, b * .16), rh = Math.max(2, h * .16), ring = [];
  for (let y = 0, i = 0; y < h; y++) for (let q = 0; q < b; q++, i += 4) if (q < rb || q >= b - rb || y < rh || y >= h - rh) ring.push(i);
  let licht = 0, ab = 0;
  for (const i of ring) licht += n[i + 1] - a[i + 1];
  licht /= ring.length;
  for (const i of ring) ab += Math.abs(n[i + 1] - a[i + 1] - licht);
  if (ab / ring.length > 14) return false;
  for (let i = 0; i < n.length; i += 4) for (let k = 0; k < 3; k++) n[i + k] = a[i + k] + licht;
  x.putImageData(neu, x0, y0);
  return true;
}
