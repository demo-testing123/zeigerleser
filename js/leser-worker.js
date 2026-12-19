// Texterkennung PP-OCR (PaddlePaddle, Apache-2.0) in einem eigenen Hintergrundprozess, gerechnet mit ONNX Runtime Web.
// Ein kleines Netz findet die Textzeilen, ein zweites liest jede Zeile. Das Bild verlässt das Gerät dafür nicht.
const ORT = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/';
const HF = 'https://huggingface.co/PaddlePaddle/';
const DATEIEN = {
  finden: { url: HF + 'PP-OCRv6_tiny_det_onnx/resolve/2ba1506c0380b8f0b03dd142459aac66d4421f6c/inference.onnx', sha: '193bab7a04fca699a6c82e6abb5b81bdb28177f0abd4062552b04908dafb19f8', bytes: 1780590 },
  lesen: { url: HF + 'latin_PP-OCRv5_mobile_rec_onnx/resolve/89d3a50e2c27e2e7cceeab0e944c25c807d5db4f/inference.onnx', sha: '7888113072263cb471b93f66dd5e2ad70548dc526fa1ace760d0d973dd121498', bytes: 8042023 },
  zeichen: { url: HF + 'latin_PP-OCRv5_mobile_rec_onnx/resolve/89d3a50e2c27e2e7cceeab0e944c25c807d5db4f/inference.yml', sha: '0bbe984570f597af3638e50bdf2e8276f3ab26a61966096538b3b0d1849f5c84', bytes: 6817 },
};
const GESAMT = Object.values(DATEIEN).reduce((s, d) => s + d.bytes, 0);
const HOEHE = 48;

let ort, finder, leser, zeichen, geladen = 0;

/** Lädt eine Datei einmal, prüft sie und hebt sie im Browser auf. */
async function hole({ url, sha, bytes }) {
  const lager = await self.caches?.open('zeigerleser-modelle-1').catch(() => null);
  const alt = await lager?.match(url);
  let daten;
  if (alt) { daten = new Uint8Array(await alt.arrayBuffer()); geladen += bytes; } else {
    const r = await fetch(url);
    if (!r.ok) throw new Error(`Modell nicht erreichbar (${r.status})`);
    const teile = [], strom = r.body.getReader(); let n = 0;
    for (;;) {
      const { done, value } = await strom.read(); if (done) break;
      teile.push(value); n += value.length; geladen += value.length;
      postMessage({ art: 'stand', anteil: Math.min(1, geladen / GESAMT) });
    }
    daten = new Uint8Array(n); let o = 0; for (const t of teile) { daten.set(t, o); o += t.length; }
  }
  const pruef = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', daten)), z => z.toString(16).padStart(2, '0')).join('');
  if (pruef !== sha) { await lager?.delete(url); throw new Error('Modell beschädigt'); }
  if (!alt) await lager?.put(url, new Response(daten)).catch(() => { /* kein Platz: nächstes Mal neu laden */ });
  return daten;
}
async function starte() {
  ort = await import(ORT + 'ort.wasm.bundle.min.mjs');
  ort.env.wasm.wasmPaths = ORT; ort.env.wasm.numThreads = 1;
  const [f, l, z] = await Promise.all([hole(DATEIEN.finden), hole(DATEIEN.lesen), hole(DATEIEN.zeichen)]);
  const yml = new TextDecoder().decode(z), roh = [...yml.slice(yml.indexOf('character_dict')).matchAll(/^\s*- (.*)$/gm)].map(m => m[1]);
  zeichen = ['', ...roh.map(t => t.startsWith("'") ? t.slice(1, -1).replace(/''/g, "'") : t.startsWith('"') ? JSON.parse(t) : t), ' '];
  finder = await ort.InferenceSession.create(f, { executionProviders: ['wasm'] });
  leser = await ort.InferenceSession.create(l, { executionProviders: ['wasm'] });
  const leer = new OffscreenCanvas(96, HOEHE); leer.getContext('2d').fillRect(0, 0, 96, HOEHE);
  const probe = await leseZeile(leer, { x0: 0, y0: 0, x1: 96, y1: HOEHE });      // wärmt vor und prüft die Zeichenliste
  if (probe.klassen !== zeichen.length) throw new Error(`Zeichenliste passt nicht zum Modell (${zeichen.length} statt ${probe.klassen})`);
}

