# Zeigerleser

Eine Web-App, die mit der Kamera einen anderen Bildschirm filmt, dem Mauszeiger darauf folgt und den Text an dieser Stelle liest. Auf Wunsch beantwortet Claude die Fragen, die dort stehen, über das auf dem Laptop installierte Claude Code.

## Benutzen

1. Am Laptop, der gelesen werden soll, die Seite öffnen und „Es soll gelesen werden“ wählen. Er zeigt vier Marken und einen QR-Code.
2. Den Code mit dem Handy scannen, die Kamera erlauben und das Handy schräg neben oder vor den Laptop stellen, gern auch etwas von unten. Es muss alle vier Marken sehen. Hochkant, quer oder kopfüber ist egal: Die Richtung erkennt die App beim Einrichten am QR-Code.
3. Das Handy prüft, wie klein die Schrift sein darf. Ist sie lesbar, wechselt der Laptop von selbst zur Live-Anzeige. Das Handy stehen lassen.
4. Die Maus kurz bewegen. Bleibt der Zeiger stehen, wird dort gelesen. Die KI beantwortet jede Frage, die im Bild zu sehen ist, in einer eigenen Zeile mit Nummer und Buchstabe, etwa „Frage 3: b“, bei mehreren richtigen Antworten alle, etwa „Frage 8: a, c, d“; ist sie unsicher, etwa „Frage 12: d?“, denkt Claude von selbst noch einmal länger nach („nachgeprüft“). Steht eine Frage mit Nummer später wieder im Bild, kommt die gemerkte Antwort ohne neue Anfrage („gemerkt“). Zeigt die Seite nach dem Abgeben die Lösungen, nennt die KI sie mit „(Lösung)“ und die Karte zeigt, wie viele der vorherigen Antworten stimmten. Schon gesetzte Haken vergleicht sie mit ihrer Antwort („✓“). Ist ein Bild zu unscharf und die Texterkennung liest nichts, geht es nicht an die KI; es wird gleich noch einmal gelesen. Eine Antwort mit Begründung lässt sich unter Einstellungen, „Antwort der KI“, wählen. Erkennt die Texterkennung nichts Sicheres, geht das Foto trotzdem an die KI, und sie liest es selbst. Die Frage, auf der oder unter der die Maus steht, steht oben auf der Karte. Mit „Alles“ statt „Absatz“ bekommt die KI den ganzen Bildschirm und beantwortet alle Fragen darauf. Die Antwort erscheint am Handy und am Laptop.
5. Sollen die Ergebnisse zusätzlich auf ein weiteres Gerät: „Handy koppeln“ und den QR-Code mit dem Handy scannen.

**Anzeige am Laptop:** Drei Zeilen zeigen live, ob das Handy verbunden ist, was es liest und wo die KI-Prüfung steht. Darunter stehen Frage und Antwort, auf Wunsch auch Bild und gelesener Text. In Chrome und Edge öffnet „Kleines Fenster“ die Anzeige in einem Fenster, das über allen anderen bleibt. Es lässt sich verschieben und vergrößern. Das Handy weiß, wo es liegt, und liest dort nicht mit. Steht die Maus darin, pausiert das Lesen. In anderen Browsern bleibt die Anzeige auf der Seite selbst: Fenster neben das legen, was gelesen werden soll. Der Tab muss offen bleiben. „Neu ausrichten“ zeigt die Marken noch einmal, etwa wenn das Handy verrutscht ist.

Ohne Einrichtung am Laptop geht es auch: auf dem Handy „Es filmt den anderen Bildschirm“ wählen. Die App sucht den Bildschirm dann an seiner Helligkeit, notfalls zieht man die vier Ecken von Hand.

**Wie schräg?** In der Simulation blieb normale Schrift (20 Pixel) mit einer 1080p-Kamera bis etwa 50° lesbar, mit 4K bis etwa 60° (0° = genau davor). Das gilt von der Seite wie von unten. Spiegelungen und blasse Bildschirme senken die Grenze.

