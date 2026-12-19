// Stellt die Handykamera passend ein, soweit Browser und Gerät das erlauben: dauernder Autofokus und Heranzoomen.
// Zoom lohnt sich, weil der Sensor meist mehr Pixel hat als das Videobild. Ist der Bildschirm klein im Bild, wird Schrift erst so lesbar.

const RAND = .46, LOHNT = 1.25, HOECHSTENS = 3;

/** Wie weit heranzoomen, damit der Bildschirm das Bild füllt und ganz sichtbar bleibt? null: lohnt sich nicht. */
export function zoomZiel(ecken, { min, max }, jetzt, start = jetzt) {
  const weit = Math.max(...ecken.flatMap(p => [Math.abs(p.x - .5), Math.abs(p.y - .5)]));
  const ziel = Math.max(min, Math.min(max, start * HOECHSTENS, jetzt * RAND / weit));
  return ziel >= jetzt * LOHNT ? ziel : null;
}

export class Kamera {
  constructor(spur) {
    const kann = spur.getCapabilities?.() ?? {}, z = kann.zoom;
    this.spur = spur; this.scharf = !!kann.focusMode?.includes('continuous');
    this.grenzen = z && z.max > z.min ? { min: z.min, max: z.max } : null;
    this.start = this.zoom = spur.getSettings?.().zoom ?? z?.min ?? 1;
    this.erledigt = !this.grenzen; this.seit = -1e9;
    if (this.scharf) this.setze();
  }
  // Immer alles zusammen: Ein neuer Aufruf ersetzt die Einstellungen des vorigen
  async setze(zoom = this.zoom) {
    this.zoom = zoom;
    try { await this.spur.applyConstraints({ advanced: [{ ...(this.scharf && { focusMode: 'continuous' }), ...(this.grenzen && { zoom }) }] }); } catch (e) { console.warn('Kamera lässt sich nicht einstellen:', e); }
  }
  /** Einmal je Einrichtung, sobald die Marken gefunden sind. Liefert, ob gezoomt wird: Dann müssen sie neu gesucht werden. */
  passeAn(ecken, t) {
    if (this.erledigt) return false;
    this.erledigt = true;
    const z = zoomZiel(ecken, this.grenzen, this.zoom, this.start);
    if (!z) return false;
    this.seit = t; this.setze(z); return true;
  }
  /** Das Bild springt beim Zoomen noch. */
  stelltEin(t) { return t - this.seit < 700; }
  /** Marken nach dem Zoomen nicht mehr gefunden: lieber zurück. */
  verfehlt(t) { if (this.zoom !== this.start && t - this.seit > 4000 && this.seit > 0) { this.seit = -1e9; this.setze(this.start); } }
  getroffen() { this.seit = -1e9; }
  /** Vor einer neuen Einrichtung wieder alles zeigen. */
  zurueck() { this.erledigt = !this.grenzen; this.seit = -1e9; if (this.zoom !== this.start) this.setze(this.start); }
}
