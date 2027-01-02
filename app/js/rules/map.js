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
  const successBefore = (state, id, layout) => forGroup(state, id)
    .some(a => a.outcome === 'success' && (a.mapLayout || 1) < layout);
  const contactHistory = (state, group) => {
    const ids = new Set(group.contacts.map(([id]) => id));
    const done = attempts(state).filter(a => ids.has(a.contact));
    if (ids.size && !unlocked(state, group) && [...ids].every(id => done.some(a => a.contact === id))) {
      // If a border change inherited every contact as already tried, leave
      // one moved contact available for the guaranteed final attempt.
      const own = forGroup(state, group.id);
      const retry = [...ids].reverse().find(id => !own.some(a => a.contact === id));
      if (retry) return done.filter(a => a.contact !== retry);
    }
    return done;
  };
  const unlocked = (state, group) => group.startOpen || !!state.map?.[group.id]?.questUnlock || successIn(state, group.id) ||
    (group.id === 'land-3-gebiet-3' && successBefore(state, 'land-3-gebiet-2', 3)) ||
    (group.id === 'land-6-gebiet-1' && successIn(state, 'land-6-gebiet-4'));
  // Keep the next country open for saves that completed an older layout.
  function legacyComplete(state, id) {
    if (id === 'land-3') return successBefore(state, 'land-3-gebiet-1', 3) &&
      (successBefore(state, 'land-3-gebiet-3', 3) || successBefore(state, 'land-3-gebiet-2', 3));
    return id === 'land-5' &&
      [1, 2, 3].every(n => successBefore(state, id + '-gebiet-' + n, 2));
  }
  function countryOpen(state, id) {
    const catalog = K.mapCatalog;
    const index = catalog.countries.findIndex(c => c.id === id);
    if (index < 0) return false;
    return catalog.countries.slice(0, index).every(c => {
      const groups = catalog.countryGroups(c.id);
      return groups.length > 0 && (groups.every(g => unlocked(state, g)) || legacyComplete(state, c.id));
    });
  }
  // A quest belongs to the territory mentioned in the original mail. A
  // surprise stores no unlock itself, and completing it makes no new attempt.
  const questAvailable = (state, group, id) => !unlocked(state, group) && countryOpen(state, group.country || 'de') &&
    group.contacts.some(([contact]) => contact === id) &&
    forGroup(state, group.id).some(a => a.contact === id && a.outcome === 'surprise');
  function finishQuest(group, id) {
    if (!questAvailable(K.store.state, group, id)) return false;
    let done = false;
    K.store.update(state => {
      if (!questAvailable(state, group, id)) return;
      const area = state.map[group.id];
      state.map = { ...state.map, [group.id]: { ...area, questUnlock: { contact: id, at: Date.now() } } };
      done = true;
    });
    return done;
  }
  const outcome = (v, isLast, roll) => isLast || roll < v.success ? 'success' : roll < v.success + v.surprise ? 'surprise' : 'failure';
  const notices = state => attempts(state).filter(a => a.mail && !a.mailDeleted).map(a => a.mail);
  const findNotice = (state, id) => notices(state).find(mail => mail.id === id);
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
  // Context for IDB templates, resolved before the surprise mail is stored.
  function idbContext(group,id,name,quote,regionName) {
    const row=group.contacts.find(x=>x[0]===id);
    const country=K.mapCatalog.countries.find(c=>c.id===(group.country||'de'));
    const names=K.conf.get('map')?.names||{};
    const label=(key,fallback)=>String(names[key]||'').trim()||fallback;
    const cityRow=group.cities.find(x=>x[1]===row?.[1]);
    return {name,groupId:group.id,countryId:country?.id,land:label(country?.id,country?.name),gebiet:regionName||label(group.id,group.name),
      stadt:label(cityRow?.[0],row?.[1]),rolle:row?.[3],
      kosten:K.eur?K.eur(quote.cost):String(quote.cost),skillpunkte:K.fmt?K.fmt(quote.skill):String(quote.skill)};
  }
  function attempt(group, id, name, model, expected, regionName = group.name) {
    return (K.idbCommit||((fn)=>{let r;K.store.update(st=>{r=fn(st);});return r;}))(state=>{
    const c = config(), done = contactHistory(state, group);
    if (!countryOpen(state, group.country || 'de')) return { error: 'Dieses Land ist noch gesperrt.' };
    if (unlocked(state, group) || done.some(a => a.contact === id) || !group.contacts.some(x => x[0] === id)) return { error: 'Dieser Kontakt ist nicht mehr verfügbar.' };
    const { cost, skill } = quote(group, id, c);
    if (!expected || expected.cost !== cost || expected.skill !== skill) return { error: 'Der Preis hat sich geändert. Bitte versuche es erneut.' };
    if (model.skillPoints < skill) return { error: 'Nicht genug Skillpunkte.' };
    if (Math.round(model.finance.balance * 100) / 100 < cost) return { error: 'Nicht genug Geld für diesen Kontakt.' };
    const left = group.contacts.filter(([key]) => !done.some(a => a.contact === key)).length;
    const result = outcome(c, left === 1, K.rand(100));
    const rec = { mapLayout: 3, contact: id, contactName: name, cost, skill, outcome: result, show: model.currentShow };
    if (result !== 'failure') {
      const drawn = result === 'surprise' && K.idbDrawSlot('map.surprise', model, {mapContact:idbContext(group,id,name,{cost,skill},regionName)});
      const idea = drawn && drawn.text || 'Heute ist noch keine Freigabe möglich. Dafür gibt es eine Einladung zum nächsten lokalen Wrestling-Abend.';
      rec.mail = { id: 'map-' + group.id + '-' + id, kind: 'mail', origin: 'map', status: 'done',
        created: model.curWeek, createdText: K.weekText(model.curWeek, model.curYear), who: name,
        title: result === 'success' ? `${regionName}: Gebiet freigeschaltet` : `${regionName}: Eine Überraschung`,
        turns: result === 'success' ? [{ who: 'ki', text: `Eure Anfrage war erfolgreich. Das Gebiet ${regionName} ist jetzt freigeschaltet.`, at: Date.now() }] : [] };
      if (result === 'surprise') Object.assign(rec.mail, { status: 'open', mapIdea: idea, mapRegion: regionName });
    }
    state.map = Object.assign({}, state.map);
    state.map[group.id] = { ...state.map[group.id], attempts: forGroup(state, group.id).concat(rec) };
    return rec;
    });
  }
  function deleteNotice(s, id) {
    for (const group of Object.values(s.map || {})) {
      const rec = (group.attempts || []).find(a => a.mail && a.mail.id === id);
      if (rec) { rec.mailDeleted = true; break; }
    }
  }
  K.mapRules = { config, attempts, forGroup, contactHistory, unlocked, countryOpen, questAvailable, finishQuest, outcome, notices, findNotice, quote, attempt, deleteNotice, idbContext };
})(window.KHW);
