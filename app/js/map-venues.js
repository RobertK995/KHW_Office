// Map and Card share availability. Venue type remains the key used in accounting.
(function (K) {
  'use strict';
  const casino = 'HK Casino';
  const defaultCity = 'koeln';

  // Suggested gameplay limits (not a directory of actual local buildings).
  const limits = [
    [70750, 'Köln|Berlin|Paris|London|Toronto|Mexiko-Stadt|Tokio|Sydney|Melbourne|Los Angeles|New York City'],
    [50500, 'Marseille|Lyon|Lille|Birmingham|Leeds|Vancouver|Montréal|Guadalajara|Monterrey|Osaka|Nagoya|Sapporo|Perth|Seattle|Dallas|Atlanta|Miami|Boston'],
    [40350, 'München|Nürnberg|Leipzig|Bremen|Toulouse|Nantes|Bristol|Newcastle upon Tyne|Calgary|Winnipeg|Tijuana|Chihuahua|Fukuoka|Hiroshima|Sendai|Adelaide|Denver|Omaha|Tulsa'],
    [1270, 'Marburg|Trier|Passau|Neubrandenburg|Saint-Lô|Bacalar|Caborca|Longreach|Coober Pedy|Bangor|Churchill|Toowoomba|Minot'],
  ];
  const byName = new Map(limits.flatMap(([n, names]) => names.split('|').map(name => [name, n])));
  const config = () => K.conf.get('map');
  const hallKey = name => 'hall:' + name;
  const boundCityId = id => id === casino ? defaultCity : K.rules.show.HALLS[id]?.mapCityId || '';
  const cityById = id => id ? K.mapPlacesCatalog().flatMap(c => c.cities).find(c => c.id === id) : undefined;
  const boundCity = hallId => cityById(boundCityId(hallId));
  const types = () => K.rules.show.hallTypes().map(h => ({
    id: h.id, name: h.name, capacity: h.capacity, cityId: boundCityId(h.id),
  })).filter(h => Number.isFinite(h.capacity) && h.capacity >= 0);
  const regularTypes = () => types().filter(h => !h.cityId);
  function cityCut(city) {
    const cfg = config(), options = regularTypes();
    const savedType = cfg?.cityMaxHall?.[city.id];
    const max = options.find(h => h.id === savedType);
    const legacy = cfg?.cityCaps?.[city.id];
    const legacyCap = savedType === undefined && Number.isSafeInteger(legacy) && legacy >= 0 ? legacy : null;
    const fallback = byName.get(city.baseName) ?? 20200;
    const highest = cap => options.filter(h => h.capacity <= cap).at(-1)?.name || '';
    return { cap: max?.capacity ?? legacyCap ?? fallback, fallback, defaultHall: highest(fallback),
      maxHall: max?.id || '', legacyCap };
  }
  function hallDetails(city, id) {
    const name = K.rules.show.hallLabel(id);
    const entry = config()?.cityHallDetails?.[city.id]?.[hallKey(id)];
    const customName = typeof entry?.name === 'string' ? entry.name.trim() : '';
    const description = typeof entry?.description === 'string' ? entry.description.trim() : '';
    return { typeName: name, label: customName ? `${customName} (${name})` : name, customName, description };
  }
  function halls(city) {
    const { cap } = cityCut(city);
    return types().filter(h => h.cityId ? city.id === h.cityId : h.capacity <= cap)
      .map(h => ({ ...h, ...hallDetails(city, h.id) }));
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
  function venueDetails(venue) {
    const { city } = selection(venue, K.mapPlacesCatalog());
    return !city || (boundCityId(venue.halle) && city.id !== boundCityId(venue.halle))
      ? { label: K.rules.show.hallLabel(venue.halle) } : hallDetails(city, venue.halle);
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
    if (field === 'halle' && !validHalls.some(h => h.id === value)) return null;
    const hall = field === 'halle' ? value : validHalls.find(h => h.id === venue.halle)?.id ||
      validHalls.find(h => h.id === K.rules.show.DEFAULT_VENUE.halle)?.id || validHalls[0]?.id;
    if (!hall) return null;
    return { ...venue, countryId: country.id, cityId: city.id, land: country.name, stadt: city.name, halle: hall };
  }
  function matchesCityBinding(venue) {
    const id = boundCityId(venue.halle);
    return !id || selection(venue, K.mapPlacesCatalog()).city?.id === id;
  }
  K.mapVenues = { boundCityId, boundCity, matchesCityBinding, cityCut, regularTypes, hallKey, halls, available, selection, venueDetails, change };
})(window.KHW);
