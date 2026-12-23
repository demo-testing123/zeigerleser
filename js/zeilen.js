// Reine Rechenhilfen für die Texterkennung, von der Seite und vom Hintergrundprozess gemeinsam genutzt.

/** Steigung der Zeilen am Ort x, y (Anteile der Bildbreite). */
const steigung = (n, x, y) => Math.max(-.6, Math.min(.6, n.a + n.b * (x - .5) + n.c * y));
/** Wie schräg laufen die Zeilen im Bild? Von schräg gefilmt ist das nicht überall gleich: Die Steigung hängt linear vom Ort ab.
 *  felder: { x, y, w, lang, hoch } mit Mitte, Winkel, Länge und Dicke in Bildpunkten. Lange Zeilen zählen mehr, Ausreißer kaum. */
export function neigungAus(felder, breite, hoehe) {
  const p = felder.filter(f => f.lang > 3 * f.hoch).map(f => ({ X: f.x / breite - .5, Y: f.y / breite, s: Math.tan(f.w), g: (f.lang / breite) ** 2 }));
  if (p.length < 3) return null;
  let l = [0, 0, 0];
  for (let runde = 0; runde < 6; runde++) {
    const m = [[1e-9, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]; let summe = 0;
    for (const q of p) {
      const v = [1, q.X, q.Y], g = q.g / (runde ? 1 + ((q.s - l[0] - l[1] * q.X - l[2] * q.Y) / .015) ** 2 : 1); summe += g;
      for (let i = 0; i < 3; i++) { for (let j = 0; j < 3; j++) m[i][j] += g * v[i] * v[j]; m[i][3] += g * v[i] * q.s; }
    }
    m[1][1] += summe * .003; m[2][2] += summe * .003;                   // wenige Zeilen: lieber überall gleich schräg
    for (let i = 0; i < 3; i++) for (let k = 0; k < 3; k++) if (k !== i) { const f = m[k][i] / m[i][i]; for (let j = i; j < 4; j++) m[k][j] -= f * m[i][j]; }
    l = m.map((z, i) => z[3] / z[i]);
  }
  return { a: l[0], b: l[1], c: l[2], form: breite / hoehe };
}
/** Winkel der Zeilen am Ort x, y (Bildpunkte) */
export const winkelBei = (n, x, y, breite) => Math.atan(steigung(n, x / breite, y / breite));
/** Auf welcher Höhe trifft die Zeile durch u, v die Bildmitte? So liegt alles aus einer Zeile gleich hoch. u, v und Ergebnis in Anteilen der Bildseiten */
export function hoeheBei(n, u, v) {
  if (!n || u == null || v == null) return v;
  const dx = (.5 - u) / 4; let y = v / n.form;
  for (let i = 0, x = u; i < 4; i++, x += dx) y += dx * steigung(n, x + dx / 2, y + dx / 2 * steigung(n, x, y));
  return y * n.form;
}

/** Gelesene Felder { x0, y0, x1, y1, text, guete } zu Zeilen zusammensetzen: Was auf gleicher Höhe steht, gehört in eine Zeile.
 *  Liegt der Bildschirm schräg im Bild, zählt die Höhe entlang der Zeilen. Dann ist auch `neigung` dabei. */
export function zusammen(felder, hoehe, breite = 0) {
  const neigung = breite && felder.some(f => f.dreh) ? neigungAus(felder, breite, hoehe) : null, zeilen = [];
  const alle = felder.filter(f => f.text && f.guete > .5).map(f => ({ ...f, m: neigung ? hoeheBei(neigung, f.x / breite, f.y / hoehe) * hoehe : (f.y0 + f.y1) / 2, d: f.dreh ? f.hoch : f.y1 - f.y0 }));
  for (const f of alle.sort((a, c) => a.m - c.m)) {
    const z = zeilen.at(-1);
    if (z && Math.abs(f.m - z[0].m) < z[0].d * .35) z.push(f); else zeilen.push([f]);
  }
  let summe = 0, n = 0;
  for (const f of felder) if (f.text) { summe += f.guete * f.text.length; n += f.text.length; }
  const orte = zeilen.map(z => ({ y: z[0].m / hoehe, h: z[0].d / hoehe, text: z.sort((a, c) => a.x0 - c.x0).map(f => f.text).join(' ') }));
  return { zeilen: orte, text: orte.map(z => z.text).join('\n'), guete: n ? Math.round(summe / n * 100) : 0, neigung };
}

/** Felder so auf n Prozesse verteilen, dass alle etwa gleich lange rechnen. Der Aufwand wächst mit der Breite der Zeile. */
export function verteileFelder(felder, n) {
  const teile = Array.from({ length: n }, () => ({ last: 0, felder: [] }));
  for (const f of felder.map(f => ({ f, last: (f.dreh ? f.lang / f.hoch : (f.x1 - f.x0) / (f.y1 - f.y0)) + 2 })).sort((a, b) => b.last - a.last)) {
    const t = teile.reduce((a, b) => b.last < a.last ? b : a); t.felder.push(f.f); t.last += f.last;
  }
  return teile.map(t => t.felder);
}