/** Bild auf b×h bringen und als Zahlenfeld (Blau, Grün, Rot) liefern. */
function feld(bild, x, y, w, hh, b, h, mitte, streu) {
  const s = new OffscreenCanvas(b, h).getContext('2d', { willReadFrequently: true });
  s.imageSmoothingQuality = 'high'; s.drawImage(bild, x, y, w, hh, 0, 0, b, h);
  const q = s.getImageData(0, 0, b, h).data, n = b * h, t = new Float32Array(n * 3);
  for (let k = 0; k < 3; k++) for (let i = 0, o = k * n; i < n; i++) t[o + i] = (q[i * 4 + 2 - k] / 255 - mitte[k]) / streu[k];
  return new ort.Tensor('float32', t, [1, 3, h, b]);
}
const rechne = async (netz, ein) => Object.values(await netz.run({ [netz.inputNames[0]]: ein }))[0];

async function findeZeilen(bild, groesste) {
  const f = Math.min(1, groesste / Math.max(bild.width, bild.height)), b = Math.max(32, Math.round(bild.width * f / 32) * 32), h = Math.max(32, Math.round(bild.height * f / 32) * 32), n = b * h;
  const p = (await rechne(finder, feld(bild, 0, 0, bild.width, bild.height, b, h, [.485, .456, .406], [.229, .224, .225]))).data;
  const gesehen = new Uint8Array(n), stapel = new Int32Array(n), felder = [], sx = bild.width / b, sy = bild.height / h;
  for (let i = 0; i < n; i++) {
    if (gesehen[i] || p[i] < .25) continue;
    let sp = 0, x0 = b, x1 = 0, y0 = h, y1 = 0, m = 0, s = 0;
    const nimm = j => { if (!gesehen[j] && p[j] >= .25) { gesehen[j] = 1; stapel[sp++] = j; } };
    nimm(i);
    while (sp) {
      const j = stapel[--sp], x = j % b, y = (j - x) / b; m++; s += p[j];
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      if (x) nimm(j - 1); if (x < b - 1) nimm(j + 1); if (y) nimm(j - b); if (y < h - 1) nimm(j + b);
    }
    if (m < 12 || s / m < .45) continue;
    const bb = x1 - x0 + 1, hh = y1 - y0 + 1, rand = bb * hh * 1.5 / (2 * (bb + hh));      // das Netz liefert nur den Kern der Zeile
    felder.push({ x0: Math.max(0, (x0 - rand) * sx), x1: Math.min(bild.width, (x1 + 1 + rand) * sx), y0: Math.max(0, (y0 - rand) * sy), y1: Math.min(bild.height, (y1 + 1 + rand) * sy) });
  }
  return felder;
}
async function leseZeile(bild, { x0, y0, x1, y1 }) {
  const b = Math.min(3200, Math.max(16, Math.round(HOEHE * (x1 - x0) / (y1 - y0))));
  const { data, dims: [, schritte, klassen] } = await rechne(leser, feld(bild, x0, y0, x1 - x0, y1 - y0, b, HOEHE, [.5, .5, .5], [.5, .5, .5]));
  let vor = 0, text = '', summe = 0, n = 0;
  for (let s = 0, o = 0; s < schritte; s++, o += klassen) {
    let k = 0, w = -1; for (let j = 0; j < klassen; j++) if (data[o + j] > w) { w = data[o + j]; k = j; }
    if (k && k !== vor) { text += zeichen[k] ?? ''; summe += w; n++; }
    vor = k;
  }
  return { text: text.trim(), guete: n ? summe / n : 0, klassen };
}
async function lies(bild, ganz) {
  const felder = await findeZeilen(bild, ganz ? 1280 : 960), zeilen = [];
  for (const f of felder) Object.assign(f, await leseZeile(bild, f));
  // Was auf gleicher Höhe steht, gehört in eine Zeile
  for (const f of felder.filter(f => f.text && f.guete > .5).sort((a, c) => a.y0 + a.y1 - c.y0 - c.y1)) {
    const z = zeilen.at(-1), m = (f.y0 + f.y1) / 2;
    if (z && Math.abs(m - (z[0].y0 + z[0].y1) / 2) < (z[0].y1 - z[0].y0) * .35) z.push(f); else zeilen.push([f]);
  }
  let summe = 0, n = 0;
  for (const f of felder) if (f.text) { summe += f.guete * f.text.length; n += f.text.length; }
  return { text: zeilen.map(z => z.sort((a, c) => a.x0 - c.x0).map(f => f.text).join(' ')).join('\n'), guete: n ? Math.round(summe / n * 100) : 0 };
}

