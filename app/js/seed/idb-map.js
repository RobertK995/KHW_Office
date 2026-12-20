// Editierbare Ideen für Map-Überraschungsmails.
(function (K) {
  'use strict';
  const list = (name, texts) => ({ name, entries: texts.map(text => ({ text })) });
  (K.IDB_SEEDS = K.IDB_SEEDS || []).push({ key: 'map-v1', lists: [
    list('Map: Überraschungsmails', [
      'Für eine Freigabe ist es noch zu früh. Dafür laden wir euch zum nächsten lokalen Wrestling-Abend ein.',
      'Wir können euch noch keine Freigabe zusagen. Als kleine Überraschung schicken wir euch einen Blick hinter die Kulissen unseres nächsten Events.',
    ]),
  ] });
})(window.KHW);
