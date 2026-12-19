// Texterkennung auf dem Gerät (Tesseract, Deutsch und Englisch). Das Bild verlässt das Gerät dafür nicht.
const ORT = 'https://cdn.jsdelivr.net/npm/tesseract.js@7.0.0/dist/tesseract.esm.min.js';
let arbeiter = null;

export function bereite(fortschritt = () => {}) {
  arbeiter ??= (async () => {
    const modul = await import(ORT);
    const { createWorker } = modul.default ?? modul;
    return createWorker(['deu', 'eng'], 1, { logger: m => fortschritt(m.status, m.progress ?? 0) });
  })().catch(e => { arbeiter = null; throw e; });
  return arbeiter;
}

export async function lies(canvas, ganz = false) {
  const w = await bereite();
  await w.setParameters({ tessedit_pageseg_mode: ganz ? '3' : '6', preserve_interword_spaces: '0' });
  const { data } = await w.recognize(canvas);
  return { text: saeubere(data.text), guete: Math.round(data.confidence) };
}

export function saeubere(text) {
  return text.split('\n').map(z => z.replace(/\s+/g, ' ').trim())
    .filter(z => (z.match(/[\p{L}\p{N}]/gu) ?? []).length >= 2 || /^[A-Da-d1-9][).]?$/.test(z))
    .join('\n').trim();
}

const FRAGEWORT = /^(?:[\p{N}]+[.):]?\s*|(?:frage|aufgabe|question|task)\s*[\p{N}]*[.:)]?\s*)?(wer|was|wann|wo|wohin|woher|warum|wieso|weshalb|wie|wieviele?|welche[rsnm]?|wozu|womit|wodurch|nenne|erkläre|beschreibe|berechne|bestimme|löse|begründe|vergleiche|ordne|ergänze|übersetze|who|what|when|where|why|how|which|explain|describe|calculate|name|solve|translate)\b/iu;

/** Steckt im Text eine Frage oder Aufgabe? */
export function enthaeltFrage(text) {
  return text.split('\n').some(z => /\p{L}{2,}.*\?/u.test(z) || FRAGEWORT.test(z.trim()));
}

/** 0..1, wie sehr sich zwei Texte im Wortbestand gleichen. */
export function aehnlich(a, b) {
  const menge = t => new Set((t.toLowerCase().match(/[\p{L}\p{N}]{2,}/gu) ?? []));
  const x = menge(a), y = menge(b);
  if (!x.size || !y.size) return 0;
  let gleich = 0;
  for (const w of x) if (y.has(w)) gleich++;
  return gleich / (x.size + y.size - gleich);
}

/** Wörter am linken und rechten Rand der Einrichtungsseite, jede Zeile kleiner als die davor. */
export const SCHRIFTPROBE = {
  px: [28, 20, 15],
  links: { u0: .03, u1: .28, v0: .36, v1: .64, worte: ['Regenbogen', 'Fahrradkette', 'Kieselstein'] },
  rechts: { u0: .74, u1: .97, v0: .36, v1: .64, worte: ['Leuchtturm', 'Wanderschuh', 'Morgenkaffee'] },
};
const NICHTS = 99;
/** Kleinste Schriftgröße, die im gelesenen Text wiederzufinden ist (99 = keine). */
export function kleinsteSchrift(text, worte) {
  const gelesen = text.toLowerCase().match(/\p{L}{4,}/gu) ?? [];
  return worte.reduce((k, w, i) => gelesen.some(g => abweichung(g, w.toLowerCase()) <= 1) ? Math.min(k, SCHRIFTPROBE.px[i]) : k, NICHTS);
}
function abweichung(a, b) {
  let vor = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const z = [i];
    for (let j = 1; j <= b.length; j++) z[j] = Math.min(z[j - 1] + 1, vor[j] + 1, vor[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    vor = z;
  }
  return vor[b.length];
}
/** Ergebnis der Einrichtung in Worten. */
export function einrichtungsText({ links, rechts }) {
  const schlecht = [links > 20 && 'linke', rechts > 20 && 'rechte'].filter(Boolean);
  if (schlecht.length === 2) return 'Die Schrift ist noch nicht lesbar. Stell das Handy näher heran oder weniger schräg.';
  if (schlecht.length) return `Die ${schlecht[0]} Seite ist schlecht lesbar. Stell das Handy näher heran oder weniger schräg.`;
  return `Fertig. ${Math.max(links, rechts) <= 15 ? 'Auch kleine Schrift ist lesbar.' : 'Normale Schrift ist lesbar, sehr kleine nicht überall.'} Schließ jetzt die Einrichtung am Laptop und lass das Handy so stehen.`;
}
