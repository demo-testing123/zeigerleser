// Direktverbindung zwischen Kamera-Gerät und Handy (WebRTC, über PeerJS vermittelt).
// Der Vermittler kennt nur die Kennung. Das Geheimnis steht im Link hinter # und wird erst
// über die verschlüsselte Direktverbindung geprüft.
const PEER = { url: 'https://cdn.jsdelivr.net/npm/peerjs@1.5.5/dist/peerjs.min.js', sri: 'sha256-dgTYwxvsTxNLDRXC2AsdCV6hivAFNU9DnxQpH817QWg=' };
const QR = { url: 'https://cdn.jsdelivr.net/npm/qrcode-generator@2.0.4/dist/qrcode.js', sri: 'sha256-eeyG+ChWAFsciHkFz8z8++w4Icphx/1alS+qX3ePeRw=' };

const geladen = new Map();
function skript({ url, sri }) {
  if (!geladen.has(url)) geladen.set(url, new Promise((ok, fehler) => {
    const s = Object.assign(document.createElement('script'), { src: url, integrity: sri, crossOrigin: 'anonymous' });
    s.onload = ok;
    s.onerror = () => { geladen.delete(url); fehler(new Error('Die Verbindungs-Bibliothek lädt nicht. Internet prüfen.')); };
    document.head.append(s);
  }));
  return geladen.get(url);
}

const ZEICHEN = 'abcdefghjkmnpqrstuvwxyz23456789';
export const zufall = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), z => ZEICHEN[z % ZEICHEN.length]).join('');

export async function qrSvg(text) {
  await skript(QR);
  const q = window.qrcode(0, 'M');
  q.addData(text); q.make();
  const n = q.getModuleCount(); let d = '';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x + 3} ${y + 3}h1v1h-1z`;
  return `<svg viewBox="0 0 ${n + 6} ${n + 6}" role="img" aria-label="QR-Code zum Koppeln"><rect width="100%" height="100%" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
}

/** Kamera-Seite: wartet auf Handys. melde(zahl, text), beiNachricht(daten) */
export async function oeffne({ kennung, geheim, melde, beiNachricht }) {
  await skript(PEER);
  const gaeste = new Set();
  let peer, zu = false, warte;
  const start = () => {
    if (zu) return;
    peer = new window.Peer('zeigerleser-' + kennung);
    peer.on('open', () => melde(gaeste.size, 'bereit'));
    peer.on('connection', c => {
      const frist = setTimeout(() => c.close(), 8000);
      c.on('data', d => {
        if (!gaeste.has(c)) {
          if (d?.art !== 'hallo' || d.geheim !== geheim) return c.close();
          clearTimeout(frist); gaeste.add(c); c.send({ art: 'willkommen' }); melde(gaeste.size, 'verbunden');
        } else if (d?.art === 'puls') c.send({ art: 'puls' }); else beiNachricht(d);
      });
      const weg = () => { clearTimeout(frist); if (gaeste.delete(c)) melde(gaeste.size, gaeste.size ? 'verbunden' : 'bereit'); };
      c.on('close', weg); c.on('error', weg);
      c.on('iceStateChanged', s => { if (s === 'failed' || s === 'closed') { weg(); c.close(); } });
    });
    peer.on('disconnected', () => { if (!zu && !peer.destroyed) warte = setTimeout(() => peer.destroyed || peer.reconnect(), 2000); });
    peer.on('error', e => {
      if (['unavailable-id', 'network', 'server-error', 'socket-error', 'socket-closed'].includes(e.type) && !gaeste.size) {
        melde(0, 'neuer Versuch'); peer.destroy(); clearTimeout(warte); warte = setTimeout(start, 3000);
      }
    });
  };
  start();
  return {
    /** Liefert, ob jemand da war. */
    sende(d, entbehrlich = false) {
      let da = false;
      for (const c of gaeste) if (c.open && !(entbehrlich && (c.dataChannel?.bufferedAmount ?? 0) > 120000)) { c.send(d); da = true; }
      return da;
    },
    schliesse() { zu = true; clearTimeout(warte); peer.destroy(); },
  };
}

/** Handy-Seite: verbindet sich und versucht es nach Abbrüchen von selbst erneut. */
export async function verbinde({ kennung, geheim, melde, beiNachricht }) {
  await skript(PEER);
  let peer, c, zu = false, warte, puls = 0, versuche = 0;
  const nochmal = () => { if (zu) return; melde('sucht'); clearTimeout(warte); warte = setTimeout(start, Math.min(15000, 3000 * 1.4 ** versuche++)); };
  const start = () => {
    if (zu) return;
    peer?.destroy();
    const p = peer = new window.Peer();
    p.on('open', () => {
      c = p.connect('zeigerleser-' + kennung, { reliable: true });
      c.on('open', () => c.send({ art: 'hallo', geheim }));
      c.on('data', d => { puls = Date.now(); if (d?.art === 'willkommen') { versuche = 0; melde('verbunden'); } else if (d?.art !== 'puls') beiNachricht(d); });
      c.on('close', () => p === peer && nochmal());
      c.on('iceStateChanged', s => { if (s === 'failed' && p === peer) nochmal(); });
    });
    p.on('error', () => p === peer && nochmal());
  };
  melde('sucht'); start();
  // Lebenszeichen: Die Gegenseite antwortet auf jedes, auch wenn ihr Tab im Hintergrund liegt
  const waechter = setInterval(() => { if (puls && c?.open) c.send({ art: 'puls' }); if (puls && Date.now() - puls > 15000) { puls = 0; nochmal(); } }, 5000);
  return {
    sende(d) { if (!c?.open) return false; c.send(d); return true; },
    schliesse() { zu = true; clearTimeout(warte); clearInterval(waechter); peer?.destroy(); },
  };
}
