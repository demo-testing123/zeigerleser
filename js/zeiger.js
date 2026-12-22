// Verfolgt den Mauszeiger in einer Folge entzerrter Bilder.
// BewegungsFinder: vergleicht mit einem mitlernenden Hintergrund. Was klein ist, wandert und
// die alte Stelle wieder freigibt, ist der Zeiger. Getippter Text bleibt stehen und zählt nicht.
// FarbFinder: sucht einen auffällig gefärbten Zeiger.

const Z = 4;                    // Zellgröße in Pixeln
const WACKEL = 12;              // größter ausgeglichener Versatz in Pixeln

class Finder {
  constructor(b, h) {
    this.b = b; this.h = h; this.zb = Math.floor(b / Z); this.zh = Math.floor(h / Z);
    const zn = this.zb * this.zh;
    this.masse = new Float32Array(zn); this.mx = new Float32Array(zn); this.my = new Float32Array(zn);
    this.regung = new Float32Array(zn);
    this.marke = new Int16Array(zn); this.stapel = new Int32Array(zn);
    this.pos = null; this.tempo = { x: 0, y: 0 }; this.zuletzt = -1e9; this.versatz = { x: 0, y: 0 };
    this.aus = null;              // Feld { u0, v0, u1, v1 }, das nicht zählt: die eigene Anzeige auf dem gefilmten Bildschirm
    this.dt = 70; this.tVor = null;  // Abstand der Bilder, gemittelt: Auf langsamen Handys kommen weniger Bilder je Sekunde
  }
  takt(t) { if (this.tVor != null && t > this.tVor) this.dt += (Math.min(1500, t - this.tVor) - this.dt) * .2; this.tVor = t; }
  /** Zeitfenster, das mindestens ms lang ist und mindestens gut zwei Bildabstände umfasst. */
  fenster(ms) { return Math.max(ms, 2.5 * this.dt); }
  leere() { for (const f of [this.masse, this.mx, this.my, this.regung]) f.fill(0); }

  blende() {
    if (!this.aus) return;
    const { zb, zh, masse } = this, { u0, v0, u1, v1 } = this.aus, rand = 2;
    const x0 = Math.max(0, Math.floor(u0 * zb) - rand), x1 = Math.min(zb, Math.ceil(u1 * zb) + rand);
    for (let y = Math.max(0, Math.floor(v0 * zh) - rand); y < Math.min(zh, Math.ceil(v1 * zh) + rand); y++) masse.fill(0, y * zb + x0, y * zb + x1);
  }
  flecken(min) {
    const { zb, zh, masse, mx, my, regung, marke, stapel } = this, liste = [];
    marke.fill(0);
    for (let i = 0; i < masse.length; i++) {
      if (marke[i] || masse[i] < min) continue;
      const f = { nr: liste.length + 1, n: 0, masse: 0, regung: 0, x: 0, y: 0, x0: zb, x1: 0, y0: zh, y1: 0 };
      let sp = 0; stapel[sp++] = i; marke[i] = f.nr;
      while (sp) {
        const p = stapel[--sp], px = p % zb, py = (p - px) / zb;
        f.n++; f.masse += masse[p]; f.regung += regung[p]; f.x += mx[p]; f.y += my[p];
        if (px < f.x0) f.x0 = px; if (px > f.x1) f.x1 = px;
        if (py < f.y0) f.y0 = py; if (py > f.y1) f.y1 = py;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const qx = px + dx, qy = py + dy, q = qy * zb + qx;
          if (qx >= 0 && qy >= 0 && qx < zb && qy < zh && !marke[q] && masse[q] >= min) { marke[q] = f.nr; stapel[sp++] = q; }
        }
      }
      f.x /= f.masse; f.y /= f.masse;
      liste.push(f);
      if (liste.length > 400) break;
    }
    return liste;
  }
  setze(x, y, t) {
    const alt = this.pos;
    if (alt) {
      const weg = Math.hypot(x - alt.x, y - alt.y), dt = Math.max(1, t - alt.t);
      if (weg < 1.5) return;
      // Zittert die Kamera, zittert die gefundene Stelle mit. Erst wer sich merklich vom Ort des Anhaltens entfernt, hat sich bewegt.
      if (Math.hypot(x - this.anker.x, y - this.anker.y) < Math.max(2, this.b * .012)) { if (t - this.zuletzt < 250) { alt.x = x; alt.y = y; } return; }
      this.tempo = t - alt.t < this.fenster(300) ? { x: (x - alt.x) / dt, y: (y - alt.y) / dt } : { x: 0, y: 0 };
    }
    this.pos = { x, y, t }; this.anker = { x, y }; this.zuletzt = t;
  }
  ergebnis(t, mehr = {}) {
    const ruhe = t - this.zuletzt;
    return {
      x: this.pos ? this.pos.x / this.b : null, y: this.pos ? this.pos.y / this.h : null,
      zustand: !this.pos ? 'sucht' : ruhe < 250 ? 'bewegt' : 'ruht', ruhe,
      versatz: { x: this.versatz.x / this.b, y: this.versatz.y / this.h }, stabil: false, ...mehr,
    };
  }
  /** Von Hand gesetzt, etwa durch Antippen. */
  setzeHand(x, y, t) { this.pos = { x: x * this.b, y: y * this.h, t }; this.anker = { ...this.pos }; this.zuletzt = t; this.tempo = { x: 0, y: 0 }; }
}

