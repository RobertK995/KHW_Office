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
  const successIn = (state, id) => forGroup(state, id).some(a => a.outcome === 'success');
  const unlocked = (state, group) => group.startOpen || successIn(state, group.id) ||
    (group.id === 'land-3-gebiet-3' && successIn(state, 'land-3-gebiet-2'));
  // Old saves had three territories. Countries already earned stay available;
  // new progress must satisfy all of the new zones.
  const legacyComplete = (state, id) => ['land-5', 'land-6'].includes(id) &&
    [1, 2, 3].every(n => forGroup(state, id + '-gebiet-' + n).some(a => a.outcome === 'success' && !a.mapLayout));
  function countryOpen(state, id) {
    const catalog = K.mapCatalog;
    const index = catalog.countries.findIndex(c => c.id === id);
    if (index < 0) return false;
    return catalog.countries.slice(0, index).every(c => {
      const groups = catalog.countryGroups(c.id);
      return groups.length > 0 && (groups.every(g => unlocked(state, g)) || legacyComplete(state, c.id));
    });
  }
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
  // Ein reproduzierbarer Zufallspreis je Kontakt. Beide Spieler sehen denselben
  // Betrag; Aufrufen, Neuladen und der Bestätigungsdialog würfeln nicht neu.
  function quote(group, id, c = config()) {
    let seed = 2166136261;
    for (const char of 'map-contact-v1:' + group.id + ':' + id) {
      seed = Math.imul(seed ^ char.charCodeAt(0), 16777619);
    }
    seed = Math.imul(seed ^ (seed >>> 16), 0x85ebca6b);
    seed = Math.imul(seed ^ (seed >>> 13), 0xc2b2ae35);
    const unit = ((seed ^ (seed >>> 16)) >>> 0) / 4294967296;
    return { cost: c.minCost + Math.floor(unit * (c.maxCost - c.minCost + 1)), skill: c.skillCost };
  }
  function attempt(group, id, name, model, expected, regionName = group.name) {
    const state = K.store.state, c = config(), done = forGroup(state, group.id);
    if (!countryOpen(state, group.country || 'de')) return { error: 'Dieses Land ist noch gesperrt.' };
    if (unlocked(state, group) || done.some(a => a.contact === id) || !group.contacts.some(x => x[0] === id)) return { error: 'Dieser Kontakt ist nicht mehr verfügbar.' };
    const { cost, skill } = quote(group, id, c);
    if (!expected || expected.cost !== cost || expected.skill !== skill) return { error: 'Der Preis hat sich geändert. Bitte versuche es erneut.' };
    if (model.skillPoints < skill) return { error: 'Nicht genug Skillpunkte.' };
    if (Math.round(model.finance.balance * 100) / 100 < cost) return { error: 'Nicht genug Geld für diesen Kontakt.' };
    const left = group.contacts.filter(([key]) => !done.some(a => a.contact === key)).length;
    const result = outcome(c, left === 1, K.rand(100));
    const rec = { mapLayout: 2, contact: id, contactName: name, cost, skill, outcome: result, show: model.currentShow };
    if (result !== 'failure') {
      const drawn = result === 'surprise' && K.idbDrawSlot('map.surprise', model);
      const idea = drawn && drawn.text || 'Heute ist noch keine Freigabe möglich. Dafür gibt es eine Einladung zum nächsten lokalen Wrestling-Abend.';
      rec.mail = { id: 'map-' + group.id + '-' + id, kind: 'mail', origin: 'map', status: 'done',
        created: model.curWeek, createdText: K.weekText(model.curWeek, model.curYear), who: name,
        title: result === 'success' ? `${regionName}: Gebiet freigeschaltet` : `${regionName}: Eine Überraschung`,
        turns: result === 'success' ? [{ who: 'ki', text: `Eure Anfrage war erfolgreich. Das Gebiet ${regionName} ist jetzt freigeschaltet.`, at: Date.now() }] : [] };
      if (result === 'surprise') Object.assign(rec.mail, { mapIdea: idea, mapRegion: regionName });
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
  K.mapRules = { config, attempts, forGroup, unlocked, countryOpen, outcome, notices, findNotice, contactName, quote, attempt, deleteNotice };
})(window.KHW);
