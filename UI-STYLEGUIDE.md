# KHW Office – UI-Styleguide

Grundlage ist die bestehende Oberfläche „Feld“ (kein neues Designsystem). Für künftige Änderungen zuerst die vorhandene Komponente suchen und wiederverwenden. Gestaltung und Bedienung sollen sich über die App hinweg gleich anfühlen. Ausnahmen sind bewusst simulierte externe Websites.

## 1. Design-Tokens

Quelle: `app/css/app.css`, `:root`. Farben und gemeinsame Größen ausschließlich dort beziehen; keine neuen hartcodierten Akzentfarben für einzelne Funktionen.

- Hintergrund: `--bg` (#1f1e16), `--bg-img` (dezente Schimmer). Flächen: `--surface`, `--surface-2`, `--surface-3`, `--solid`.
- Text: `--text` (#f1eee6), sekundäre Inhalte `--muted` (#a8a294). Linien: `--line`, `--outline`, `--card-border`.
- Orange `--accent` (#f58a5c): Hauptaktion, aktive Auswahl, Hervorhebung; `--accent-soft` für zurückhaltende Flächen. Blau `--accent-2` (#74acdc): Nebenaktion, Link und Fokus.
- Showfarben (`--tryout`, `--lucky`, `--ppv`, `--weekly`) als dezente Flächen und Chips; keine farbigen Randstreifen. Bedeutung (`--ok`, `--bad`) nur dort, wo die App bereits tatsächlich Erfolg/Fehler markiert, nicht als neues Ampelsystem.
- Inter für UI (14 px/1,45 Grundschrift), Bricolage Grotesque für Display, Roboto Mono für technische Zahlen. Material Symbols Rounded für Icons (`.ms`/`.ms.sm`). Google Fonts wie bisher laden.
- Radien: Karten `--radius` (18 px), Buttons `--btn-radius` (10 px), Symbolbuttons rund. Abstand, Schriften und Größen aus vorhandenen `.card`, `.toolbar`, `.grid`, `.ro` und `.actions` ableiten.

## 2. Struktur und Navigation

- App-Gerüst: Seitenleiste, Topbar mit Breadcrumb und Suche, Seitentitel + Untertitel. `K.NAV` und `K.views` (`views.js`, weitere Module), Routing in `main.js`.
- Neue Unterbereiche über `.seg.rw-tabs` wie Vertrag → Wrestler-Verträge/Hallenmiete. `data-set`/`data-value`, aktive Klasse `.on`, `aria-pressed`. Reiter sind Ansichts-Zustand pro Tab, kein gemeinsamer Spielstand. Standardansicht bleibt der bekannte erste Reiter.
- Wiederverwendbare Karten und Listen über `K.ui.card`, `chip`, `tier`, `align`, `wl`, `wlList`, `kv`, `empty`. Namen über `wl`/`wlList` verbinden die Kartei; keine abweichenden eigenen Links.
- Tabellen `.table`, `.table-wrap`, `.num` für Zahlen; bestehende sortierbare Spalten und Drag-and-Drop der Datenbank beibehalten. Nur die Wrestler-Datenbank darf die volle verfügbare Breite ausschöpfen; andere Seiten behalten ihre gewohnte Begrenzung. Bei zu schmaler Fläche lieber vorhandenen Tabellen-Scroll nutzen als ein zweites Layout einzuführen.
- IDB-Variablen sind im Editor über drei Reiter gruppiert: Allgemein, Vertrag, Bezug auf Absender. Die Gruppierung ist rein visuell; bestehende Token und deren Auflösung bleiben kompatibel. Vorschau mit gekennzeichnetem, automatisch oder manuell gewähltem Beispielkontext (Vertrag/Absender); keine fingierten Treffer für echte Ziehungen. Kontextabhängige Einträge ohne passenden Datensatz überspringen. Einmalige Einträge werden erst bei bestätigtem Einsatz im verbundenen Spielstand verbraucht, nie durch die Vorschau oder den Testmodus.
- Listen-Zuordnung: Bereichsüberschrift deutlich hervorgehoben, Kombinationen als eigene Zwischenüberschrift, Verwendungen und zugeordnete Listen jeweils zurückhaltender. Keine zusätzliche Akzentfarbe; Abstände und vorhandene Linien strukturieren die Ebenen.

## 3. Eingabe und Interaktion

- Normale Felder `.field`; beschriftete Felder über `.ro` und bestehenden Feldaufbau. `select.field` wird über `ui-select.js` in den App-Dropdown umgewandelt; Label ist keine zweite native Auswahlliste. Platzhalter nicht als wählbare Option verwenden, sofern er keine tatsächliche Auswahl ist. Suche in Namensfeldern über `data-suggest`, Mehrfachauswahl analog Card.
- Primäraktion `.btn.primary`, Nebenaktion `.btn.tonal`, leise Aktionen `.btn.text`, Symbolaktion `.btn.icon`. Icon innerhalb des Buttons; deaktivierte Aktion mit Grund, nicht durch wechselnde Gestaltung. Keine konkurrierenden Primäraktionen.
- Dialoge: `K.dialog.confirm` und `K.dialog.form` (`dialog.js`), nicht native Browser-Popups. Lösch-/Entlassungsaktionen bewusst bestätigen; Erläuterung der Folgen und ggf. `danger`. Rückmeldung mit `K.toast`. Keine unnötigen Dialoge für reversible Ansichtsauswahl.
- Kartei/Profil: bestehender Drawer mit `.scrim`. Kennzahlen als `.kpis.mini`, zusätzliche Details in `.more`. Das normale Profil dient der Ansicht; die Entlassungsaktion gehört neben den Wrestlernamen in die Datenbank und nutzt weiterhin den Bestätigungsdialog. Admin-Optionen separat im `.admin-edit`-Abschnitt und zusätzlich in den Event-Handlern prüfen.
- Gemeinsame Änderungen über `K.store.update` bzw. bestehende transaktionale Abrechnung, anschließend `K.rebuild`; keine UI-only-Kopie für gemeinsame Felder. Ansichtsfilter lokal belassen. Regelwerk `K.conf` je Bereich, `rw-row` und bestehende Feld-Helfer; simulierte Vorschau rein lesend.

## 4. Diagramme und Status

- Kleine Liniengrafiken folgen dem Profil-Muster `.elo-curve`: ruhige sekundäre Fläche, wenig Beschriftung, klare Kennzahl oben. Elo-Verlauf als historische Zusatzansicht; Momentum feste Skala −100 bis +100 mit Nulllinie und gedämpftem Orange. Keine grellen Rot-Grün-Kurven.
- Signierte Zahlen (+/−) und klare Texte statt alleiniger Farbunterschiede. Keine neue visuelle Sonderbehandlung für Momentum im Würfelbutton; Grund in derselben vorhandenen Beschreibung.
- Gesperrte/aktive Map-Bereiche anhand bestehender Flächen/Schraffuren darstellen, keine weißen Auswahlrahmen oder dekorativen Sterne ergänzen.

## 5. Externe Websites und Prüfung

`css/skins.css` ist ausschließlich für die simulierten Fremdseiten (Klinik, Bank, Mail, News, KHW+ usw.); `K.frame` und vorhandene Markup-Klassen wiederverwenden. Globale KHW-Farben und Navigation nicht für einen einzelnen Skin ändern.

Keine allgemeine Neugestaltung bei einem Feature-Patch. Vor Veröffentlichung normale und Admin-Ansicht im Browser mit Beispieldaten prüfen, ältere Spielstände unverändert laden, Realtime-Abgleich und Testmodus berücksichtigen. Keine KI-Live-Anfragen oder Produktionsspielstand für Tests nötig. Für eine neue Regel passende Vorschau und Regressionstest ergänzen.
