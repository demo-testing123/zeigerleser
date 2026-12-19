# Zeigerleser

Eine Web-App, die mit der Kamera einen anderen Bildschirm filmt, dem Mauszeiger darauf folgt und den Text an dieser Stelle liest. Auf Wunsch beantwortet Claude die Fragen, die dort stehen.

## Benutzen

1. Das filmende Gerät (Handy, Tablet oder Laptop mit Webcam) ruhig vor den anderen Bildschirm stellen, die Seite öffnen und „Es filmt den anderen Bildschirm“ wählen.
2. Die App sucht den Bildschirm selbst. Klappt das nicht, die vier Ecken von Hand ziehen.
3. Die Maus am gefilmten Rechner kurz bewegen. Bleibt der Zeiger stehen, wird dort gelesen. Antippen im Kamerabild geht auch.
4. Sollen die Ergebnisse auf ein zweites Gerät: „Handy koppeln“ und den QR-Code mit dem Handy scannen.

Verliert die App den Zeiger, hilft am gefilmten Rechner ein großer, knallbunter Mauszeiger. Dann in den Einstellungen „An der Farbe“ wählen und den Zeiger im Kamerabild antippen.

## Claude

- **Live:** API-Schlüssel aus der Claude Console in den Einstellungen eintragen, und zwar auf dem Gerät, das die Antworten zeigt. Abgerechnet wird nach Verbrauch, getrennt vom claude.ai-Abo.
- **Ohne Schlüssel:** „An Claude-App teilen“ schickt Foto und Text über das Teilen-Menü des Handys. Das geht nur von Hand, Ausschnitt für Ausschnitt.

## Welche Daten wohin gehen

- Kamerabild und Texterkennung bleiben auf dem filmenden Gerät.
- Gekoppelte Geräte sprechen verschlüsselt direkt miteinander (WebRTC). PeerJS stellt den Kontakt her und leitet verschlüsselt weiter, wenn das Netz keine direkte Verbindung zulässt.
- An Anthropic gehen nur der Ausschnitt und der gelesene Text, und nur mit eingetragenem Schlüssel.
- Bibliotheken, Schrift und Sprachdaten kommen mit fester Version von cdn.jsdelivr.net.

## Entwickeln

Reines HTML, CSS und JavaScript, kein Build-Schritt.

```
python werkzeuge/server.py 8778
```

Danach `http://localhost:8778/` öffnen. `test.html` prüft Entzerrung, Zeigerverfolgung, Textauswertung und die Claude-Anfrage gegen einen nachgebauten Dienst. Die Kamera geht im Browser nur über https oder auf localhost.

| Datei | Aufgabe |
|---|---|
| `js/bild.js` | Bildschirm finden, entzerren, Ausschnitt an Textlücken ausrichten |
| `js/zeiger.js` | Mauszeiger verfolgen, nach Bewegung oder Farbe |
| `js/lesen.js` | Texterkennung mit Tesseract, Fragen erkennen |
| `js/claude.js` | Anfrage an Claude mit dem offiziellen SDK |
| `js/verbindung.js` | Kopplung der Geräte, QR-Code |
| `js/szene.js` | nachgestellter Monitor für Probelauf und Prüfseite |
| `js/main.js` | Oberfläche und Ablauf |
