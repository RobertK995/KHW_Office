// KHW Office – Deutschlandkarte. Auswahl je Tab; noch keine Freischaltung oder Kosten.
(function (K) {
  'use strict';
  const { esc } = K, { icon, chip } = K.ui;
  const { paths, points } = K.mapData;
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
  ];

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
  const description = (id, fallback) => {
    const value = (K.conf.get('map').descriptions || {})[id];
    return typeof value === 'string' ? value : fallback;
  };
  K.mapDescriptionGroups = () => groups.map(g => ({
    name: g.name,
    entries: [
      { id: g.id, name: g.name, kind: 'Gebiet', text: description(g.id, g.description) },
      ...g.cities.map(([id, name, , text]) => ({ id, name, kind: 'Stadt', text: description(id, text) })),
      ...g.contacts.map(([id, , name, , text]) => ({ id, name: rules.contactName(id, name), kind: 'Kontakt', text: description(id, text) })),
    ],
  }));
  function descriptionHTML(id, fallback) {
    const text = description(id, fallback);
    return text ? `<p class="km-description">${esc(text)}</p>` : '';
  }
  const open = g => rules.unlocked(K.store.state, g);
  const titleOf = t => t.kind === 'contact' ? rules.contactName(t.id, t.name) : t.name;
  const areaStatus = g => open(g) ? 'Freigeschaltet' : 'Gesperrt';

  function details(selected) {
    const t = targets.get(selected);
    let kind = 'Land', name = 'Deutschland', body;
    if (!t) {
      body = `${chip('Freigeschaltet', 'accent')}
        <p>Wähle ein Gebiet, eine Stadt oder einen Kontakt auf der Karte.</p>
        ${list('Gebiete', groups.map(g => link(g.id, 'flag', g.name, selected)))}`;
    } else {
      name = t.name;
      const g = t.group, back = list('Gebiet', [link(g.id, 'flag', g.name, selected)]);
      if (t.kind === 'region') {
        kind = 'Gebiet';
        body = `${chip(areaStatus(g), open(g) ? 'accent' : 'outline')}${descriptionHTML(g.id, g.description)}<dl class="km-facts">${fact('Region', g.area)}${fact('Zentrum', g.hub)}</dl>
          ${list('Städte', g.cities.map(([id, n]) => link(id, 'location_on', n, selected)))}
          ${list('Kontaktpersonen', g.contacts.map(([id]) => link(id, 'person', titleOf(targets.get(id)), selected)))}`;
      } else if (t.kind === 'city') {
        kind = 'Stadt';
        body = `${descriptionHTML(t.id, t.description)}
          <dl class="km-facts">${fact('Bundesland', t.state)}</dl>${back}`;
      } else {
        kind = 'Kontaktperson';
        name = titleOf(t);
        const initials = name.trim().split(/\s+/).slice(0, 2).map(n => n[0]).join('');
        const attempts = rules.forGroup(K.store.state, g.id);
        const prior = attempts.find(a => a.contact === t.id);
        const c = rules.config(), blocked = !!prior || open(g);
        const result = prior ? ({ failure: 'Absage. Es wurde keine Mail verschickt.', surprise: 'Eine Überraschungsmail liegt im Postfach.', success: 'Das Gebiet wurde freigeschaltet.' }[prior.outcome]) : '';
        const conditions = blocked ? (prior ? 'Dieser Kontakt wurde bereits genutzt.' : 'Das Gebiet ist bereits freigeschaltet.')
          : `${K.fmt(c.skillCost)} Skillpunkte und zufällig ${K.eur(c.minCost)} bis ${K.eur(c.maxCost)}. Der Höchstbetrag muss verfügbar sein.`;
        body = `<div class="st-person"><div class="km-avatar">
          <span aria-hidden="true">${esc(initials)}</span><img src="${esc(K.staffAvatarUrl('map-' + t.id))}" alt="" referrerpolicy="no-referrer" onerror="this.hidden=true">
        </div><div><b>${esc(t.role)}</b><small>${esc(t.city)}</small></div></div>
          ${descriptionHTML(t.id, t.description)}
          <button type="button" class="btn primary km-contact" data-map-contact="${esc(t.id)}" ${blocked ? 'disabled' : ''}>${icon('mail')}Kontaktieren</button>
          ${result ? `<p class="hint" role="status">${esc(result)}</p>` : ''}
          <dl class="km-facts">${fact('Bedingungen', conditions)}</dl>${back}`;
      }
    }
    return `<header class="card-h"><div><small>${esc(kind)}</small><h3 id="km-selection" tabindex="-1">${esc(name)}</h3></div></header>
      <div class="card-b km-detail-body">${body}</div>`;
  }

  function marker(t, selected) {
    const [x, y] = points[t.id];
    const label = t.kind === 'contact' ? `${titleOf(t)}, Kontaktperson in ${t.city}` : t.name;
    return `<button type="button" class="km-pin km-${t.kind} km-${t.group.id}"
      data-map-select="${esc(t.id)}" style="--x:${x / 5.1}%;--y:${y / 5.74}%" ${press(t.id, selected)}
      aria-label="${esc(label)}" title="${esc(label)}">${glyph(t.kind === 'contact' ? 'person' : 'pin')}</button>`;
  }

  function promotionBadge(g) {
    const [x, y] = g.badge;
    const mark = g.logo ? `<image href="${esc(g.logo)}" x="-26" y="-19" width="52" height="38"/>`
      : '<path class="km-badge-placeholder" d="M-12 -9H12V9H-12Z M-9 5l5-5 4 4 4-6 5 7 M5-5h1"/>';
    return `<g class="km-badge km-${g.id}" transform="translate(${x} ${y})" aria-hidden="true">
      ${mark}</g>`;
  }

  K.views.map = {
    title: 'Map', icon: 'map',
    render(m, st) {
      const selected = targets.has(st.mapSelection) ? st.mapSelection : 'de';
      const flags = groups.map(g => `<button type="button" class="btn sm km-${g.id}" data-map-select="${g.id}" ${press(g.id, selected)}>${open(g) ? '<span class="km-swatch" aria-hidden="true"></span>' : glyph('lock')}${esc(g.name)}<small>${areaStatus(g)}</small></button>`).join('');
      return `<div id="km-page" class="km-page">
        <nav class="km-countries" aria-label="Länder">
          <button type="button" class="btn tonal km-country-active" data-map-select="de" ${press('de', selected)}>${icon('public')}Deutschland</button>
          ${Array.from({ length: 7 }, (_, i) => `<button type="button" class="btn km-locked" disabled aria-label="Land ${i + 2}, gesperrt">${glyph('lock')}</button>`).join('')}
        </nav>
        <div class="km-layout">
          <section class="card km-atlas" aria-labelledby="km-atlas-title">
            <header class="card-h"><h3 id="km-atlas-title">${icon('map')}Deutschland</h3></header>
            <div class="card-b">
              <div class="km-legend" aria-label="Gebiete">${flags}</div>
              <div class="km-canvas">
                <svg viewBox="0 0 510 574" aria-label="Drei Wrestling-Gebiete in Deutschland" role="group">
                  <defs><pattern id="km-locked-hatch" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                    <rect class="km-hatch-ground" width="9" height="9"/><path class="km-hatch-stroke" d="M0 0V9"/>
                  </pattern></defs>
                  ${groups.map(g => `<path class="km-region km-${g.id}${open(g) ? '' : ' km-region-locked'}" d="${paths[g.id]}" fill-rule="evenodd"
                    data-map-select="${g.id}" role="button" tabindex="0" aria-label="${esc(g.name)}: ${areaStatus(g)}" ${press(g.id, selected)}><title>${esc(g.name)}: ${areaStatus(g)}</title></path>`).join('')}
                  ${groups.map(promotionBadge).join('')}
                </svg>
                ${markers.map(t => marker(t, selected)).join('')}
              </div>
              <p class="hint km-hint">Pin: Stadt · Person: Kontakt · Schraffiert: gesperrt</p>
            </div>
          </section>
          <aside class="card km-detail" aria-labelledby="km-selection" aria-live="polite">${details(selected)}</aside>
        </div>
      </div>`;
    },
  };

  function select(el) {
    const root = el.closest('#km-page'), id = el.dataset.mapSelect;
    if (!root || !K.state || K.state.view !== 'map' || (id !== 'de' && !targets.has(id))) return;
    const panel = root.querySelector('.km-detail');
    const fromPanel = panel.contains(el);
    K.state.mapSelection = id;
    root.querySelectorAll('[data-map-select]').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.mapSelect === id)));
    panel.innerHTML = details(id);
    if (fromPanel) panel.querySelector('h3').focus();
    else if (window.matchMedia('(max-width: 760px)').matches) panel.scrollIntoView({ block: 'nearest' });
  }

  let asking = false;
  async function contact(el) {
    const t = targets.get(el.dataset.mapContact), m = K.model;
    if (asking || !m || !t || el.disabled || open(t.group)) return;
    const c = rules.config();
    if (m.skillPoints < c.skillCost) { K.toast('Nicht genug Skillpunkte.'); return; }
    if (m.finance.balance < c.maxCost) { K.toast('Der Höchstbetrag ist nicht verfügbar.'); return; }
    asking = true;
    try {
      const confirmed = await K.dialog.confirm({
        title: `${titleOf(t)} kontaktieren?`, icon: 'mail', ok: 'Kontaktieren',
        text: `Dieser einmalige Versuch kostet ${K.fmt(c.skillCost)} Skillpunkte plus zufällig ${K.eur(c.minCost)} bis ${K.eur(c.maxCost)}. Die Kosten fallen bei jedem Ergebnis an.`,
      });
      if (!confirmed || !K.model) return;
      const updated = rules.config();
      if (updated.skillCost !== c.skillCost || updated.minCost !== c.minCost || updated.maxCost !== c.maxCost) {
        K.toast('Die Kosten wurden geändert. Bitte versuche es erneut.'); return;
      }
      const result = rules.attempt(t.group, t.id, titleOf(t), K.model);
      if (result.error) { K.toast(result.error); return; }
      K.rebuild();
      if (result.outcome === 'failure') K.toast('Absage. Keine Mail.');
      else K.toast('Neue Map-Mail im Postfach.');
    } finally { asking = false; }
  }

  document.addEventListener('click', e => {
    const request = e.target.closest('#km-page [data-map-contact]');
    if (request) { contact(request); return; }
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
