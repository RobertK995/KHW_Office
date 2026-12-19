// Map and Card share availability. Venue type remains the key used in accounting.
(function (K) {
  'use strict';
  const always = new Set(['HK Casino', 'Besondere Arena']);
  const defaultCity = 'koeln';

  // Suggested gameplay limits (not a directory of actual local buildings).
  const limits = [
    [70750, 'Köln|Berlin|Paris|London|Toronto|Mexiko-Stadt|Tokio|Sydney|Melbourne|Los Angeles|New York City'],
    [50500, 'Marseille|Lyon|Lille|Birmingham|Leeds|Vancouver|Montréal|Guadalajara|Monterrey|Osaka|Nagoya|Sapporo|Perth|Seattle|Dallas|Atlanta|Miami|Boston'],
    [40350, 'München|Nürnberg|Leipzig|Bremen|Toulouse|Nantes|Bristol|Newcastle upon Tyne|Calgary|Winnipeg|Tijuana|Chihuahua|Fukuoka|Hiroshima|Sendai|Adelaide|Denver|Omaha|Tulsa'],
    [1270, 'Marburg|Trier|Passau|Neubrandenburg|Saint-Lô|Bacalar|Caborca|Longreach|Coober Pedy|Bangor|Churchill|Toowoomba|Minot'],
  ];
  const byName = new Map(limits.flatMap(([n, names]) => names.split('|').map(name => [name, n])));
  const cityCut = city => {
    const cap = K.conf.get('map')?.cityCaps?.[city.id];
    const fallback = byName.get(city.baseName) ?? 20200;
    return { cap: Number.isSafeInteger(cap) && cap >= 0 ? cap : fallback, fallback, override: Number.isSafeInteger(cap) && cap >= 0 ? cap : '' };
  };
  function halls(city) {
    const { cap } = cityCut(city);
    return Object.entries(K.rules.show.HALLS).map(([name, h]) => ({
      name, capacity: h.capacity, special: always.has(name) || !!h.mapSpecial,
    })).filter(h => h.special || (Number.isFinite(h.capacity) && h.capacity >= 0 && h.capacity <= cap))
      .sort((a,b) => a.capacity - b.capacity || a.name.localeCompare(b.name, 'de'));
  }
  function available(state) {
    return K.mapPlacesCatalog().filter(c => K.mapRules.countryOpen(state, c.id)).map(c => ({
      ...c, cities: c.cities.filter(city => K.mapRules.unlocked(state, city.group)),
    })).filter(c => c.cities.length);
  }
  const normalized = value => String(value || '').trim().toLocaleLowerCase('de');
  const same = (a,b) => normalized(a) === normalized(b);
  function selection(venue, choices) {
    const country = venue.countryId ? choices.find(c => c.id === venue.countryId)
      : choices.find(c => same(c.baseName, venue.land) || same(c.name, venue.land));
    const city = venue.cityId ? country?.cities.find(c => c.id === venue.cityId)
      : country?.cities.find(c => same(c.baseName, venue.stadt) || same(c.name, venue.stadt));
    return { country, city };
  }
  function change(state, venue, field, value) {
    const choices = available(state), current = selection(venue, choices);
    let { country, city } = current;
    if (field === 'land') {
      country = choices.find(c => c.id === value);
      if (!country) return null;
      city = country === current.country && city ? city
        : country.cities.find(c => c.id === defaultCity) || country.cities[0];
    } else if (field === 'stadt') {
      city = country?.cities.find(c => c.id === value);
    } else if (field !== 'halle') return null;
    if (!city || !country) return null;
    const validHalls = halls(city);
    if (field === 'halle' && !validHalls.some(h => h.name === value)) return null;
    const hall = field === 'halle' ? value : validHalls.find(h => h.name === venue.halle)?.name ||
      validHalls.find(h => h.name === K.rules.show.DEFAULT_VENUE.halle)?.name || validHalls[0]?.name;
    if (!hall) return null;
    return { ...venue, countryId: country.id, cityId: city.id, land: country.name, stadt: city.name, halle: hall };
  }
  K.mapVenues = { cityCut, halls, available, selection, change };
})(window.KHW);
