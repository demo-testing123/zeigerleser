// Die Hand wackelt, der Autofokus sucht: Von den Kamerabildern der letzten Sekunde sind einige viel schärfer als andere.
// Hebt die schärfsten auf, solange die Maus ruht. Gelesen wird dann das beste statt eines zufälligen.
import { leinwand, stift, matrix, punkt } from './bild.js';

const ANZAHL = 4, ALTER = 1200, GROESSTE = 2560, PB = 640, PH = 270;

/** Viel unschärfer als die Aufnahmen, die zuletzt gut gelesen wurden? gute: deren Schärfewerte (aus messe). */
export function zuUnscharf(s, gute, anteil = .45) {
  if (gute.length < 3) return false;
  const mitte = [...gute].sort((a, b) => a - b)[Math.floor(gute.length / 2)];
  return s < mitte * anteil;
}

export class Schaerfste {
  constructor() { this.liste = []; this.frei = []; this.neu = null; this.probe = stift(leinwand(PB, PH)); }
  vergiss() { this.gibZurueck(this.liste.splice(0)); }
  /** Leinwände wieder verwenden, sonst läuft der Speicher am Handy voll. */
  gibZurueck(bilder) { for (const s of bilder.splice(0)) if (this.frei.length < ANZAHL + 1) this.frei.push(s.bild); }
  beste(t) { return Math.max(0, ...this.liste.filter(s => t - s.t < ALTER).map(s => s.s)); }

  /** Vor der Zeigersuche. feld: Teil des Bildschirms, der gebraucht wird; ort: wo die Schärfe gemessen wird (beides 0..1). */
  fange(quelle, qb, qh, ecken, feld, ort, t) {
    this.gibZurueck(this.liste.filter(s => t - s.t >= ALTER)); this.liste = this.liste.filter(s => t - s.t < ALTER);
    const m = matrix(ecken), s = this.messe(quelle, qb, qh, punkt(m, ort.u, ort.v));
    if (this.liste.length >= ANZAHL && s <= this.liste.at(-1).s) { if (this.neu) this.gibZurueck([this.neu]); this.neu = null; return; }
    const p = [punkt(m, feld.u0, feld.v0), punkt(m, feld.u1, feld.v0), punkt(m, feld.u1, feld.v1), punkt(m, feld.u0, feld.v1)], xs = p.map(q => q.x * qb), ys = p.map(q => q.y * qh);
    const x0 = Math.max(0, Math.floor(Math.min(...xs)) - 2), y0 = Math.max(0, Math.floor(Math.min(...ys)) - 2), w = Math.min(qb, Math.ceil(Math.max(...xs)) + 2) - x0, h = Math.min(qh, Math.ceil(Math.max(...ys)) + 2) - y0;
    if (w < 32 || h < 32) return;
    const f = Math.min(1, GROESSTE / Math.max(w, h)), bild = this.neu?.bild ?? this.frei.pop() ?? leinwand(1, 1), zb = Math.round(w * f), zh = Math.round(h * f);
    if (bild.width !== zb || bild.height !== zh) { bild.width = zb; bild.height = zh; }
    bild.getContext('2d').drawImage(quelle, x0, y0, w, h, 0, 0, zb, zh);
    // Die Ecken so umgerechnet, als wäre der Zuschnitt das ganze Kamerabild
    this.neu = { bild, s, t, feld, fuer: ecken, ecken: ecken.map(e => ({ x: (e.x * qb - x0) / w, y: (e.y * qh - y0) / h })) };
  }
  /** Danach, mit der Stelle, die der Finder auf demselben Bild gefunden hat. */
  behalte(pos) {
    if (!this.neu) return;
    this.liste.push({ ...this.neu, pos: { x: pos.x, y: pos.y, versatz: { ...pos.versatz } } }); this.neu = null;
    this.liste.sort((a, b) => b.s - a.s); this.gibZurueck(this.liste.splice(ANZAHL));
  }
  /** Gibt die passenden Aufnahmen heraus, die schärfste zuerst. Danach gibZurueck() rufen. */
  nimm(ecken, r, pos, t) {
    const passt = s => t - s.t < ALTER && s.fuer === ecken && Math.abs((s.pos.x ?? -9) - (pos?.x ?? -9)) < .012 && Math.abs((s.pos.y ?? -9) - (pos?.y ?? -9)) < .02
      && r.u0 >= s.feld.u0 - .001 && r.u1 <= s.feld.u1 + .001 && r.v0 >= s.feld.v0 - .001 && r.v1 <= s.feld.v1 + .001;
    const gut = this.liste.filter(passt); this.vergissAusser(gut);
    return gut;
  }
  vergissAusser(gut) { this.gibZurueck(this.liste.filter(s => !gut.includes(s))); this.liste = []; }

  /** Kantenstärke in voller Auflösung rund um die Stelle. Nur im Vergleich untereinander aussagekräftig. */
  messe(quelle, qb, qh, p) {
    const b = Math.min(PB, qb), h = Math.min(PH, qh), x = Math.round(Math.max(0, Math.min(qb - b, p.x * qb - b / 2))), y = Math.round(Math.max(0, Math.min(qh - h, p.y * qh - h / 2)));
    this.probe.drawImage(quelle, x, y, b, h, 0, 0, b, h);
    const d = this.probe.getImageData(0, 0, b, h).data, z = b * 4; let s = 0;
    for (let j = 1; j < h - 1; j += 2) for (let i = j * z + 5, e = i + (b - 2) * 4; i < e; i += 4) { const l = 4 * d[i] - d[i - 4] - d[i + 4] - d[i - z] - d[i + z]; s += l * l; }
    return s / (b * h / 2);
  }
}
