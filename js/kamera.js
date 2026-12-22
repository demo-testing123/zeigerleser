// Stellt die Handykamera passend ein, soweit Browser und Gerät das erlauben: dauernder Autofokus und Heranzoomen.
// Zoom lohnt sich, weil der Sensor meist mehr Pixel hat als das Videobild. Ist der Bildschirm klein im Bild, wird Schrift erst so lesbar.
// Chrome gibt den Zoom nur frei, wenn ihn die Seite beim Kamerastart mit { zoom: true } anfordert.

const RAND = .46, LOHNT = 1.25, HOECHSTENS = 3;
/** Ein Druck auf + oder − */
export const ZOOMSTUFE = 1.25;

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
    this.erledigt = !this.grenzen; this.seit = -1e9; this.auto = false; this.hand = false;
    if (this.scharf) this.setze();
  }
  // Immer alles zusammen: Ein neuer Aufruf ersetzt die Einstellungen des vorigen
  async setze(zoom = this.zoom) {
    this.zoom = zoom;
    try { await this.spur.applyConstraints({ advanced: [{ ...(this.scharf && { focusMode: 'continuous' }), ...(this.grenzen && { zoom }) }] }); } catch (e) { console.warn('Kamera lässt sich nicht einstellen:', e); }
  }
  /** Für die Anzeige: null, wenn sich nicht zoomen lässt. */
  info() { return this.grenzen && { ...this.grenzen, jetzt: this.zoom }; }
  /** Einmal je Einrichtung, sobald die Marken gefunden sind. Liefert, ob gezoomt wird: Dann müssen sie neu gesucht werden. */
  passeAn(ecken, t) {
    if (this.erledigt) return false;
    this.erledigt = true;
    const z = zoomZiel(ecken, this.grenzen, this.zoom, this.start);
    if (!z) return false;
    this.seit = t; this.auto = true; this.setze(z); return true;
  }
  /** Von Hand gezoomt: Die Automatik hält sich dann heraus. Liefert neu durch alt, 1 heißt unverändert. */
  vonHand(ziel, t) {
    if (!this.grenzen || !Number.isFinite(ziel)) return 1;
    const alt = this.zoom, neu = Math.round(Math.max(this.grenzen.min, Math.min(this.grenzen.max, ziel)) * 100) / 100;
    this.erledigt = this.hand = true; this.auto = false;
    if (Math.abs(neu - alt) < .01) return 1;
    this.seit = t; this.setze(neu); return neu / alt;
  }
  /** Das Bild springt beim Zoomen noch. */
  stelltEin(t) { return t - this.seit < 700; }
  /** Marken nach dem automatischen Zoomen nicht mehr gefunden: lieber zurück. */
  verfehlt(t) { if (this.auto && this.zoom !== this.start && t - this.seit > 4000 && this.seit > 0) { this.seit = -1e9; this.auto = false; this.setze(this.start); } }
  getroffen() { this.seit = -1e9; }
  /** Vor einer neuen Einrichtung wieder alles zeigen. Was jemand von Hand eingestellt hat, bleibt. Liefert neu durch alt. */
  zurueck() {
    this.seit = -1e9; this.auto = false;
    if (this.hand || !this.grenzen) return 1;
    this.erledigt = false;
    const k = this.start / this.zoom;
    if (k !== 1) this.setze(this.start);
    return k;
  }
}