/** Weichzeichnen mit dem Kern k (Mitte zuerst). q und z dürfen dasselbe Feld sein. */
function weich(q, z, t, b, h, k) {
  const r = k.length - 1, reihe = new Float32Array(b + 2 * r), s = new Float32Array(b);
  for (let y = 0, o = 0; y < h; y++, o += b) {
    reihe.set(q.subarray(o, o + b), r); reihe.fill(q[o], 0, r); reihe.fill(q[o + b - 1], b + r);
    for (let x = 0; x < b; x++) { let v = reihe[x + r] * k[0]; for (let i = 1; i <= r; i++) v += k[i] * (reihe[x + r - i] + reihe[x + r + i]); t[o + x] = v; }
  }
  for (let y = 0, o = 0; y < h; y++, o += b) {
    for (let x = 0; x < b; x++) s[x] = t[o + x] * k[0];
    for (let i = 1; i <= r; i++) { const f = k[i], u = Math.max(0, y - i) * b, v = Math.min(h - 1, y + i) * b; for (let x = 0; x < b; x++) s[x] += f * (t[u + x] + t[v + x]); }
    z.set(s, o);
  }
}
/** Um wie viele Pixel liegt b neben a? Ein Wert fürs ganze Bild, aus den Helligkeitsverläufen (Lucas-Kanade). */
function verschiebung(a, c, b, h) {
  let X = 0, Y = 0;
  for (let runde = 0; runde < 3; runde++) {
    const ix = Math.round(X), iy = Math.round(Y); let xx = 0, yy = 0, xy = 0, xt = 0, yt = 0;
    for (let y = 8; y < h - 8; y += 2) for (let x = 8; x < b - 8; x += 2) {
      const i = y * b + x, gx = (a[i + 1] - a[i - 1]) / 2, gy = (a[i + b] - a[i - b]) / 2, d = a[i] - c[(y - iy) * b + x - ix];
      xx += gx * gx; yy += gy * gy; xy += gx * gy; xt += gx * d; yt += gy * d;
    }
    const det = xx * yy - xy * xy; if (det < 1) break;
    X = ix - (xt * yy - yt * xy) / det; Y = iy - (yt * xx - xt * xy) / det;
    if (Math.hypot(X, Y) > 6) return null;                             // passt nicht zusammen
  }
  return { x: X, y: Y };
}
/** Unscharf, obwohl es die schärfsten Aufnahmen sind: ausrichten, mitteln (gegen das Rauschen) und die Unschärfe herausrechnen (Richardson-Lucy). */
function entschaerfe(bilder) {
  const { width: b, height: h } = bilder[0], n = b * h, flaeche = new OffscreenCanvas(b, h), x = flaeche.getContext('2d', { willReadFrequently: true });
  const grau = (bild, v) => { x.drawImage(bild, v.x, v.y, b, h); const d = x.getImageData(0, 0, b, h).data, g = new Float32Array(n); for (let i = 0; i < n; i++) g[i] = (d[i * 4] * 77 + d[i * 4 + 1] * 150 + d[i * 4 + 2] * 29) / 256 + 4; return g; };
  const erste = grau(bilder[0], { x: 0, y: 0 }), y = erste.slice(); let zahl = 1;
  for (const bild of bilder.slice(1)) {
    const v = verschiebung(erste, grau(bild, { x: 0, y: 0 }), b, h); if (!v) continue;
    x.drawImage(bilder[0], 0, 0); const g = grau(bild, v); for (let i = 0; i < n; i++) y[i] += g[i]; zahl++;
  }
  for (let i = 0; i < n; i++) y[i] /= zahl;
  const k = Float32Array.from({ length: 8 }, (_, i) => Math.exp(-i * i / 12.5)), summe = k.reduce((s, w, i) => s + (i ? 2 * w : w), 0); k.forEach((w, i) => { k[i] = w / summe; });   // Sigma 2,5
  const e = y.slice(), v = new Float32Array(n), t = new Float32Array(n);
  for (let s = 0; s < 15; s++) {
    weich(e, v, t, b, h, k); for (let i = 0; i < n; i++) v[i] = y[i] / v[i];
    weich(v, v, t, b, h, k); for (let i = 0; i < n; i++) e[i] *= v[i];
  }
  const aus = x.createImageData(b, h); for (let i = 0; i < n; i++) { aus.data[i * 4] = aus.data[i * 4 + 1] = aus.data[i * 4 + 2] = e[i] - 4; aus.data[i * 4 + 3] = 255; }
  x.putImageData(aus, 0, 0);
  return flaeche;
}

let kette = Promise.resolve();
onmessage = ({ data: d }) => {
  kette = kette.then(async () => {
    try {
      if (d.art === 'start') { await starte(); postMessage({ nr: d.nr }); } else if (d.art === 'entschaerft') {
        const c = entschaerfe(d.bilder), r = await lies(c, false), bild = c.transferToImageBitmap();
        for (const b of d.bilder) b.close();
        postMessage({ nr: d.nr, ...r, bild }, [bild]);
      } else { postMessage({ nr: d.nr, ...await lies(d.bild, d.ganz) }); d.bild.close(); }
    } catch (e) { postMessage({ nr: d.nr, fehler: String(e?.message ?? e) }); }
  });
};