export class BewegungsFinder extends Finder {
  /** o.grund: Mindestabstand zum Hintergrund, o.masse: Mindestgewicht eines Flecks, o.zelle: einer Zelle. */
  constructor(b, h, o = {}) {
    super(b, h);
    this.o = { grund: 12, masse: 60, zelle: 24, ...o };
    const n = b * h;
    this.n = n; this.grund = null;
    this.rausch = new Float32Array(n).fill(2); this.still = new Uint8Array(n);
    this.vor = new Uint8Array(n); this.jetzt = new Uint8Array(n);
    this.min = new Float32Array(n); this.max = new Float32Array(n); this.zw = new Float32Array(n); this.zw2 = new Float32Array(n);
    this.vmin = new Float32Array(n); this.vmax = new Float32Array(n);
    this.glatt = new Uint8Array(n);
    this.spuren = []; this.wechselSeit = 0; this.ruhigeBilder = 0; this.geaendert = false; this.belegt = 0; this.kraft = 0;
  }
  neu(g) {
    this.belegt = 0;
    this.grund = Float32Array.from(g); this.vor.set(g);
    this.rausch.fill(2); this.still.fill(0); this.spuren = [];
    this.versatz = { x: 0, y: 0 }; this.profil = this.#profile(g);
    this.wechselSeit = 0; this.ruhigeBilder = 0; this.geaendert = false;
  }

