// Fixed dates and flexible venue credits. One claim per show; settlement consumes it once.
(function (K) {
  'use strict';
  const CASINO = 'HK Casino';
  const CENT = n => Math.round(n * 100) / 100;
  const DEFAULTS = { swing: 5, maxBundle: 10, delayChance: 20, conditionChance: 65, tradeDiscount: 5,
    counterMax: 10, counterChance: 70 };
  const conf = () => ({ ...DEFAULTS, ...K.conf.get('venueRental') });
  const rng = () => K.random();
  const chance = n => rng() * 100 < n;
  const states = s => s.venueRentals || { deals: {}, claims: {} };
  const writable = s => {
    const r = s.venueRentals ||= {};
    r.deals ||= {};
    r.claims ||= {};
    return r;
  };
  const guards = ['venueRentals/deals', 'venueRentals/claims'];
  const requestGuards = ['venueRentals/requests', 'game/currentShow'];
  // Match Wrestler-Verträge: one request per venue and current in-game week,
  // independent of requested date, package size, negotiation or signing.
  const requestWeek = m => K.rules.contract.week(m);
  const requestKey = (cityId, hallId) => JSON.stringify([cityId, hallId]);
  const requestedThisWeek = (state, cityId, hallId, m) =>
    state.venueRentals?.requests?.[requestKey(cityId, hallId)] === requestWeek(m);
  function rememberRequest(state, offer, m) {
    // Older, already-open offers have no request week. Conservatively count
    // them on closing in the current week; never touch signed legacy deals.
    const requests = (writable(state).requests ||= {});
    const key = requestKey(offer.venue.cityId, offer.venue.halle);
    if (!offer.requestWeek) requests[key] = requestWeek(m);
    else if (offer.requestWeek === requestWeek(m)) requests[key] = offer.requestWeek;
  }
  const dateId = d => d ? [d.year, d.month, d.day].join('/') : '';
  const week = d => d ? ((d.year * 12 + d.month) * 4 + d.week) : 0;
  const weekLabel = d => d ? `${K.MONTHS[d.month]}, Woche ${d.week}` : '–';
  const sameVenue = (a, b) => a.cityId === b.cityId && a.countryId === b.countryId && a.halle === b.halle;
  const claimOf = (state, key) => states(state).claims?.[String(key)];
  const dealsOf = state => Object.values(states(state).deals || {});
  const size = deal => deal.mode === 'fixed' ? 1 : deal.count;
  function usage(state, deal, ownKey) {
    const claims = Object.entries(states(state).claims || {}).filter(([key, c]) => c.dealId === deal.id &&
      (c.used || (Object.hasOwn(state.shows || {}, key) && key !== String(ownKey))));
    return {
      used: claims.filter(([, c]) => c.used).length,
      reserved: claims.filter(([, c]) => !c.used).length,
      free: Math.max(0, size(deal) - claims.length),
    };
  }
  function findVenue(state, cityId, hallId) {
    const country = K.mapVenues.available(state).find(c => c.cities.some(city => city.id === cityId));
    const city = country?.cities.find(c => c.id === cityId);
    const hall = city && K.mapVenues.halls(city).find(h => h.id === hallId);
    if (!hall) return null;
    return { venue: { countryId: country.id, cityId: city.id, land: country.name, stadt: city.name, halle: hall.id }, hall };
  }
  function resolve(state, venue) {
    const { city } = K.mapVenues.selection(venue, K.mapVenues.available(state));
    return city && findVenue(state, city.id, venue.halle);
  }
  function possible(state, show, venue) {
    const resolved = resolve(state, venue);
    if (!resolved) return [];
    if (resolved.venue.halle === CASINO) return [{ home: true, price: K.rules.show.HALLS[CASINO].rent.base }];
    const key = String(show.key), claim = claimOf(state, key);
    const list = dealsOf(state).filter(d => sameVenue(d.venue, resolved.venue) &&
      (d.mode !== 'fixed' || (d.showKey === key && dateId(d.date) === dateId(show.date))) &&
      usage(state, d, key).free > 0);
    return list.sort((a, b) => Number(b.id === claim?.dealId) - Number(a.id === claim?.dealId) ||
      Number(b.mode === 'fixed') - Number(a.mode === 'fixed') || a.signed - b.signed);
  }
  function settlement(state, show) {
    const options = possible(state, show, show.venue);
    if (options[0]?.home) return options[0];
    const c = claimOf(state, show.key);
    if (!c || c.used || !options.some(d => d.id === c.dealId)) return null;
    return options.find(d => d.id === c.dealId);
  }
  function assign(state, show, venue, id) {
    const key = String(show.key), row = state.shows[key];
    if (!row || row.ended || claimOf(state, key)?.used) throw new Error('Diese Show ist nicht mehr bearbeitbar.');
    const current = resolve(state, venue);
    if (!current) throw new Error('Dieser Veranstaltungsort ist nicht verfügbar.');
    const options = possible(state, show, current.venue);
    const choice = id ? options.find(d => d.id === id) : options[0];
    if (!choice) throw new Error('Für diese Show ist keine Nutzung mehr frei.');
    const ledger = writable(state);
    if (choice.home) delete ledger.claims[key];
    else ledger.claims[key] = { dealId: choice.id, used: false };
    row.venue = current.venue;
  }
  function consume(state, show, expected) {
    if (state.shows[String(show.key)]?.ended) throw new Error('Diese Show wurde bereits abgerechnet.');
    const deal = settlement(state, show);
    if (!deal || deal.id !== expected.id || deal.price !== expected.price) throw new Error('Die Hallenmiete hat sich geändert. Bitte prüfe die Card.');
    if (!deal.home) writable(state).claims[String(show.key)] = { dealId: deal.id, used: true };
  }
  function quote(state, form, m) {
    const c = conf(), loc = findVenue(state, form.cityId, form.hallId);
    if (!loc || form.hallId === CASINO) throw new Error('Bitte eine freigeschaltete Halle wählen.');
    if (state.game?.currentShow != null && String(state.game.currentShow) !== String(m.currentShow))
      throw new Error('Die Spielwoche hat sich geändert. Bitte versuche es erneut.');
    if (requestedThisWeek(state, form.cityId, form.hallId, m))
      throw new Error('Für diese Halle wurde in dieser Spielwoche bereits ein Angebot eingeholt. Nächster Versuch ab der nächsten Spielwoche.');
    if (!['fixed', 'bundle'].includes(form.mode)) throw new Error('Bitte eine Vertragsart auswählen.');
    const consent = (slot, fallback = '') => K.idbDrawSlot?.(slot, m, {
      show: loc.venue.stadt, contract: { price: loc.hall.price || K.rules.show.HALLS[form.hallId].rent.base, duration: form.mode },
    })?.text || fallback;
    let date = null, showKey = null, count = 1, terms = [];
    if (form.mode === 'fixed') {
      let show = m.shows.find(s => !s.ended && String(s.key) === form.showKey);
      if (!show) throw new Error('Bitte eine noch offene Show auswählen.');
      const alternate = chance(c.delayChance) && m.shows.find(s => !s.ended &&
        (s.series || s.type) === (show.series || show.type) &&
        s.date.dow === show.date.dow && week(s.date) === week(show.date) + 1);
      const original = show;
      if (alternate) {
        show = alternate;
        terms.push(consent('venueRental.delay', 'Der angefragte Termin ist nicht frei.') + ' Ersatztermin: ' + weekLabel(show.date) + '.');
      }
      date = { ...show.date }; showKey = String(show.key);
      if (show !== original) terms.push('Angefragt: ' + weekLabel(original.date) + '.');
    } else {
      count = Number(form.count);
      if (!Number.isSafeInteger(count) || count < 2 || count > c.maxBundle) throw new Error(`Bitte 2 bis ${c.maxBundle} Nutzungen wählen.`);
    }
    const base = K.rules.show.HALLS[form.hallId].rent.base;
    let price = CENT(base * (1 + (rng() * 2 - 1) * c.swing / 100));
    if (chance(c.conditionChance)) {
      const option = chance(50) ? 'positive' : 'negative';
      const condition = consent('venueRental.' + option);
      if (condition) {
        terms.push(condition);
        if (option === 'negative') price = CENT(price * (1 - c.tradeDiscount / 100));
      }
    }
    const offer = { id: crypto.randomUUID(), mode: form.mode, venue: loc.venue, hallName: loc.hall.label, date, showKey, count,
      price, terms, counter: null, requestWeek: requestWeek(m) };
    rememberRequest(state, offer, m);
    return offer;
  }
  function counter(offer, rawPrice) {
    const c = conf(), price = CENT(Number(rawPrice));
    if (offer.counter) throw new Error('Dieses Angebot wurde bereits nachverhandelt.');
    if (!Number.isFinite(price) || price < 0 || price >= offer.price || price < CENT(offer.price * (1 - c.counterMax / 100)))
      throw new Error(`Das Gegenangebot muss unter der angebotenen Miete liegen, höchstens ${c.counterMax} % darunter.`);
    const agreed = chance(c.counterChance);
    return { ...offer, counter: { price, agreed }, price: agreed ? price : offer.price };
  }
  function sign(state, offer, m) {
    if (!resolve(state, offer.venue)) throw new Error('Dieser Veranstaltungsort ist nicht mehr verfügbar.');
    const r = writable(state);
    if (r.deals[offer.id]) throw new Error('Dieser Mietvertrag ist schon abgeschlossen.');
    if (offer.mode === 'fixed') {
      const show = m.shows.find(s => String(s.key) === offer.showKey);
      if (!show || show.ended || state.shows[offer.showKey]?.ended || dateId(show.date) !== dateId(offer.date))
        throw new Error('Der angebotene Showtermin hat sich geändert.');
      if (dealsOf(state).some(d => d.mode === 'fixed' && d.showKey === offer.showKey && dateId(d.date) === dateId(offer.date) && sameVenue(d.venue, offer.venue)))
        throw new Error('Für diese Halle und Show gibt es bereits eine Zusage.');
    }
    rememberRequest(state, offer, m);
    r.deals[offer.id] = { ...offer, signed: Date.now() };
    return r.deals[offer.id];
  }
  K.venueRental = { CASINO, conf, defaults: DEFAULTS, guards, dealsOf, usage, findVenue, possible, claimOf,
    settlement, assign, consume, quote, counter, sign, weekLabel, requestGuards, requestedThisWeek, rememberRequest };
})(window.KHW);
