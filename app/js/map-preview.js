// Regelwerk → Map: exakte Erwartungswerte, ohne Kontakte zu verbrauchen
// oder den Spielstand / Zufallsgenerator zu verändern.
(function (K) {
  'use strict';
  const rules = () => K.mapRules;
  const sum = xs => xs.reduce((a, b) => a + b, 0);
  // Bei gleichverteilter Reihenfolge hat jeder noch offene Kontakt dieselbe
  // Chance, an einem bestimmten Versuch an der Reihe zu sein. Der letzte
  // Versuch ist in der Spielregel immer erfolgreich.
  function estimate(quotes, p, skill) {
    const n = quotes.length, cost = sum(quotes.map(q => q.cost));
    if (!n) return { attempts: 0, skill: 0, money: 0, maxSkill: 0, maxMoney: 0 };
    let expected = 0, reach = 1;
    for (let i = 0; i < n; i++) { expected += reach; reach *= 1 - p; }
    return {
      attempts: expected, skill: expected * skill, money: expected * cost / n,
      maxSkill: p === 1 ? skill : n * skill,
      maxMoney: p === 1 ? Math.max(...quotes.map(q => q.cost)) : cost,
    };
  }
  function area(state, group, c = rules().config()) {
    const r = rules(), done = r.contactHistory(state, group);
    const open = r.unlocked(state, group);
    const left = group.contacts.filter(([id]) => !done.some(a => a.contact === id));
    // countryOpen ist für einen zukünftigen Kostenplan bewusst nicht nötig:
    // die Quest kann erst nach Öffnung des Landes abgeschlossen werden.
    const pending = !open && r.forGroup(state, group.id).some(a =>
      a.outcome === 'surprise' && group.contacts.some(([id]) => id === a.contact));
    const quotes = open ? [] : left.map(([id]) => r.quote(group, id, c));
    const direct = estimate(quotes, c.success / 100, c.skillCost);
    // Szenario: Jede Quest wird sofort erfolgreich abgeschlossen.
    // Es gibt dafür keine weitere Kontaktgebühr; mögliche Questkosten fehlen,
    // da sie frei definierbare Spielaufgaben sind.
    const withQuest = estimate(pending ? [] : quotes, (c.success + c.surprise) / 100, c.skillCost);
    const next = quotes.length === 0 ? null : quotes.length === 1
      ? { success: 100, surprise: 0, failure: 0 }
      : { success: c.success, surprise: c.surprise, failure: 100 - c.success - c.surprise };
    return { id: group.id, name: group.name, open, pending, contacts: group.contacts.length,
      left: open ? 0 : quotes.length, done: group.contacts.length - left.length,
      next, direct, withQuest, blocked: !open && !quotes.length };
  }
  function forecast(state, catalog = K.mapCatalog, c = rules().config()) {
    const totals = (items, mode) => Object.fromEntries(
      ['attempts', 'skill', 'money', 'maxSkill', 'maxMoney'].map(key =>
        [key, sum(items.map(a => a[mode][key]))]));
    return catalog.countries.map(country => {
      const areas = catalog.countryGroups(country.id).map(g => area(state, g, c));
      return { id: country.id, name: country.name, accessible: rules().countryOpen(state, country.id),
        areas, open: areas.filter(a => a.open).length,
        direct: totals(areas, 'direct'), withQuest: totals(areas, 'withQuest'),
        blocked: areas.some(a => a.blocked), blockedNoQuest: areas.some(a => a.blocked && !a.pending) };
    });
  }
  function render() {
    if (!K.mapCatalog || !K.store?.state) return '';
    const c = rules().config(), countries = forecast(K.store.state, K.mapCatalog, c);
    const { esc, eur, fmt } = K;
    const names = K.conf.get('map').names || {};
    const label = a => esc((typeof names[a.id] === 'string' && names[a.id].trim()) || a.name);
    const budget = (a, max = false) => `${fmt(max ? a.maxSkill : a.skill)} SP · ${eur(max ? a.maxMoney : a.money, true)}`;
    const detail = a => `<b>${budget(a)}</b><br><small>${fmt(a.attempts, 1)} Kontakte Ø</small>`;
    const rows = countries.map(country => {
      const rows = country.areas.map(a => `<tr>
        <td><b>${label(a)}</b><br><small>${a.open ? 'Freigeschaltet' : a.pending ? 'Quest offen' : 'Gesperrt'}</small></td>
        <td>${a.open ? '–' : `${a.left} von ${a.contacts}`}</td>
        <td>${a.next ? (a.next.success === 100 ? '<b>100 % Erfolg</b>' : `${fmt(a.next.success)} % Erfolg<br><small>${fmt(a.next.surprise)} % Quest · ${fmt(a.next.failure)} % Absage</small>`) : '–'}</td>
        <td>${a.blocked ? '<small>Kein Kontakt übrig</small>' : detail(a.direct)}</td>
        <td>${a.blocked && !a.pending ? '–' : detail(a.withQuest)}</td>
        <td>${a.open ? '–' : a.blocked ? '–' : budget(a.direct, true)}</td></tr>`).join('');
      return `<details class="rw-hall" data-map-preview-country="${esc(country.id)}" ${(K.state.rwMapCountry || countries[0]?.id) === country.id ? 'open' : ''}>
        <summary><b>${label(country)}</b><small>${country.open}/${country.areas.length} Gebiete frei · ${country.accessible ? 'verfügbar' : 'Land gesperrt'} · ${country.blocked ? 'Kontaktbestand prüfen' : 'Ø ' + budget(country.direct)}</small><span class="ms" aria-hidden="true">expand_more</span></summary>
        <div class="rw-rows"><div class="table-wrap"><table class="table rw-table"><thead><tr>
          <th>Gebiet</th><th>Kontakte übrig</th><th>Nächster Wurf</th><th>Ø ohne Quest</th><th>Ø mit Quest</th><th>Max. ohne Quest</th>
        </tr></thead><tbody>${rows}</tbody><tfoot><tr>
          <th>Summe</th><td></td><td></td><td>${country.blocked ? 'Nicht bestimmbar' : detail(country.direct)}</td>
          <td>${country.blockedNoQuest ? 'Nicht bestimmbar' : detail(country.withQuest)}</td><td>${country.blocked ? '–' : budget(country.direct, true)}</td>
        </tr></tfoot></table></div></div></details>`;
    }).join('');
    return `<section class="card rw-card" id="rw-map-preview"><header class="card-h"><h3><span class="ms">calculate</span>Expansionsvorschau</h3></header>
      <div class="card-b"><p class="hint">Ausgehend vom aktuellen Spielstand: bereits freie Gebiete und bezahlte Kontakte kosten hier nichts mehr. Die Vorschau berechnet die erwarteten restlichen Ausgaben anhand der tatsächlichen Kontaktpreise (SP = Skillpunkte) bei zufälliger Kontaktreihenfolge. Der letzte freie Kontakt gelingt garantiert.</p>
      <p class="hint">Ohne Quest = auch nach Überraschungen weiter kontaktieren. Mit Quest = jede neue oder noch offene Quest erfolgreich erledigen, ohne weitere Kontaktgebühr. Mögliche Kosten der frei gestaltbaren Aufgaben sind nicht enthalten. Gesperrte Länder sind ein Ausblick für später.</p>
      ${rows}</div></section>`;
  }
  K.rulePreview ||= {};
  K.rulePreview.map = render;
  K.mapPreview = { area, forecast, estimate };
})(window.KHW);