  // Kantenstärke je Spalte und je Zeile: genügt, um eine wackelnde Kamera auszugleichen.
  #profile(g) {
    const { b, h } = this, sx = new Float32Array(b), sy = new Float32Array(h);
    for (let y = 2; y < h - 2; y += 2) for (let x = 2, i = y * b + 2; x < b - 2; x++, i++) { const d = Math.abs(g[i + 1] - g[i - 1]); if (d > 10) sx[x] += d - 10; }
    for (let y = 2; y < h - 2; y++) for (let x = 2, i = y * b + 2; x < b - 2; x += 2, i += 2) { const d = Math.abs(g[i + b] - g[i - b]); if (d > 10) sy[y] += d - 10; }
    return { sx, sy };
  }
  #schiebung(p, q) {
    let best = Infinity, bei = 0, null0 = 0;
    for (let s = -WACKEL; s <= WACKEL; s++) {
      let summe = 0;
      for (let i = WACKEL; i < p.length - WACKEL; i++) summe += Math.abs(p[i + s] - q[i]);
      if (s === 0) null0 = summe;
      if (summe < best) { best = summe; bei = s; }
    }
    return best < null0 * .8 ? bei : 0;
  }
  // Kleinster und größter Hintergrundwert im 3×3-Feld: schluckt Bruchteile von Pixeln Zittern.
  #spanne(g = this.grund, min = this.min, max = this.max) {
    const { b, n, zw, zw2 } = this;
    for (let i = 1; i < n - 1; i++) {
      const a = g[i - 1], m = g[i], c = g[i + 1];
      zw[i] = a < m ? (a < c ? a : c) : (m < c ? m : c);
      zw2[i] = a > m ? (a > c ? a : c) : (m > c ? m : c);
    }
    for (let i = b; i < n - b; i++) {
      const a = zw[i - b], m = zw[i], c = zw[i + b];
      min[i] = a < m ? (a < c ? a : c) : (m < c ? m : c);
      const d = zw2[i - b], e = zw2[i], f = zw2[i + b];
      max[i] = d > e ? (d > f ? d : f) : (e > f ? e : f);
    }
  }

  // Leichte Unschärfe: Dünne Schrift sieht dann bei jedem Bruchteil eines Pixels Versatz ähnlich aus.
  #weich(g) {
    const { b, n, zw, glatt } = this;
    for (let i = 1; i < n - 1; i++) zw[i] = g[i - 1] + 2 * g[i] + g[i + 1];
    for (let i = b; i < n - b; i++) glatt[i] = (zw[i - b] + 2 * zw[i] + zw[i + b] + 8) >> 4;
    return glatt;
  }

  schritt(roh, t) {
    this.takt(t);
    const { b, h } = this, g = this.#weich(roh);
    if (!this.grund) { this.neu(g); return this.ergebnis(t); }
    const prof = this.#profile(g);
    const dx = this.#schiebung(prof.sx, this.profil.sx), dy = this.#schiebung(prof.sy, this.profil.sy);
    this.versatz = { x: dx, y: dy };
    const j = this.jetzt;
    if (dx || dy) {
      for (let y = 0; y < h; y++) {
        const qy = Math.max(0, Math.min(h - 1, y + dy)) * b;
        for (let x = 0, i = y * b; x < b; x++, i++) j[i] = g[qy + Math.max(0, Math.min(b - 1, x + dx))];
      }
    } else j.set(g);

    // Belichtungssprung der Kamera herausrechnen (Median der Abweichung)
    const hist = new Uint32Array(511); let zahl = 0;
    for (let i = 0; i < this.n; i += 37) { hist[Math.round(j[i] - this.grund[i]) + 255]++; zahl++; }
    let k = 0, s = 0; while (s < zahl / 2) s += hist[k++];
    const licht = k - 1 - 255;

    // Ändert sich die Seite gerade, darf Zittern der Kamera nicht als Unruhe zählen: mit dem 3×3-Feld des vorigen Bilds vergleichen
    const duldsam = this.geaendert || !!this.wechselSeit, { vmin, vmax } = this;
    if (duldsam) this.#spanne(this.vor, vmin, vmax);
    this.#spanne(); this.leere();
    const { min, max, vor, rausch, still, grund, masse, mx, my, regung, zb, zh } = this;
    const rand = 4 + Math.max(Math.abs(dx), Math.abs(dy));
    for (let y = rand; y < h - rand; y++) {
      const zy = Math.floor(y / Z); if (zy >= zh) break;
      for (let x = rand, i = y * b + rand; x < b - rand; x++, i++) {
        const w = j[i], v = w - licht, f = duldsam ? (w > vmax[i] ? w - vmax[i] : w < vmin[i] ? vmin[i] - w : 0) : Math.abs(w - vor[i]);
        const d = v > max[i] ? v - max[i] : v < min[i] ? min[i] - v : 0;
        const ueber = d - this.o.grund - 2.5 * rausch[i];
        if (ueber > 0) {
          const zx = Math.floor(x / Z);
          if (zx < zb) {
            const c = zy * zb + zx;
            masse[c] += ueber; mx[c] += ueber * x; my[c] += ueber * y;
            if (f > 12) regung[c] += ueber;
          }
          if (f <= 12) { if (still[i] < 255) still[i]++; } else still[i] = 0;
          if (still[i] > 18) { grund[i] += (v - grund[i]) * .3; }
          if (f > 12) rausch[i] += .6;                        // flackernde Stellen werden unempfindlich
        } else {
          still[i] = 0;
          grund[i] += (v - grund[i]) * .06;
          rausch[i] += ((d < 8 ? d : 8) - rausch[i]) * .03;
        }
      }
    }
    vor.set(j);

    this.blende();
    const flecken = this.flecken(this.o.zelle);
    let belegt = 0, unruhig = 0;
    for (const f of flecken) { belegt += f.n; if (f.regung > f.masse * .3) unruhig += f.n; }
    const zellen = zb * zh;

    // Seite gescrollt oder gewechselt: warten, bis das Bild steht, dann neu anfangen
    if (belegt > zellen * .06 || this.wechselSeit) {
      if (!this.wechselSeit) this.wechselSeit = t;
      this.ruhigeBilder = unruhig < zellen * .01 ? this.ruhigeBilder + 1 : 0;
      if (this.ruhigeBilder >= 3 || t - this.wechselSeit > 4000) {
        this.neu(g);
        return this.ergebnis(t, { stabil: true });
      }
      return this.ergebnis(t, { zustand: 'wechsel' });
    }
    // Nur ein Teil der Seite ist neu (nächste Frage, aufgeklapptes Menü): weiter verfolgen, danach melden
    if (belegt > zellen * .012) this.geaendert = true;
    const mobil = flecken.filter(f => f.masse > this.o.masse && f.regung > f.masse * .25 && f.n <= 90
      && f.x1 - f.x0 < zb * .16 && f.y1 - f.y0 < zh * .22);
    // Regt sich viel, nur einem Fleck folgen, der so kräftig ist wie der Zeiger und in seiner Nähe liegt
    const viel = this.geaendert && unruhig > zellen * .012;
    this.#verfolge(!viel ? mobil : this.pos && this.kraft ? mobil.filter(f => !this.#schwach(f) && Math.hypot(f.x - this.pos.x, f.y - this.pos.y) < b * .12) : [], t);
    if (this.geaendert) {
      this.ruhigeBilder = unruhig < zellen * .003 ? this.ruhigeBilder + 1 : 0;
      if (this.ruhigeBilder >= 4) { this.neu(g); return this.ergebnis(t, { stabil: true }); }
    }
    return this.ergebnis(t);
  }

  #deckung(x, y) {
    const cx = Math.floor(x / Z), cy = Math.floor(y / Z); let s = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const qx = cx + dx, qy = cy + dy;
      if (qx >= 0 && qy >= 0 && qx < this.zb && qy < this.zh) s += this.masse[qy * this.zb + qx];
    }
    return s;
  }
  // Viel blasser als der Zeiger bisher: wahrscheinlich nur flimmernde Schrift
  #schwach({ x, y }) { return this.#deckung(x, y) < this.kraft * .25; }
  #nimm({ x, y }, t) {
    this.setze(x, y, t); this.belegt = this.#deckung(x, y); this.spuren = [];
    if (this.zuletzt === t) this.kraft += (this.belegt - this.kraft) * (this.kraft ? .2 : 1);
  }
  #verfolge(mobil, t) {
    const reich = this.b * .35;
    if (this.pos && t - this.zuletzt < this.fenster(450)) {
      const dt = Math.min(200, t - this.pos.t), vx = this.pos.x + this.tempo.x * dt, vy = this.pos.y + this.tempo.y * dt;
      // Steht an der alten Stelle noch etwas, ist der Zeiger nicht weg: Dann flimmert anderswo nur Schrift
      const steht = this.belegt > 60 && this.#deckung(this.pos.x, this.pos.y) > this.belegt * .5;
      let best = null, wert = Infinity;
      for (const f of mobil) {
        const zurAlten = Math.hypot(f.x - this.pos.x, f.y - this.pos.y);
        if (mobil.length > 1 && zurAlten < 3) continue;
        if (zurAlten > 12 && (this.#schwach(f) || (steht && this.#deckung(f.x, f.y) < this.kraft * .5))) continue;
        const d = Math.min(Math.hypot(f.x - vx, f.y - vy), zurAlten + 6) - Math.min(20, f.masse / 60);
        if (zurAlten < reich && d < wert) { wert = d; best = f; }
      }
      if (best) { this.#nimm(best, t); return; }
    }
    const neu = [];
    for (const f of mobil) {
      let spur = null;
      for (const s of this.spuren) {
        const d = Math.hypot(f.x - s.x, f.y - s.y);
        if (t - s.t > this.fenster(350) || d < 2.5 || d > reich) continue;
        const drauf = this.marke[Math.floor(s.y / Z) * this.zb + Math.floor(s.x / Z)] === f.nr;
        const frei = this.#deckung(s.x, s.y) < s.deckung * .4;
        if (!(frei || (drauf && f.n <= s.n * 1.4 + 1 && f.regung > f.masse * .45))) continue;
        if (!spur || s.treffer > spur.treffer) spur = { treffer: s.treffer, weg: s.weg + d, von: s.von };
      }
      neu.push({ x: f.x, y: f.y, n: f.n, t, deckung: this.#deckung(f.x, f.y), treffer: spur ? spur.treffer + 1 : 0, weg: spur ? spur.weg : 0, von: spur?.von ?? { x: f.x, y: f.y } });
    }
    const sicher = neu.filter(s => s.weg > 6 && (this.#schwach(s) ? s.treffer >= 4 && Math.hypot(s.x - s.von.x, s.y - s.von.y) > s.weg * .6 : s.treffer >= 2)).sort((a, c) => c.treffer - a.treffer || c.weg - a.weg)[0];
    if (sicher) { this.#nimm(sicher, t); return; }
    this.spuren = neu.concat(this.spuren.filter(s => t - s.t < this.fenster(350))).slice(0, 40);
  }
}

export class FarbFinder extends Finder {
  constructor(b, h, farbe) { super(b, h); this.farbe = farbe; }
  schritt(_, t, rgb) {
    const [r0, g0, b0] = this.farbe, zr = r0 - g0, zbl = b0 - g0, kraft = Math.hypot(zr, zbl) || 1;
    const { b, h, zb, zh, masse, mx, my } = this;
    this.leere();
    for (let y = 0; y < zh * Z; y++) for (let x = 0, i = y * b * 3; x < zb * Z; x++, i += 3) {
      const cr = rgb[i] - rgb[i + 1], cb = rgb[i + 2] - rgb[i + 1], k = Math.hypot(cr, cb);
      if (k < 36 || k < kraft * .4) continue;
      const gleich = (cr * zr + cb * zbl) / (k * kraft);
      if (gleich < .955) continue;
      const c = Math.floor(y / Z) * zb + Math.floor(x / Z);
      masse[c] += k; mx[c] += k * x; my[c] += k * y;
    }
    this.blende();
    let best = null, wert = -Infinity;
    for (const f of this.flecken(70)) {
      if (f.n > 160 || f.x1 - f.x0 > zb * .16 || f.y1 - f.y0 > zh * .25) continue;
      const fern = this.pos ? Math.hypot(f.x - this.pos.x, f.y - this.pos.y) / b : 0;
      const w = Math.log(f.masse) - fern * 3;
      if (w > wert) { wert = w; best = f; }
    }
    if (best) this.setze(best.x, best.y, t);
    return this.ergebnis(t);
  }
}
/** Taugt die angetippte Farbe? Grau und Weiß nicht. */
export const farbeTaugt = ([r, g, b]) => Math.hypot(r - g, b - g) >= 60;
