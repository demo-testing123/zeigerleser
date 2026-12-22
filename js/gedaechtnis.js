// Gedächtnis je Frage: Steht eine nummerierte Frage („Frage 6“) wieder im Bild, kommt die gemerkte Antwort ohne neue
// KI-Anfrage. Zeigt die Seite später die richtigen Lösungen (Auswertung), vergleicht es sie mit den gemerkten Antworten.
import { aehnlich } from './lesen.js';

const NR = /\bFrage\s*(\d{1,3})\b/gi;
// Was bei jeder Frage gleich dasteht, etwa im Infokasten von Moodle: zählt nicht für den Vergleich
const RAHMEN = /bisher nicht beantwortet|nicht beantwortet|beantwortet|erreichbare punkte:?\s*[\d,.]*|punkte:?\s*[\d,.]*|frage markieren|erreichbare|markieren/gi;
const kern = t => t.replace(RAHMEN, ' ');
const genug = t => (t.match(/\p{L}{3,}/gu) ?? []).length >= 4;           // sonst abgeschnitten

/** Fragen mit Nummer im erkannten Text, je mit ihrem Text bis zur nächsten Nummer (ohne Infokasten). */
export function nummerierte(text = '') {
  const t = [...text.matchAll(NR)];
  return t.map((m, i) => ({ nr: Number(m[1]), block: kern(text.slice(m.index + m[0].length, t[i + 1]?.index ?? text.length)) }));
}

/** „Frage 3: b ✓“ → { nr: 3, antwort: 'b', loesung: false }. Haken, „(angekreuzt …)“ und offene „?“-Zeilen fallen weg. */
export function antwortZeilen(antwort = '') {
  const aus = [];
  for (const z of antwort.split('\n')) {
    const m = z.match(/^\s*Frage\s*(\d{1,3})\s*:\s*(.+?)\s*$/i);
    if (!m) continue;
    const rein = m[2].replace(/\(Lösung\)|\(angekreuzt[^)]*\)|✓/gi, '').trim();
    if (rein && !rein.startsWith('?')) aus.push({ nr: Number(m[1]), antwort: rein, loesung: /\(Lösung\)/i.test(m[2]) });
  }
  return aus;
}

/** Zum Vergleichen: die Buchstaben als Menge, sonst der Text ohne Satzzeichen. */
const kurzform = a => {
  const b = a.toLowerCase().replace(/\?/g, '').match(/\b[a-h]\b/g);
  return b ? [...new Set(b)].sort().join(',') : a.toLowerCase().replace(/[^\p{L}\p{N},.]/gu, '');
};

export class Gedaechtnis {
  constructor(max = 300) { this.max = max; this.liste = []; this.richtig = 0; this.verglichen = 0; }
  finde(nr, block, art) { return this.liste.find(m => m.nr === nr && m.art === art && aehnlich(m.block, block) >= .5); }

  /** Nach einer KI-Antwort. Gibt einen Satz zum Abgleich zurück, wenn diesmal Lösungen zu sehen waren, sonst ''. */
  merke(text, antwort, von, art = 'kurz') {
    if (!text) return '';
    const bloecke = new Map(nummerierte(text).filter(f => genug(f.block)).map(f => [f.nr, f.block]));
    let neu = 0;
    for (const z of antwortZeilen(antwort)) {
      const block = bloecke.get(z.nr);
      if (!block) continue;
      const alt = this.finde(z.nr, block, art);
      if (alt && z.loesung && !alt.loesung) { this.verglichen++; neu++; if (kurzform(alt.antwort) === kurzform(z.antwort)) this.richtig++; }
      if (alt?.loesung && !z.loesung) continue;                                  // die angezeigte Lösung schlägt jede Vermutung
      if (alt) Object.assign(alt, { antwort: z.antwort, von, loesung: z.loesung, block });
      else this.liste.push({ nr: z.nr, block, art, antwort: z.antwort, von, loesung: z.loesung });
    }
    this.liste.splice(0, Math.max(0, this.liste.length - this.max));
    return neu ? `Abgleich mit den Lösungen: ${this.richtig} von ${this.verglichen} richtig` : '';
  }

  /** Sind alle vollständig sichtbaren, nummerierten Fragen schon beantwortet? Dann die Antwort, sonst null. */
  suche(text, art = 'kurz') {
    const fragen = nummerierte(text ?? '').filter(f => genug(f.block));
    if (!fragen.length) return null;
    const treffer = fragen.map(f => this.finde(f.nr, f.block, art));
    if (treffer.some(t => !t)) return null;
    return { antwort: treffer.map(t => `Frage ${t.nr}: ${t.antwort}${t.loesung ? ' (Lösung)' : ''}`).join('\n'), von: treffer[0].von };
  }
}
