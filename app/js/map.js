// KHW Office – Länder, Gebiete und deren Kontakte. Auswahl je Tab.
(function (K) {
  'use strict';
  const { esc } = K, { icon, chip } = K.ui;
  const expansion = K.mapExpansion;
  const paths = { ...K.mapData.paths, ...expansion.paths };
  const points = { ...K.mapData.points, ...expansion.points };
  const countries = [{ id: 'de', name: 'Deutschland' }, ...expansion.countries];
  // Kleine Vektorsymbole bleiben auch ohne die externe Symbolschrift sichtbar.
  const glyph = (type) => `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="${{
    person: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm0 2c-4 0-7 2-7 5v1h14v-1c0-3-3-5-7-5z',
    pin: 'M12 2a7 7 0 0 0-7 7c0 5 7 12 7 12s7-7 7-12a7 7 0 0 0-7-7zm0 9.5a2.5 2.5 0 1 1 0-5 2.5 2.5 0 0 1 0 5z',
    lock: 'M17 9V7a5 5 0 0 0-10 0v2H5v12h14V9zm-8 0V7a3 3 0 0 1 6 0v2zm3 8a2 2 0 1 1 0-4 2 2 0 0 1 0 4z',
  }[type]}"/></svg>`;

  const groups = [
    { id: 'khw', name: 'KHW', startOpen: true, area: 'Westen', hub: 'Köln', badge: [161, 213], logo: '../img/logos/KHW%20Logo%20W.png',
      description: 'Köln ist die Heimat von Knight & Hustler Wrestling. Das Gebiet reicht von der Nordsee bis ins Saarland.',
      cities: [
        ['koeln', 'Köln', 'Nordrhein-Westfalen', 'Heimat von KHW und Ausgangspunkt für Shows im Westen.'],
        ['bremen', 'Bremen', 'Bremen', 'Hansestadt an der Weser und Anlaufpunkt im Norden des Gebiets.'],
        ['marburg', 'Marburg', 'Hessen', 'Universitätsstadt an der Lahn, abseits der großen Metropolen.'],
        ['trier', 'Trier', 'Rheinland-Pfalz', 'Stadt an der Mosel und westlicher Halt für eine Tour.'],
      ],
      contacts: [
        ['aachen', 'Aachen', 'Lara Weber', 'Veranstaltungsplanung', 'Koordiniert lokale Veranstaltungsorte im westlichen Rheinland.'],
        ['dortmund', 'Dortmund', 'Jonas Richter', 'Hallenvermittlung', 'Kennt Hallen und Veranstaltungsteams im Ruhrgebiet.'],
        ['kassel', 'Kassel', 'Mia Hoffmann', 'Tourorganisation', 'Unterstützt bei der Planung von Zwischenstopps in Nordhessen.'],
      ],
    },
    { id: 'wrestlution', name: 'Wrestlution', startOpen: true, area: 'Süden', hub: 'Bayern', badge: [326, 438],
      description: 'Von Bayern aus deckt Wrestlution den Süden ab, einschließlich Baden-Württemberg.',
      cities: [
        ['muenchen', 'München', 'Bayern', 'Großstadt und zentraler Tourstopp in Oberbayern.'],
        ['nuernberg', 'Nürnberg', 'Bayern', 'Fränkischer Knotenpunkt im Norden des Gebiets.'],
        ['ulm', 'Ulm', 'Baden-Württemberg', 'Stadt an der Donau, direkt an der Grenze zu Bayern.'],
        ['passau', 'Passau', 'Bayern', 'Dreiflüssestadt ganz im Osten Bayerns.'],
      ],
      contacts: [
        ['wuerzburg', 'Würzburg', 'Paul Fischer', 'Veranstaltungsplanung', 'Knüpft Kontakte zu lokalen Veranstaltern in Franken.'],
        ['konstanz', 'Konstanz', 'Nina Bauer', 'Hallenvermittlung', 'Kennt Spielstätten rund um den Bodensee.'],
        ['rosenheim', 'Rosenheim', 'Sofia Wolf', 'Tourorganisation', 'Plant Tourstopps im bayerischen Voralpenland.'],
      ],
    },
    { id: 'gwf', name: 'GWF', area: 'Norden & Osten', hub: 'Berlin', badge: [329, 163],
      description: 'Berlin ist die Heimat der GWF. Das Gebiet erstreckt sich von Sachsen über Brandenburg bis an die Küste.',
      cities: [
        ['berlin', 'Berlin', 'Berlin', 'Heimat der GWF und Ausgangspunkt für Shows in der Region.'],
        ['leipzig', 'Leipzig', 'Sachsen', 'Großer Tourstopp im Süden des Gebiets.'],
        ['luebeck', 'Lübeck', 'Schleswig-Holstein', 'Hansestadt an der Trave nahe der Ostseeküste.'],
        ['neubrandenburg', 'Neubrandenburg', 'Mecklenburg-Vorpommern', 'Kleinerer Tourstopp an der Mecklenburgischen Seenplatte.'],
      ],
      contacts: [
        ['magdeburg', 'Magdeburg', 'Max Becker', 'Hallenvermittlung', 'Vermittelt lokale Hallen und Ansprechpartner in Sachsen-Anhalt.'],
        ['dresden', 'Dresden', 'Anna Wagner', 'Veranstaltungsplanung', 'Koordiniert lokale Veranstalter und Teams in Sachsen.'],
        ['frankfurt-oder', 'Frankfurt (Oder)', 'Ali Schneider', 'Tourorganisation', 'Kennt mögliche Tourstopps östlich von Berlin.'],
      ],
    },
    ...expansion.groups,
  ];
  const countryGroups = id => groups.filter(g => (g.country || 'de') === id);
  K.mapCatalog = { countries, countryGroups };
  const territoryClass = g => g.color ? `km-zone-${g.color}` : `km-${g.id}`;

  const targets = new Map(), markers = [];
  for (const group of groups) {
    targets.set(group.id, { kind: 'region', group, name: group.name });
    for (const [id, name, state, description] of group.cities) {
      const t = { kind: 'city', id, name, state, description, group };
      targets.set(id, t); markers.push(t);
    }
    for (const [id, city, name, role, description] of group.contacts) {
      const t = { kind: 'contact', id, city, name, role, description, group };
      targets.set(id, t); markers.push(t);
    }
  }

  const press = (id, selected) => `aria-pressed="${id === selected}"`;
  const link = (id, type, text, selected) => `<button type="button" class="btn tonal sm" data-map-select="${esc(id)}" ${press(id, selected)}>${icon(type)}${esc(text)}</button>`;
  const list = (title, items) => `<div class="km-detail-list"><h4>${esc(title)}</h4><div class="actions">${items.join('')}</div></div>`;
  const fact = (label, value) => `<div><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`;

  const rules = K.mapRules;
  const settings = () => K.conf.get('map') || {};
  const saved = (field, id) => {
    const value = (settings()[field] || {})[id];
    return typeof value === 'string' ? value : undefined;
  };
  const displayName = (id, fallback) => saved('names', id)?.trim() || fallback;
  const description = (id, fallback) => saved('descriptions', id) ?? fallback;
  function safeLogo(value) {
    if (typeof value !== 'string' || /[\u0000-\u0020\u007f\\]/.test(value)) return '';
    if (/^\.\.?\/img\//i.test(value)) return value;
    try {
      if (!/^https:\/\//i.test(value)) return '';
      const url = new URL(value);
      return url.protocol === 'https:' && !url.username && !url.password ? url.href : '';
    } catch { return ''; }
  }
  const logoOf = (id, fallback = '') => safeLogo(saved('logos', id)) || fallback;
  const groupName = g => displayName(g.id, g.name);
  const titleOf = t => t.kind === 'region' ? groupName(t.group) : displayName(t.id, t.name);
  const descriptionHTML = (id, fallback) => {
    const value = description(id, fallback);
    return value ? `<p class="km-description">${esc(value)}</p>` : '';
  };
  const open = g => rules.unlocked(K.store.state, g);
  const countryOpen = id => rules.countryOpen(K.store.state, id);
  const canAccess = t => t && countryOpen(t.group.country || 'de');
  const areaStatus = g => open(g) ? 'Freigeschaltet' : 'Gesperrt';
  const thumbnail = url => url ? `<img class="km-nav-logo" src="${esc(url)}" alt="" referrerpolicy="no-referrer" onerror="this.hidden=true">` : '';
  function countryNav(selected, editor = false) {
    return `<nav class="km-countries" aria-label="Länder">${countries.map(c => {
      const locked = !countryOpen(c.id), label = locked && !editor ? c.name : displayName(c.id, c.name);
      const classes = locked && !editor ? 'km-locked' : 'tonal km-country-active';
      const action = editor ? `data-rw-map-country="${c.id}"` : locked
        ? `disabled aria-label="${esc(label)}, gesperrt" title="${esc(label)}: erst alle Gebiete des vorherigen Landes freischalten"`
        : `data-map-country="${c.id}"`;
      const mark = locked ? glyph('lock') : thumbnail(logoOf(c.id)) || icon('public');
      return `<button type="button" class="btn ${classes}" ${action} ${press(c.id, selected)}>${mark}${esc(label)}</button>`;
    }).join('')}</nav>`;
  }
  function groupNav(selected, editor = false, country = 'de') {
    const attr = editor ? 'data-rw-map-group' : 'data-map-select';
    return `<div class="km-legend" aria-label="Gebiete">${countryGroups(country).map(g => `<button type="button" class="btn sm ${territoryClass(g)}" ${attr}="${g.id}" ${press(g.id, selected)}>${open(g) ? '<span class="km-swatch" aria-hidden="true"></span>' : glyph('lock')}${esc(groupName(g))}<small>${areaStatus(g)}</small></button>`).join('')}</div>`;
  }
  const cityInfo = t => ({ id: t.id, name: titleOf(t), baseName: t.name, group: t.group });
  K.mapPlacesCatalog = () => countries.map(c => ({
    id: c.id, name: displayName(c.id, c.name), baseName: c.name,
    cities: countryGroups(c.id).flatMap(g => g.cities.map(([id]) => cityInfo(targets.get(id)))),
  }));
  const adminEntry = (id, fallback, text, kind, logo) => ({
    id, kind, name: displayName(id, fallback), nameDefault: fallback, nameValue: saved('names', id) || '',
    text: description(id, text), logoDefault: logo || '', logoValue: saved('logos', id) || '',
  });
  K.mapEditor = {
    countries: () => countries.map(c => Object.assign(adminEntry(c.id, c.name, '', 'Land'), { locked: !countryOpen(c.id) })),
    groups: country => countryGroups(country).map(g => ({
      ...adminEntry(g.id, g.name, g.description, 'Gebiet', g.logo),
      entries: [
        ...g.cities.map(([id, name, , text]) => ({ ...adminEntry(id, name, text, 'Stadt'), city: cityInfo(targets.get(id)) })),
        ...g.contacts.map(([id, , name, , text]) => adminEntry(id, name, text, 'Kontakt')),
      ],
    })),
    countryNav, groupNav, safeLogo,
  };
  const priceText = q => `${K.eur(q.cost)} + ${K.fmt(q.skill)} Skillpunkte`;

  function details(selected, country) {
    const t = targets.get(selected);
    let kind = 'Land', name = displayName(country.id, country.name), body;
    if (!t) {
      const currentGroups = countryGroups(country.id);
      const remaining = currentGroups.filter(g => !open(g)).length;
      const next = countries[countries.indexOf(country) + 1];
      body = `${chip(remaining ? 'Verfügbar' : 'Alle Gebiete frei', 'accent')}${descriptionHTML(country.id, '')}
        <p>Wähle ein Gebiet, eine Stadt oder einen Kontakt auf der Karte.</p>
        ${remaining && next && !countryOpen(next.id) ? `<p class="hint">Noch ${remaining} ${remaining === 1 ? 'Gebiet' : 'Gebiete'} bis ${esc(next.name)}.</p>` : ''}
        ${list('Gebiete', currentGroups.map(g => link(g.id, 'flag', groupName(g), selected)))}`;
    } else {
      name = titleOf(t);
      const g = t.group, back = list('Gebiet', [link(g.id, 'flag', groupName(g), selected)]);
      if (t.kind === 'region') {
        kind = 'Gebiet';
        body = `${chip(areaStatus(g), open(g) ? 'accent' : 'outline')}${descriptionHTML(g.id, g.description)}<dl class="km-facts">${fact('Region', g.area)}${fact('Zentrum', g.hub)}</dl>
          ${list('Städte', g.cities.map(([id]) => link(id, 'location_on', titleOf(targets.get(id)), selected)))}
          ${list('Kontaktpersonen', g.contacts.map(([id]) => link(id, 'person', titleOf(targets.get(id)), selected)))}`;
      } else if (t.kind === 'city') {
        kind = 'Stadt';
        const venues = K.mapVenues.halls(cityInfo(t));
        body = `${descriptionHTML(t.id, t.description)}
          <dl class="km-facts">${fact(country.id === 'de' ? 'Bundesland' : 'Region', t.state)}</dl>
          <div class="km-detail-list"><h4>Hallen</h4>
            ${!open(g) ? '<p class="hint">Buchbar, sobald das Gebiet freigeschaltet ist.</p>' : ''}
            <dl class="km-facts">${venues.map(h => `<div><dt>${h.customName ? `<strong class="km-venue-name">${esc(h.customName)}</strong> <span class="muted">(${esc(h.name)})</span>` : esc(h.name)}</dt><dd>${K.fmt(h.capacity)} Plätze${h.cityId ? ' · nur in dieser Stadt' : ''}${h.description ? `<br><small>${esc(h.description)}</small>` : ''}</dd></div>`).join('')}</dl>
            ${!venues.length ? '<p class="hint">Keine Hallen hinterlegt.</p>' : ''}
          </div>${back}`;
      } else {
        kind = 'Kontaktperson';
        name = titleOf(t);
        const initials = name.trim().split(/\s+/).slice(0, 2).map(n => n[0]).join('');
        const attempts = rules.contactHistory(K.store.state, g);
        const prior = attempts.find(a => a.contact === t.id);
        const quest = rules.questAvailable(K.store.state, g, t.id);
        const quote = rules.quote(g, t.id), blocked = !!prior || open(g) || quest;
        const price = prior || (blocked ? null : quote);
        const result = open(g) ? 'Das Gebiet ist bereits freigeschaltet.' : prior ?
          ({ failure: 'Absage. Es wurde keine Mail verschickt.', surprise: 'Eine Überraschungsmail liegt im Postfach.', success: 'Das Gebiet wurde freigeschaltet.' }[prior.outcome]) : '';
        const conditions = quest ? 'Die Aufgabe steht in der Überraschungsmail. Sobald ihr sie erfüllt habt, könnt ihr das Gebiet ohne weitere Kosten freischalten.'
          : open(g) ? 'Das Gebiet ist bereits freigeschaltet.' : prior ? 'Dieser Kontakt wurde bereits genutzt.'
            : 'Ein Versuch. Der angezeigte Preis fällt bei jedem Ergebnis an.';
        const action = quest ? `<button type="button" class="btn primary km-contact" data-map-quest="${esc(t.id)}">${icon('lock_open')}Freischalten</button>`
          : `<button type="button" class="btn primary km-contact" data-map-contact="${esc(t.id)}" data-cost="${quote.cost}" data-skill="${quote.skill}" ${blocked ? 'disabled' : ''}>${icon('mail')}Kontaktieren</button>`;
        body = `<div class="st-person"><div class="km-avatar">
          <span aria-hidden="true">${esc(initials)}</span><img src="${esc(logoOf(t.id, K.staffAvatarUrl('map-' + t.id)))}" alt="" referrerpolicy="no-referrer" onerror="this.hidden=true">
        </div><div><b>${esc(t.role)}</b><small>${esc(t.city)}</small></div></div>
          ${descriptionHTML(t.id, t.description)}
          ${price ? `<dl class="km-facts km-price">${fact(prior ? 'Gezahlt' : 'Preis', priceText(price))}</dl>` : ''}
          ${action}
          ${result ? `<p class="hint" role="status">${esc(result)}</p>` : ''}
          <dl class="km-facts">${fact('Bedingungen', conditions)}</dl>${back}`;
      }
    }
    return `<header class="card-h"><div><small>${esc(kind)}</small><h3 id="km-selection" tabindex="-1">${esc(name)}</h3></div></header>
      <div class="card-b km-detail-body">${body}</div>`;
  }

  function marker(t, selected) {
    const [x, y] = points[t.id];
    const label = t.kind === 'contact' ? `${titleOf(t)}, Kontaktperson in ${t.city}` : titleOf(t);
    return `<button type="button" class="km-pin km-${t.kind} ${territoryClass(t.group)}"
      data-map-select="${esc(t.id)}" style="--x:${x / 5.1}%;--y:${y / 5.74}%" ${press(t.id, selected)}
      aria-label="${esc(label)}" title="${esc(label)}">${glyph(t.kind === 'contact' ? 'person' : 'pin')}</button>`;
  }

  function promotionBadge(g) {
    const [x, y] = g.badge;
    const logo = logoOf(g.id, g.logo);
    const mark = logo ? `<image href="${esc(logo)}" x="-26" y="-19" width="52" height="38"/>`
      : '<path class="km-badge-placeholder" d="M-12 -9H12V9H-12Z M-9 5l5-5 4 4 4-6 5 7 M5-5h1"/>';
    return `<g class="km-badge ${territoryClass(g)}" transform="translate(${x} ${y})" aria-hidden="true">
      ${mark}</g>`;
  }

  K.views.map = {
    title: 'Map', icon: 'map',
    render(m, st) {
      const country = countries.find(c => c.id === st.mapCountry && countryOpen(c.id)) || countries[0];
      const label = displayName(country.id, country.name);
      const selection = targets.get(st.mapSelection);
      const selected = (selection?.group.country || 'de') === country.id && selection ? st.mapSelection : country.id;
      const currentGroups = countryGroups(country.id);
      return `<div id="km-page" class="km-page">
        <div class="km-toolbar">${countryNav(country.id)}
          <span class="chip outline km-points" title="Aktueller gemeinsamer Stand">${icon('psychology')}<span>Skillpunkte</span><b>${K.fmt(m.skillPoints, 1)}</b></span>
        </div>
        <div class="km-layout">
          <section class="card km-atlas" aria-labelledby="km-atlas-title">
            <header class="card-h"><h3 id="km-atlas-title">${icon('map')}${esc(label)}</h3></header>
            <div class="card-b">
              ${groupNav(selected, false, country.id)}
              <div class="km-canvas">
                <svg viewBox="0 0 510 574" aria-label="Wrestling-Gebiete: ${esc(label)}" role="group">
                  <defs><pattern id="km-locked-hatch" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                    <rect class="km-hatch-ground" width="9" height="9"/><path class="km-hatch-stroke" d="M0 0V9"/>
                  </pattern></defs>
                  ${currentGroups.map(g => `<path class="km-region ${territoryClass(g)}${open(g) ? '' : ' km-region-locked'}" d="${paths[g.id]}" fill-rule="evenodd"
                    data-map-select="${g.id}" role="button" tabindex="0" aria-label="${esc(groupName(g))}: ${areaStatus(g)}" ${press(g.id, selected)}><title>${esc(groupName(g))}: ${areaStatus(g)}</title></path>`).join('')}
                  ${currentGroups.map(promotionBadge).join('')}
                  ${(expansion.labels[country.id] || []).map(([x,y,name]) => `<text class="km-inset-label" x="${x}" y="${y}" aria-hidden="true">${esc(name)}</text>`).join('')}
                </svg>
                ${markers.filter(t => (t.group.country || 'de') === country.id).map(t => marker(t, selected)).join('')}
              </div>
              <p class="hint km-hint">Pin: Stadt · Person: Kontakt · Schraffiert: gesperrt</p>
            </div>
          </section>
          <aside class="card km-detail" aria-labelledby="km-selection" aria-live="polite">${details(selected, country)}</aside>
        </div>
      </div>`;
    },
  };

  function select(el) {
    const root = el.closest('#km-page'), id = el.dataset.mapSelect;
    const t = targets.get(id);
    const country = countries.find(c => c.id === (K.state?.mapCountry || 'de') && countryOpen(c.id)) || countries[0];
    if (!root || K.state?.view !== 'map' || !canAccess(t) || (t.group.country || 'de') !== country.id) return;
    const panel = root.querySelector('.km-detail');
    const fromPanel = panel.contains(el);
    K.state.mapSelection = id;
    root.querySelectorAll('[data-map-select]').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.mapSelect === id)));
    panel.innerHTML = details(id, country);
    if (fromPanel) panel.querySelector('h3').focus();
    else if (window.matchMedia('(max-width: 760px)').matches) panel.scrollIntoView({ block: 'nearest' });
  }

  let asking = false;
  async function contact(el) {
    const t = targets.get(el.dataset.mapContact), m = K.model;
    if (asking || !m || t?.kind !== 'contact' || !canAccess(t) || el.disabled || open(t.group)) return;
    const quote = { cost: Number(el.dataset.cost), skill: Number(el.dataset.skill) };
    const current = rules.quote(t.group, t.id);
    if (quote.cost !== current.cost || quote.skill !== current.skill) {
      K.rebuild(); K.toast('Der Preis hat sich geändert. Bitte versuche es erneut.'); return;
    }
    if (m.skillPoints < quote.skill) { K.toast('Nicht genug Skillpunkte.'); return; }
    if (Math.round(m.finance.balance * 100) / 100 < quote.cost) { K.toast('Nicht genug Geld für diesen Kontakt.'); return; }
    asking = true;
    try {
      const confirmed = await K.dialog.confirm({
        title: `${titleOf(t)} kontaktieren?`, icon: 'mail', ok: 'Kontaktieren',
        text: `Preis: ${priceText(quote)}.\nDie Kosten fallen bei jedem Ergebnis an.`,
      });
      if (!confirmed || !K.model) return;
      K.rebuild(); // Stand kann während des Dialogs von einem anderen Gerät aktualisiert worden sein.
      const next = countries[countries.findIndex(c => c.id === (t.group.country || 'de')) + 1];
      const nextWasOpen = next && countryOpen(next.id);
      const result = await rules.attempt(t.group, t.id, titleOf(t), K.model, quote, groupName(t.group));
      if (result.error) { K.toast(result.error); return; }
      K.rebuild();
      if (result.outcome === 'failure') K.toast('Absage. Keine Mail.');
      else if (next && !nextWasOpen && countryOpen(next.id)) K.toast(`${displayName(next.id, next.name)} ist jetzt verfügbar. Neue Map-Mail im Postfach.`);
      else K.toast('Neue Map-Mail im Postfach.');
    } catch(err){K.toast(err.message);K.rebuild();} finally { asking = false; }
  }

  async function completeQuest(el) {
    const t = targets.get(el.dataset.mapQuest);
    if (asking || !K.model || t?.kind !== 'contact' || !rules.questAvailable(K.store.state, t.group, t.id)) return;
    asking = true;
    try {
      const confirmed = await K.dialog.confirm({
        title: `${groupName(t.group)} freischalten?`, icon: 'lock_open', ok: 'Freischalten',
        text: 'Ist die Aufgabe aus der Überraschungsmail erfüllt? Das Gebiet wird für beide Spieler freigeschaltet. Es fallen keine weiteren Kosten an.',
      });
      if (!confirmed || !K.model) return;
      const next = countries[countries.findIndex(c => c.id === (t.group.country || 'de')) + 1];
      const nextWasOpen = next && countryOpen(next.id);
      if (!rules.finishQuest(t.group, t.id)) { K.rebuild(); K.toast('Dieses Gebiet kann nicht mehr über diesen Kontakt freigeschaltet werden.'); return; }
      K.rebuild();
      K.toast(next && !nextWasOpen && countryOpen(next.id)
        ? `${groupName(t.group)} freigeschaltet. ${displayName(next.id, next.name)} ist jetzt verfügbar.`
        : `${groupName(t.group)} freigeschaltet.`);
    } finally { asking = false; }
  }

  document.addEventListener('click', e => {
    const quest = e.target.closest('#km-page [data-map-quest]');
    if (quest) { completeQuest(quest); return; }
    const request = e.target.closest('#km-page [data-map-contact]');
    if (request) { contact(request); return; }
    const tab = e.target.closest('#km-page [data-map-country]');
    if (tab && !tab.disabled && K.state?.view === 'map' && countryOpen(tab.dataset.mapCountry)) {
      K.state.mapCountry = tab.dataset.mapCountry;
      K.state.mapSelection = null;
      K.rebuild();
      document.querySelector('#km-page [data-map-country][aria-pressed=true]')?.focus();
      return;
    }
    const el = e.target.closest('#km-page [data-map-select]');
    if (el) select(el);
  });
  document.addEventListener('keydown', e => {
    const el = e.target.closest('#km-page .km-region[data-map-select]');
    if (!el || (e.key !== 'Enter' && e.key !== ' ')) return;
    e.preventDefault();
    select(el);
  });
})(window.KHW);
