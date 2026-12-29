// Fixed dates and flexible venue credits. One claim per show; settlement consumes it once.
(function (K) {
  'use strict';
  const CASINO = 'HK Casino';
  const CENT = n => Math.round(n * 100) / 100;
  const DEFAULTS = { swing: 5, maxBundle: 10, delayChance: 20, conditionChance: 65, tradeDiscount: 5,
    counterMax: 10 };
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
  const requestGuards = ['venueRentals/requests', 'venueRentals/offers', 'drafts/venueRentOffer', 'game/currentShow'];
  // Match Wrestler-Verträge: one request per venue and current in-game week,
  // independent of requested date, package size, negotiation or signing.
  const requestWeek = m => K.rules.contract.week(m);
  const requestKey = (cityId, hallId) => JSON.stringify([cityId, hallId]);
  const keyOf = offer => requestKey(offer.venue.cityId, offer.venue.halle);
  const oldDraft = state => state.drafts?.venueRentOffer;
  const legacyCurrent = (state, m) => {
    const d = oldDraft(state);
    return d && (!d.requestWeek || d.requestWeek === requestWeek(m)) ? d : null;
  };
  function offerOf(state, cityId, hallId, m) {
    const key = requestKey(cityId, hallId);
    const stored=state.venueRentals?.offers?.[key];
    const d = stored?.requestWeek === requestWeek(m) ? stored : legacyCurrent(state,m);
    return d && keyOf(d) === key && (!d.requestWeek || d.requestWeek === requestWeek(m)) ? d : null;
  }
  const requestedThisWeek = (state, cityId, hallId, m) =>
    !!offerOf(state, cityId, hallId, m) || state.venueRentals?.requests?.[requestKey(cityId, hallId)] === requestWeek(m);
  const saveOffer = (state, offer) => ((writable(state).offers ||= {})[keyOf(offer)] = offer);
  function migrateLegacy(state, m) {
    const old = oldDraft(state);
    if (!old) return;
    if (legacyCurrent(state, m)) {
      const offer = {...old, requestWeek: requestWeek(m)};
      if (state.venueRentals?.offers?.[keyOf(offer)]?.requestWeek !== requestWeek(m)) saveOffer(state, offer);
      rememberRequest(state, offer, m);
    }
    delete state.drafts.venueRentOffer;
  }
  function assertWeek(state, m) {
    if (state.game?.currentShow != null && String(state.game.currentShow) !== String(m.currentShow))
      throw new Error('Die Spielwoche hat sich geändert. Bitte versuche es erneut.');
  }
  const rollsFor = m => (m.contract?.skills || []).map(s => ({name:s.name, lvl:s.lvl, roll: K.rand(41 - (s.lvl || 0) / 2)}));
  const pending = (d, now = Date.now()) => !!d?.answer?.pending && now - d.answer.pending.at < 120000;
  const activeOffer = d => !!d && !d.accepted && !d.discarded && d.answer?.outcome !== 'abbruch';
  function claimAnswer(offer, token, now=Date.now()) {
    if (!offer.answer?.placeholder || pending(offer,now))
      throw new Error('Die Antwort wird bereits geschrieben oder ist abgeschlossen.');
    if (offer.accepted || offer.discarded) throw new Error('Dieses Angebot ist abgeschlossen.');
    return {...offer, answer:{...offer.answer, pending:{token,at:now},error:null}};
  }
  function finishAnswer(offer, token, raw, error) {
    if (offer?.answer?.pending?.token !== token || offer.accepted || offer.discarded) return null;
    const a=offer.answer;
    if (error) return {...offer,answer:{...a,pending:null,error:String(error)}};
    const tag=String(raw || '').match(/\[Bedingungen:\s*([^\]]*)\]/i);
    const text=String(raw || '').replace(/\[(Bedingungen|Probe|Merken):[^\]]*\]/gi,'').trim();
    if (!text) return {...offer,answer:{...a,pending:null,error:'Leere KI-Antwort'}};
    // KI formuliert nur die Vereinbarung; Preis, Datum, Anzahl und Ausgang bleiben reiner Regelwert.
    let terms=offer.terms;
    if (tag && ['einig','mitte'].includes(a.outcome)) {
      const parsed=tag[1].split(';').map(x=>x.trim()).filter(x=>x&&!/^keine\.?$/i.test(x));
      if(parsed.length || offer.proposal) terms=[...new Set([...(offer.dateTerms || []),...parsed])];
    }
    return {...offer,terms,answer:{...a,text,placeholder:false,pending:null,error:null}};
  }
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
  // Shared wording across the contract overview and Card editor.
  const freeLabel = (deal, free) => `${free} von ${deal.count} Nutzungen frei`;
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
  // IDB context for conditions. Expose the master price, never a speculative final price.
  function idbContext(state,offer,location=null) {
    const loc=location||findVenue(state,offer.venue.cityId,offer.venue.halle);
    if(!loc) return null;
    const h=K.rules.show.HALLS[loc.venue.halle];
    const label=d=>d?weekLabel(d)+(d.year?' · Jahr '+d.year:''):'';
    return {halle:loc.hall.customName||loc.hall.name||K.rules.show.hallLabel(loc.venue.halle),
      hallentyp:loc.hall.typeName||K.rules.show.hallLabel(loc.venue.halle),stadt:loc.venue.stadt,land:loc.venue.land,
      kapazitaet:K.fmt(loc.hall.capacity??h.capacity),grundmiete:K.eur(h.rent.base),vertragsart:offer.mode==='fixed'?'Einzeltermin':'Flexibles Paket',
      nutzungen:String(offer.count),termin:label(offer.requestedDate||offer.date),ersatztermin:label(offer.replacementDate)};
  }
  function quote(state, form, m) {
    const c = conf(), loc = findVenue(state, form.cityId, form.hallId);
    if (!loc || form.hallId === CASINO) throw new Error('Bitte eine freigeschaltete Halle wählen.');
    assertWeek(state,m);
    if (requestedThisWeek(state, form.cityId, form.hallId, m))
      throw new Error('Für diese Halle wurde in dieser Spielwoche bereits ein Angebot eingeholt. Nächster Versuch ab der nächsten Spielwoche.');
    if (!['fixed', 'bundle'].includes(form.mode)) throw new Error('Bitte eine Vertragsart auswählen.');
    let date = null, requestedDate=null, replacementDate=null, showKey = null, count = 1, terms = [];
    const consent = (slot, fallback = '') => K.idbDrawSlot?.(slot, m, {
      show: loc.venue.stadt, contract: { price: loc.hall.price || K.rules.show.HALLS[form.hallId].rent.base, duration: form.mode },
      rental:idbContext(state,{venue:loc.venue,mode:form.mode,count,date,requestedDate,replacementDate},loc),
    })?.text || fallback;
    if (form.mode === 'fixed') {
      let show = m.shows.find(s => !s.ended && String(s.key) === form.showKey);
      if (!show) throw new Error('Bitte eine noch offene Show auswählen.');
      const alternate = chance(c.delayChance) && m.shows.find(s => !s.ended &&
        (s.series || s.type) === (show.series || show.type) &&
        s.date.dow === show.date.dow && week(s.date) === week(show.date) + 1);
      const original = show;
      requestedDate={...original.date};
      if (alternate) {
        show = alternate; replacementDate={...show.date};
        terms.push(consent('venueRental.delay', 'Der angefragte Termin ist nicht frei.') + ' Ersatztermin: ' + weekLabel(show.date) + '.');
      }
      date = { ...show.date }; showKey = String(show.key);
      if (show !== original) terms.push('Angefragt: ' + weekLabel(original.date) + '.');
    } else {
      count = Number(form.count);
      if (!Number.isSafeInteger(count) || count < 2 || count > c.maxBundle) throw new Error(`Bitte 2 bis ${c.maxBundle} Nutzungen wählen.`);
    }
    const dateTerms = terms.slice();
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
    const offer = { id: crypto.randomUUID(), mode: form.mode, venue: loc.venue, hallName: loc.hall.label, date, requestedDate, replacementDate, showKey, count,
      price, terms, dateTerms, counter: null, rolls: rollsFor(m), requestWeek: requestWeek(m) };
    rememberRequest(state, offer, m);
    saveOffer(state,offer);
    return offer;
  }
  function negotiate(offer, fields, m) {
    const c=conf();
    if (!activeOffer(offer) || offer.answer || offer.counter) throw new Error('Dieses Angebot wurde bereits nachverhandelt oder abgeschlossen.');
    const raw=String(fields.price ?? '').trim(), price=raw ? CENT(Number(raw)) : null;
    if (raw && (!Number.isFinite(price) || price <= 0 || price >= offer.price || price < CENT(offer.price * (1 - c.counterMax / 100))))
      throw new Error(`Das Gegenangebot muss unter der angebotenen Miete liegen, höchstens ${c.counterMax} % darunter.`);
    const rolls=offer.rolls || rollsFor(m);
    const picks=rolls.filter(r=>(fields.picks || []).includes(r.name)).map(r=>r.name);
    const proposal=String(fields.proposal || '').trim();
    const d={person:offer.hallName,price:offer.price,rolls,picks,proposal,counterPrice:price};
    const result=K.rules.contract.negotiate(d).answer;
    // Wrestler's midpoint is rounded to €10; never round beyond the offer or accepted counter.
    const agreedPrice=result.price === null ? offer.price : CENT(Math.min(offer.price, Math.max(price ?? 0,result.price)));
    const texts={
      abbruch:'Die Hallenleitung bricht die Verhandlung ab. Das Angebot ist vom Tisch.',
      nein:'Die Hallenleitung lehnt ab. Das ursprüngliche Angebot bleibt bestehen.',
      einig:'Die Hallenleitung ist einverstanden.',
      mitte:'Die Hallenleitung macht ein letztes Gegenangebot.',
    };
    const accepted=['einig','mitte'].includes(result.outcome);
    const dateTerms=offer.dateTerms || (offer.terms || []).filter(t=>/Ersatztermin:|^Angefragt:/.test(t));
    const terms=accepted && proposal ? [...offer.terms, 'Vereinbart: '+proposal] : offer.terms;
    const answer={...result,price:result.price===null?null:agreedPrice,text:texts[result.outcome],placeholder:true};
    return {...offer,rolls,picks,proposal,counterPrice:price,initialPrice:offer.price,initialTerms:offer.terms,dateTerms,terms,
      price:agreedPrice,answer};
  }
  function sign(state, offer, m) {
    assertWeek(state,m);
    if (!activeOffer(offer) || pending(offer) || offer.requestWeek && offer.requestWeek !== requestWeek(m))
      throw new Error('Dieses Angebot ist nicht mehr verfügbar.');
    if (!resolve(state, offer.venue)) throw new Error('Dieser Veranstaltungsort ist nicht mehr verfügbar.');
    const r = writable(state);
    if (r.deals[offer.id]) throw new Error('Dieser Mietvertrag ist schon abgeschlossen.');
    let show;
    if (offer.mode === 'fixed') {
      show = m.shows.find(s => String(s.key) === offer.showKey);
      const row = state.shows?.[offer.showKey];
      if (!show || show.ended || row?.ended || row?.deleted || claimOf(state, offer.showKey)?.used || dateId(show.date) !== dateId(offer.date))
        throw new Error('Der angebotene Showtermin hat sich geändert.');
      if (dealsOf(state).some(d => d.mode === 'fixed' && d.showKey === offer.showKey && dateId(d.date) === dateId(offer.date) && sameVenue(d.venue, offer.venue)))
        throw new Error('Für diese Halle und Show gibt es bereits eine Zusage.');
    }
    rememberRequest(state, offer, m);
    r.deals[offer.id] = { ...offer, ...(offer.answer ? {answer:{...offer.answer,pending:null}} : {}), signed: Date.now() };
    if (show) {
      // Only save the venue and its reservation. Leave the existing card (or
      // spreadsheet fallback for a previously unedited show) intact.
      (state.shows ||= {})[offer.showKey] ||= {};
      assign(state, show, offer.venue, offer.id);
    }
    return r.deals[offer.id];
  }
  K.venueRental = { CASINO, conf, defaults: DEFAULTS, guards, dealsOf, usage, freeLabel, findVenue, possible, claimOf,
    settlement, assign, consume, quote, negotiate, sign, weekLabel, requestGuards, requestedThisWeek, rememberRequest, requestWeek, requestKey, keyOf, offerOf, legacyCurrent, migrateLegacy, saveOffer, assertWeek, activeOffer, pending, claimAnswer, finishAnswer, idbContext };
})(window.KHW);