**Ohne Marken?** Sieht das Handy die vier Marken nicht, nimmt es das ganze Kamerabild. Das Handy liegt meist quer; mit Drehsperre kommt das Kamerabild dann hochkant. So ein Bild dreht die App sofort um 90°, in die Richtung, die der Lagesensor des Handys nahelegt (sonst nach rechts). Danach prüft die Texterkennung, ob es andersherum gehört oder doch ungedreht bleibt (Handy hochkant gehalten). Ein Bild, dessen Form schon passt, wird nie gedreht. Am Laptop steht dann bei „Handy“: „verbunden, ohne Marken“. Liegt der Bildschirm schräg im Bild, folgt die Texterkennung jeder Zeile in ihrer eigenen Richtung und ordnet auch die Maus entlang der Zeile der richtigen Frage zu.

**Schlecht gelesen?** Dunkle, verrauschte oder spiegelnde Bilder sind kein großes Problem, Unschärfe schon. Das Handy fest anlehnen und quer stellen, sodass der Bildschirm das Kamerabild möglichst füllt. Füllt er es nicht, zoomt die App beim Ausrichten selbst heran, wenn Handy und Browser das können. Von Hand geht es mit + und − im Kamerabild, mit zwei Fingern oder vom Einrichtungsbildschirm am Laptop aus. Chrome fragt dafür unter Umständen einmal, ob die Seite die Kamera „bewegen“ darf: erlauben. Unter den Einstellungen am Handy steht, wie groß das Kamerabild ist und ob sich zoomen lässt. Safari auf dem iPhone lässt keinen Zoom zu, dann das Handy näher stellen. Solange die Maus ruht, sammelt die App Bilder und liest das schärfste. Ist sie sich trotzdem unsicher, nimmt sie ein schärferes, sobald es eins gibt, oder rechnet aus bis zu vier Aufnahmen die Unschärfe heraus. Das hilft gegen Wackeln und kurzes Suchen des Autofokus, nicht gegen dauerhaft starke Unschärfe.

Verliert die App den Zeiger, hilft am gefilmten Rechner ein großer, knallbunter Mauszeiger. Dann in den Einstellungen „An der Farbe“ wählen und den Zeiger im Kamerabild antippen.

## KI

Die Fragen beantwortet Claude. Das filmende Gerät fragt und schickt die Antworten an alle gekoppelten Geräte.

- **Claude am Laptop (Windows), der Normalfall:** Ist Claude Code auf dem Laptop installiert und angemeldet, beantwortet es die Fragen mit dem eigenen Claude-Konto, ohne Zusatzkosten. Einmal `helfer/verknuepfung-anlegen.ps1` ausführen (Rechtsklick, „Mit PowerShell ausführen“): Dann startet „Claude-Helfer (Zeigerleser)“ auf dem Desktop den Helfer in einem eigenen Fenster. Alternativ `helfer/Claude-Helfer.cmd` starten. Das Fenster offen lassen und in der Anzeige am Laptop „Einschalten“ klicken. Der Browser fragt einmal, ob die Seite auf diesen Rechner zugreifen darf. Das Handy fragt dann über den Laptop. Es antwortet Claude Opus, das bei Mehrfachauswahl deutlich sicherer ist als Sonnet; bei unsicheren Antworten denkt es noch einmal länger nach. Meldet Claude sich ab, hilft `claude auth login` in PowerShell.
- **Claude-API, freiwillig:** API-Schlüssel aus der Claude Console in den Einstellungen eintragen. Sie springt ein, wenn kein Helfer läuft oder er ausfällt. Abgerechnet wird nach Verbrauch, getrennt vom claude.ai-Abo.
- **Ohne beides:** „An Claude-App teilen“ schickt Foto und Text über das Teilen-Menü des Handys. Das geht nur von Hand, Ausschnitt für Ausschnitt.

Die kostenlose KI über OpenRouter gibt es nicht mehr: Sie war fast immer gedrosselt. Ein alter Zugang dafür wird beim nächsten Öffnen vom Gerät gelöscht.

