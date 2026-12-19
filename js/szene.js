// Nachgestellter Schreibtisch für den Probelauf und die Prüfseite: ein Monitor mit wanderndem Mauszeiger.
import { leinwand, stift } from './bild.js';

const SB = 1600, SH = 900;
export const SEITEN = [
  { titel: 'Sachkunde-Quiz, Seite 1', bloecke: [
    { x: 110, y: 190, kopf: 'Frage 1', zeilen: ['Welcher Planet ist der Sonne am nächsten?', 'a) Venus    b) Merkur    c) Mars'] },
    { x: 110, y: 420, kopf: 'Frage 2', zeilen: ['Wie viele Beine hat eine Spinne?', 'a) sechs    b) acht    c) zehn'] },
    { x: 110, y: 650, kopf: 'Hinweis', zeilen: ['Das Blaulicht eines Monitors flimmert im Kamerabild.', 'Stelle das Handy deshalb ruhig und gerade auf.'] },
  ], halte: [[430, 262], [520, 492], [760, 730]] },
  { titel: 'Sachkunde-Quiz, Seite 2', bloecke: [
    { x: 110, y: 190, kopf: 'Frage 3', zeilen: ['Aus welchen Teilchen besteht ein Atomkern?', 'a) Protonen und Neutronen    b) nur Elektronen'] },
    { x: 110, y: 420, kopf: 'Frage 4', zeilen: ['Warum schwimmt Eis auf dem Wasser?', 'Antworte in einem Satz.'] },
  ], halte: [[610, 268], [480, 470]] },
];

export function zeichneSeite(x, seite, dunkel = false) {
  x.fillStyle = dunkel ? '#1d2126' : '#fbfaf6'; x.fillRect(0, 0, SB, SH);
  x.fillStyle = dunkel ? '#30363d' : '#dfe4e2'; x.fillRect(0, 0, SB, 64);
  x.fillStyle = dunkel ? '#e8e8e8' : '#26302e'; x.font = '600 30px "Segoe UI", Roboto, sans-serif'; x.fillText(seite.titel, 40, 43);
  for (const b of seite.bloecke) {
    x.fillStyle = dunkel ? '#e8e8e8' : '#26302e';
    x.font = '700 34px "Segoe UI", Roboto, sans-serif'; x.fillText(b.kopf, b.x, b.y);
    x.font = '32px "Segoe UI", Roboto, sans-serif';
    b.zeilen.forEach((z, i) => x.fillText(z, b.x, b.y + 54 + i * 50));
  }
}
export function zeichneZeiger(x, zx, zy, g = 1.5, farbe = '#fff') {
  x.save(); x.translate(zx, zy); x.scale(g, g);
  x.beginPath();
  for (const [a, b] of [[0, 0], [0, 17], [4, 13.4], [6.8, 19.6], [9.4, 18.5], [6.7, 12.4], [12, 12.4]]) x.lineTo(a, b);
  x.closePath(); x.fillStyle = farbe; x.strokeStyle = '#000'; x.lineWidth = 1.2; x.fill(); x.stroke();
  x.restore();
}

export class Szene {
  constructor() {
    this.bild = leinwand(1920, 1080); this.x = this.bild.getContext('2d');
    this.schirm = leinwand(SB, SH); this.sx = stift(this.schirm);
    this.lage = [.985, .035, -.03, .975, 190, 60];
    this.zustand = { x: 900, y: 800 }; this.seite = 0; this.start = null;
  }
  /** Wahre Ecken im Bild, nur zum Nachprüfen. */
  get ecken() {
    const [a, b, c, d, e, f] = this.lage;
    return [[0, 0], [SB, 0], [SB, SH], [0, SH]].map(([x, y]) => ({ x: (a * x + c * y + e) / 1920, y: (b * x + d * y + f) / 1080 }));
  }
  /** Spielt die Vorführung: zum nächsten Halt gleiten, verweilen, am Ende umblättern. */
  spiele(t) {
    this.start ??= t;
    const plan = SEITEN.flatMap((s, i) => s.halte.map(h => ({ seite: i, h })));
    const takt = 6500, n = Math.floor((t - this.start) / takt), rest = (t - this.start) % takt;
    const ziel = plan[n % plan.length], vor = n ? plan[(n - 1) % plan.length] : { h: [900, 800], seite: 0 };
    const f = Math.max(0, Math.min(1, (rest - 700) / 1300)), e = f * f * (3 - 2 * f);
    this.seite = ziel.seite;
    this.zustand = { x: vor.h[0] + (ziel.h[0] - vor.h[0]) * e, y: vor.h[1] + (ziel.h[1] - vor.h[1]) * e + Math.sin(f * Math.PI) * 40 };
    this.zeichne();
  }
  zeichne({ zeigerfarbe, dunkel } = {}) {
    zeichneSeite(this.sx, SEITEN[this.seite], dunkel);
    zeichneZeiger(this.sx, this.zustand.x, this.zustand.y, 1.9, zeigerfarbe);
    const x = this.x;
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.fillStyle = '#12312f'; x.fillRect(0, 0, 1920, 1080);
    x.fillStyle = '#4a2f22'; x.fillRect(0, 985, 1920, 95);
    x.fillStyle = '#0a1a19'; x.fillRect(860, 960, 200, 60); x.fillRect(700, 1012, 520, 22);
    x.setTransform(...this.lage);
    x.fillStyle = '#0c0f0f'; x.beginPath(); x.roundRect(-26, -26, SB + 52, SH + 52, 18); x.fill();
    x.drawImage(this.schirm, 0, 0);
    x.setTransform(1, 0, 0, 1, 0, 0);
  }
}
