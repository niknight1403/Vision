# Vision Cockpit (Android)

Das Cockpit verwendet den vorhandenen Expo-Client und dessen API. Die **Übersicht**
zeigt bis zu drei geladene Funde; **Funde** zeigt dieselbe Abfrage vollständig
(bis zu 50 Ergebnisse) und **Konto** bietet die Abmeldung. Die gewählte Zeile
und die anschließende Fundansicht sind getrennt: Erst dort wird die
HTTPS-Bildadresse erfasst und die Analyse tatsächlich angefordert.

Die Farbbadges stammen aus dem letzten Task- und Verbindungsstatus. „Bereit“
bedeutet, dass für den Kandidaten in dieser Sitzung noch kein Analyseauftrag
vorliegt; es bedeutet weder, dass ein Bild bereits geprüft wurde, noch dass
eine Analyse erfolgreich war. Offline- und Statusfehler werden separat
angezeigt. Der Client verwendet weiterhin das bestehende Polling; die Tabliste
unterbricht laufende Analysen nicht. Marktbewertungen bleiben von den
vorhandenen Belegen und Freigaben abhängig.

Das Kopfdesign nutzt zwei lokale Ausschnitte des Cockpit-Entwurfs.
Die Beispieldaten und Produktbilder der Designstudie wurden nicht in die
Produktivoberfläche übernommen.

```sh
npm ci
npm run typecheck --workspace @autonomagent/mobile
npm run test --workspace @autonomagent/mobile
cd apps/mobile
npx expo export --platform android
```

Für die native Abnahme einen Testserver über `EXPO_PUBLIC_API_URL` konfigurieren.
Anmeldung, Auswahl, Statuswechsel, Offline-Zustand, Abmeldung und Darstellung
bei erhöhter Schriftgröße auf einem Android-Gerät bzw. -Emulator prüfen.