## Welche Daten wohin gehen

- Kamerabild und Texterkennung bleiben auf dem filmenden Gerät.
- Ausschnitte, Texte und Antworten liegen nur im Arbeitsspeicher der geöffneten Seite (höchstens die letzten 40) und sind nach dem Schließen weg.
- Gekoppelte Geräte sprechen verschlüsselt direkt miteinander (WebRTC). PeerJS stellt den Kontakt her und leitet verschlüsselt weiter, wenn das Netz keine direkte Verbindung zulässt.
- An Anthropic gehen nur der Ausschnitt, der gelesene Text und eigene Rückfragen: über den Claude-Helfer oder, mit eigenem Schlüssel, über die Claude-API.
- Der Claude-Helfer ist nur vom selben Rechner erreichbar und antwortet nur dieser Seite. Er gibt den Ausschnitt und den Text an Claude Code weiter, das dabei keine Werkzeuge und keinen Zugriff auf Dateien hat. Von dort gehen sie an Anthropic. Jeden Ausschnitt legt der Helfer mit dem gelesenen Text und der Antwort in `Downloads\Zeigerleser-Bilder` ab, nur auf diesem Rechner und höchstens die neuesten 300. Wer das nicht will, startet ihn mit `-OhneAblage`. Textdateien (.txt, .md) in `Downloads\Zeigerleser-Unterlagen`, etwa Übungen mit Lösungsskizzen aus dem Kurs, nimmt der Helfer als Wissen dazu. Er zerlegt sie in Abschnitte und gibt Claude je Frage nur die mit, die zum gelesenen Text passen (zur zweiten Meinung etwas mehr). Liest die Texterkennung kaum etwas, gehen alle mit. Claude richtet sich bei Fachfragen dann nach diesen Unterlagen. Sie bleiben auf dem Rechner und gehen nur an Claude.
- Bibliotheken und Schrift kommen mit fester Version von cdn.jsdelivr.net, die Modelle der Texterkennung (PP-OCR, rund 10 MB, einmalig) mit Prüfsumme von huggingface.co.

## Entwickeln

Reines HTML, CSS und JavaScript, kein Build-Schritt.

```
python werkzeuge/server.py 8778
```

Danach `http://localhost:8778/` öffnen. `test.html` prüft Entzerrung, Zeigerverfolgung, Textauswertung, den Blick von der Seite und die KI-Anfragen gegen nachgebaute Dienste. Die Kamera geht im Browser nur über https oder auf localhost.

| Datei | Aufgabe |
|---|---|
| `js/bild.js` | Bildschirm und Einrichtungsmarken finden, entzerren, Ausschnitt an Textlücken ausrichten |
| `js/zeiger.js` | Mauszeiger verfolgen, nach Bewegung oder Farbe |
| `js/zeigerfrei.js` | Text unter dem Mauszeiger aus früheren Aufnahmen ergänzen |
| `js/lesen.js` | Texterkennung wählen (PP-OCR, ersatzweise Tesseract), Fragen erkennen, Schriftprobe |
| `js/leser-worker.js` | PP-OCR im Hintergrund: Zeilen finden und lesen, Unschärfe herausrechnen |
| `js/zeilen.js` | gelesene Felder zu Zeilen zusammensetzen, auch wenn sie schräg im Bild liegen, Arbeit auf Prozesse verteilen |
| `js/kamera.js` | Autofokus und Zoom der Handykamera |
| `js/scharf.js` | Hebt die schärfsten Kamerabilder der letzten Sekunde auf |
| `js/ki.js` | Anfragen an Claude: über den Helfer oder die Claude-API |
| `helfer/` | Claude-Helfer: lässt die Seite das installierte Claude Code fragen, dazu die Desktop-Verknüpfung |
| `js/verbindung.js` | Kopplung der Geräte, QR-Code |
| `js/szene.js` | nachgestellter Monitor und Seitenkamera für Probelauf und Prüfseite |
| `js/main.js` | Oberfläche und Ablauf |
