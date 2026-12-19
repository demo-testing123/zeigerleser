// Reine Rechenhilfen für die Texterkennung, von der Seite und vom Hintergrundprozess gemeinsam genutzt.

/** Gelesene Felder { x0, y0, x1, y1, text, guete } zu Zeilen zusammensetzen: Was auf gleicher Höhe steht, gehört in eine Zeile. */
export function zusammen(felder, hoehe) {
  const zeilen = [];
  for (const f of felder.filter(f => f.text && f.guete > .5).sort((a, c) => a.y0 + a.y1 - c.y0 - c.y1)) {
    const z = zeilen.at(-1), m = (f.y0 + f.y1) / 2;
    if (z && Math.abs(m - (z[0].y0 + z[0].y1) / 2) < (z[0].y1 - z[0].y0) * .35) z.push(f); else zeilen.push([f]);
  }
  let summe = 0, n = 0;
  for (const f of felder) if (f.text) { summe += f.guete * f.text.length; n += f.text.length; }
  const orte = zeilen.map(z => ({ y: (z[0].y0 + z[0].y1) / 2 / hoehe, h: (z[0].y1 - z[0].y0) / hoehe, text: z.sort((a, c) => a.x0 - c.x0).map(f => f.text).join(' ') }));
  return { zeilen: orte, text: orte.map(z => z.text).join('\n'), guete: n ? Math.round(summe / n * 100) : 0 };
}

/** Felder so auf n Prozesse verteilen, dass alle etwa gleich lange rechnen. Der Aufwand wächst mit der Breite der Zeile. */
export function verteileFelder(felder, n) {
  const teile = Array.from({ length: n }, () => ({ last: 0, felder: [] }));
  for (const f of felder.map(f => ({ f, last: (f.x1 - f.x0) / (f.y1 - f.y0) + 2 })).sort((a, b) => b.last - a.last)) {
    const t = teile.reduce((a, b) => b.last < a.last ? b : a); t.felder.push(f.f); t.last += f.last;
  }
  return teile.map(t => t.felder);
}
