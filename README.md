# Powder Riot

Arcade-Snowboarding im Browser: hohes Tempo, weite Sprünge und Tricks, die kein Mensch stehen kann. 3D mit Three.js (WebGL 2), ohne Build-Schritt und ohne externe Aufrufe.

**Spielen:** https://luckyislevin.github.io/powder-riot/

![Vorschau](icons/vorschau.jpg)

## Steuerung

| | Tastatur | Touch | Gamepad |
|---|---|---|---|
| Lenken, in der Luft drehen | ← → / A D | linke Hälfte ziehen | Stick |
| Ducken oder bremsen, in der Luft Salto | ↑ ↓ / W S | linke Hälfte ziehen | Stick |
| Sprung (halten, an der Kante loslassen) | Leertaste | Sprung | A / ✕ |
| Griff, je nach Richtung ein anderer | J / E | Griff | B, Y, L1, R1 |
| Boost, in der Luft Über-Trick | Umschalt / K | Boost | X / □, R2 |
| Pause, Ton | Esc / P, M | Pauseknopf | Start |

Tricks füllen die Leiste. Ist sie voll, sind Über-Tricks frei. Jeder gestandene Über-Trick bringt einen Buchstaben, mit GAUDI gibt es unbegrenzten Boost bis ins Ziel.

## Entwickeln

- Lokal starten: `npm start`, dann `http://localhost:8080`
- Physiktest: `npm install && npm test`. KI-Fahrer fahren alle Strecken ohne Browser ab.
- Testschalter in der URL: `?bot` (KI spielt), `?berg=0…2`, `?q=niedrig|hoch`

| Datei | Inhalt |
|---|---|
| `js/strecke.js` | Strecken als Abschnittslisten, Gelände, Schanzen, Rails |
| `js/physik.js` | Fahrphysik mit 120 Hz, Luft, Rails, Sturz, Wertung |
| `js/tricks.js` | Griffe, Über-Tricks, Punkte |
| `js/ki.js` | Gegner, sie nutzen dieselbe Physik |
| `js/figur.js` | Fahrerfigur, Posen, inverse Kinematik, Ragdoll |
| `js/himmel.js` | Stimmungen, Bergpanorama, Dunst |
| `js/welt.js` | Schnee, Bäume, Tore, Zuschauer, Gondeln |
| `js/effekte.js` | Partikel, Spuren, Nachbearbeitung |
| `js/ton.js` | Musik und Effekte per Web Audio |
| `js/eingabe.js`, `js/spiel.js` | Steuerung, Kamera, Menü, Ablauf |

## Lizenzen

[Three.js](vendor/LICENSE-three) (MIT), Schrift [Barlow Condensed](fonts/LICENSE) (OFL). Three.js und Schrift liegen im Repo.
