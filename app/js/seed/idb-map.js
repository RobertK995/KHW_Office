// Editierbare Kontaktnamen (Orts-ID | Name) und Texte für Map-Überraschungsmails.
(function (K) {
  'use strict';
  const list = (name, texts) => ({ name, entries: texts.map(text => ({ text })) });
  (K.IDB_SEEDS = K.IDB_SEEDS || []).push({ key: 'map-v1', lists: [
    list('Map: Kontaktnamen', [
      'aachen | Lara Weber', 'dortmund | Jonas Richter', 'kassel | Mia Hoffmann',
      'wuerzburg | Paul Fischer', 'konstanz | Nina Bauer', 'rosenheim | Sofia Wolf',
      'magdeburg | Max Becker', 'dresden | Anna Wagner', 'frankfurt-oder | Ali Schneider',
    ]),
    list('Map: Überraschungsmails', [
      'Für eine Freigabe ist es noch zu früh. Dafür laden wir euch zum nächsten lokalen Wrestling-Abend ein.',
      'Wir können euch noch keine Freigabe zusagen. Als kleine Überraschung schicken wir euch einen Blick hinter die Kulissen unseres nächsten Events.',
    ]),
  ] });
})(window.KHW);
