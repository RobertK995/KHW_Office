// Map-Versuche stehen je Gebiet im gemeinsamen Spielstand. Kosten, Freischaltung
// und Postfach werden aus demselben Eintrag gelesen, statt getrennt gespeichert.
(function (K) {
  'use strict';
  const base = () => K.conf.defaults('map');
  const int = (v, fallback, min, max = Number.MAX_SAFE_INTEGER) => Number.isSafeInteger(v) && v >= min && v <= max ? v : fallback;
  const config = () => {
    const d = base(), v = K.conf.get('map') || d;
    const minCost = int(v.minCost, d.minCost, 0), maxCost = int(v.maxCost, d.maxCost, minCost);
    const success = int(v.success, d.success, 0, 100), surprise = Math.min(100 - success, int(v.surprise, d.surprise, 0, 100));
    return { skillCost: int(v.skillCost, d.skillCost, 0), minCost: Math.min(minCost, maxCost), maxCost, success, surprise };
  };
  const attempts = state => Object.values(state.map || {}).flatMap(a => a && Array.isArray(a.attempts) ? a.attempts : []);
  const forGroup = (state, id) => ((state.map || {})[id] || {}).attempts || [];
  const unlocked = (state, group) => group.startOpen || forGroup(state, group.id).some(a => a.outcome === 'success');
  const outcome = (v, isLast, roll) => isLast || roll < v.success ? 'success' : roll < v.success + v.surprise ? 'surprise' : 'failure';
  const notices = state => attempts(state).filter(a => a.mail && !a.mailDeleted).map(a => a.mail);
  const findNotice = (state, id) => notices(state).find(mail => mail.id === id);
  const contactName = (id, fallback) => {
    const names = K.idbApi && K.idbApi.slotEntries('map.names') || [];
    const key = id.toLowerCase();
    for (const e of names) {
      const i = e.text.indexOf('|');
      if (i > 0 && e.text.slice(0, i).trim().toLowerCase() === key) return e.text.slice(i + 1).trim() || fallback;
    }
    return fallback;
  };
  function attempt(group, id, name, model) {
    const state = K.store.state, c = config(), done = forGroup(state, group.id);
    if (unlocked(state, group) || done.some(a => a.contact === id) || !group.contacts.some(x => x[0] === id)) return { error: 'Dieser Kontakt ist nicht mehr verfügbar.' };
    if (model.skillPoints < c.skillCost) return { error: 'Nicht genug Skillpunkte.' };
    if (model.finance.balance < c.maxCost) return { error: 'Für diesen Versuch muss der Höchstbetrag verfügbar sein.' };
    const cost = c.minCost + K.rand(c.maxCost - c.minCost + 1);
    const result = outcome(c, done.length === group.contacts.length - 1, K.rand(100));
    const rec = { contact: id, contactName: name, cost, skill: c.skillCost, outcome: result, show: model.currentShow };
    if (result !== 'failure') {
      const drawn = result === 'surprise' && K.idbDrawSlot('map.surprise', model);
      const idea = drawn && drawn.text || 'Heute ist noch keine Freigabe möglich. Dafür gibt es eine Einladung zum nächsten lokalen Wrestling-Abend.';
      rec.mail = { id: 'map-' + group.id + '-' + id, kind: 'mail', origin: 'map', status: 'done',
        created: model.curWeek, createdText: K.weekText(model.curWeek, model.curYear), who: name,
        title: result === 'success' ? `${group.name}: Gebiet freigeschaltet` : `${group.name}: Eine Überraschung`,
        turns: result === 'success' ? [{ who: 'ki', text: `Eure Anfrage war erfolgreich. Das Gebiet ${group.name} ist jetzt freigeschaltet.`, at: Date.now() }] : [] };
      if (result === 'surprise') Object.assign(rec.mail, { mapIdea: idea, mapRegion: group.name });
    }
    K.store.update(s => {
      s.map = Object.assign({}, s.map);
      s.map[group.id] = { attempts: done.concat(rec) };
    });
    return rec;
  }
  function deleteNotice(s, id) {
    for (const group of Object.values(s.map || {})) {
      const rec = (group.attempts || []).find(a => a.mail && a.mail.id === id);
      if (rec) { rec.mailDeleted = true; break; }
    }
  }
  K.mapRules = { config, attempts, forGroup, unlocked, outcome, notices, findNotice, contactName, attempt, deleteNotice };
})(window.KHW);
