import { icon, crest, esc } from './icons';
import {
  type GameState,
  type City,
  type Unit,
  type Tile,
  type Product,
  UNITS,
  BUILDINGS,
  TECHS,
  TERRAIN,
  CULTURE_TARGET,
  TURN_LIMIT,
  AGES,
  WIDTH,
  HEIGHT,
  empireYields,
  cityYields,
  availableProducts,
  availableTechs,
  productInfo,
  era,
  year,
  tileYields,
  strength,
  unitMoves,
  supportingCommander,
  packedUnits,
  commanderCapacity,
  atWar,
  canSettle,
  INDEPENDENT_KINDS,
  score,
} from './engine';

export function button(action: string, label: string, iconName?: string, classes = '', extra = '') {
  return `<button class="${classes}" data-action="${action}" ${extra}>${iconName ? icon(iconName) : ''}${label}</button>`;
}
export function tool(action: string, name: string, label: string, extra = '') {
  return button(action, '', name, 'icon-button', `title="${label}" aria-label="${label}" ${extra}`);
}
export function bar(value: number, max: number, color = '') {
  return `<div class="progress ${color}" role="progressbar" aria-valuenow="${Math.min(value, max)}" aria-valuemin="0" aria-valuemax="${max}"><span style="width:${Math.min(100, (value / max) * 100)}%"></span></div>`;
}
export function stat(name: string, value: string | number, type = '') {
  return `<span class="inline-stat ${type}">${icon(name, 15)}${value}</span>`;
}
export function header(s: GameState) {
  const yields = empireYields(s),
    player = s.players[0];
  return `<a class="wordmark" href="#" data-action="home" aria-label="Center on your capital"><span class="brand-crest">${crest}</span><span>EMPIRES<small>OF EARTH</small></span></a>
  <div class="resource-bar"><div class="resource gold" title="Treasury · Income minus unit upkeep">${icon('coins', 21)}<div><b>${player.gold}</b><small>+${yields.gold} <span>/ turn</span></small></div></div><div class="resource science" title="Science produced each turn">${icon('science', 21)}<div><b>+${yields.science}</b><small>Science</small></div></div><div class="resource culture" title="Culture · ${CULTURE_TARGET} needed for victory">${icon('culture', 21)}<div><b>${player.culture}<em>+${yields.culture}</em></b><small>Culture</small></div></div><div class="resource food" title="Total surplus food per turn">${icon('wheat', 21)}<div><b>+${yields.food}</b><small>Food</small></div></div><div class="resource production influence" title="Influence for agreements and war support">${icon('handshake', 21)}<div><b>${player.influence}</b><small>Influence</small></div></div></div>
  <div class="header-end"><div class="date"><span>${esc(year(s.turn))}</span><small>TURN ${s.turn} / ${TURN_LIMIT}</small></div>${tool('help', 'help', 'How to play (H)')}${tool('menu', 'menu', 'Game menu')}</div>`;
}
export function unitPanel(s: GameState, u: Unit) {
  const data = UNITS[u.kind];
  const tile = s.tiles[u.tile];
  return `<div class="inspector-title"><span class="inspector-icon">${icon(data.icon, 25)}</span><div><span class="eyebrow">${u.owner === 0 ? 'YOUR UNIT' : esc(s.players[u.owner].name)}</span><h2>${data.name}</h2></div>${tool('deselect', 'x', 'Close selection')}</div><div class="unit-stats">${stat('move', `${u.moves}/${unitMoves(u)} movement`)}${stat('heart', `${u.hp} HP`)}${data.strength ? stat('swords', strength(s, u)) : ''}${data.range ? stat('crosshair', `${data.range} range`) : ''}</div><p class="unit-description">${data.description}${u.levyTurns !== undefined ? ` Levied troops · ${u.levyTurns} turns of service remaining.` : ''}</p>${supportingCommander(s, u) ? `<div class="command-support">${icon('flag', 13)} Commander support active</div>` : ''}${
    u.owner === 0
      ? `<div class="unit-actions">${u.kind === 'merchant' ? button('trade-routes', 'Establish trade', 'coins', 'primary small', `data-id="${u.id}"`) : u.kind === 'commander' ? button('army', `Manage army · ${packedUnits(s, u).length}/${commanderCapacity(u)}`, 'flag', 'primary small', `data-id="${u.id}"`) : u.kind === 'settler' ? button('settle', 'Found town', 'flag', 'primary small', `data-id="${u.id}" ${!canSettle(s, u) ? 'disabled' : ''}`) : u.kind === 'builder' ? button('improve', tile.terrain === 'hills' ? 'Build mine' : 'Build farm', 'hammer', 'primary small', `data-id="${u.id}"`) : button('fortify', u.fortified ? 'Fortified' : 'Fortify & heal', 'shield', 'secondary small', `data-id="${u.id}"`)}${button('next-unit', 'Next unit', 'arrow-right', 'text-button')}</div>${(
          s.tradeRoutes ?? []
        )
          .filter((r) => atWar(s, u.owner, r.owner) && r.path.includes(u.tile))
          .map((r) =>
            button(
              'plunder-route',
              'Plunder trade route',
              'coins',
              'text-button danger',
              `data-id="${u.id}" data-route="${r.id}"`,
            ),
          )
          .join(
            '',
          )}<div class="movement-tip">${icon('dot', 13)} ${u.moves > 0 ? (data.range ? 'Select a red target to fire, or a pale hex to move.' : 'Select a highlighted hex to move') : 'Movement spent. End your turn to continue.'}</div>`
      : ''
  }`;
}
export function tilePanel(s: GameState, tile: Tile) {
  const power = s.independentPowers?.find((p) => p.id === tile.independentId);
  if (power && !power.metBy.includes(0))
    return `<div class="inspector-title"><span class="inspector-icon">${icon('compass', 25)}</span><div><span class="eyebrow">INDEPENDENT TERRITORY</span><h2>An unknown settlement</h2></div>${tool('deselect', 'x', 'Close selection')}</div><p class="unit-description">Explore closer to the settlement center to meet this independent power.</p>`;
  if (power)
    return `<div class="inspector-title"><span class="inspector-icon">${icon(INDEPENDENT_KINDS[power.kind].icon, 25)}</span><div><span class="eyebrow">INDEPENDENT TERRITORY</span><h2>${esc(power.name)}</h2></div>${tool('deselect', 'x', 'Close selection')}</div><p class="unit-description">${INDEPENDENT_KINDS[power.kind].name} power · ${power.hostileTo.includes(0) ? 'Hostile garrison' : 'Peaceful relations'} · ${power.hp} defense. This territory is reserved until the settlement is incorporated or dispersed.</p>${button('independent', 'Meet this power', 'handshake', 'secondary small', `data-id="${power.id}"`)}`;
  const y = tileYields(tile),
    terrain = TERRAIN[tile.terrain];
  return `<div class="inspector-title"><span class="inspector-icon">${icon(tile.terrain === 'forest' ? 'tree' : tile.terrain === 'ocean' ? 'waves' : tile.terrain === 'mountain' || tile.terrain === 'hills' ? 'mountain' : 'leaf', 25)}</span><div><span class="eyebrow">${tile.owner === null ? 'UNCLAIMED LAND' : esc(s.players[tile.owner].name)}</span><h2>${tile.district === 'urban' ? 'Urban district' : terrain.name}</h2></div>${tool('deselect', 'x', 'Close selection')}</div><div class="city-stats">${stat('wheat', y.food, 'food')}${stat('hammer', y.production)}${stat('coins', y.gold, 'gold')}</div><p class="unit-description">${tile.district ? `${tile.district === 'urban' ? `Urban district · ${tile.buildings?.map((b) => BUILDINGS[b].name).join(' + ') || 'Two building slots'}${tile.specialists ? ` · ${tile.specialists} specialists` : ''}` : 'Rural district'}. ` : ''}${tile.resource ? `${esc(tile.resource[0].toUpperCase() + tile.resource.slice(1))} resource. ` : ''}${tile.improvement ? `Improved with a ${tile.improvement}.` : tile.terrain === 'mountain' ? 'Impassable terrain. A natural border for your empire.' : tile.terrain === 'ocean' ? 'Research Navigation to cross these waters.' : `${terrain.move} movement point${terrain.move > 1 ? 's' : ''} to enter.${terrain.defense ? ` +${terrain.defense} defense.` : ''}`}</p>`;
}
export function minimap(s: GameState) {
  let cells = '';
  for (const t of s.tiles) {
    const x = (t.q + Math.floor(t.r / 2) + (t.r % 2) / 2) * 7,
      y = t.r * 5.5;
    cells += `<rect x="${x}" y="${y}" width="7.5" height="6" fill="${t.revealed ? (t.owner === null ? TERRAIN[t.terrain].color : s.players[t.owner].color) : '#4e6560'}"/>`;
  }
  for (const c of s.cities)
    if (s.tiles[c.tile].revealed) {
      const t = s.tiles[c.tile];
      cells += `<circle cx="${((c.tile % WIDTH) + (t.r % 2) / 2) * 7 + 3}" cy="${t.r * 5.5 + 3}" r="3" fill="#fff3ca" stroke="#203c37" stroke-width="1.2"/>`;
    }
  for (const power of s.independentPowers ?? [])
    if (s.tiles[power.tile].revealed) {
      const t = s.tiles[power.tile];
      cells += `<circle cx="${((power.tile % WIDTH) + (t.r % 2) / 2) * 7 + 3}" cy="${t.r * 5.5 + 3}" r="2.5" fill="${power.hostileTo.includes(0) ? '#d69c89' : '#a4c5c3'}" stroke="#203c37" stroke-width="1"/>`;
    }
  return `<div class="mini-title"><span>${icon('globe', 13)} THE KNOWN WORLD</span><span>${Math.round((s.tiles.filter((t) => t.revealed).length / (WIDTH * HEIGHT)) * 100)}%</span></div><svg role="img" aria-label="World minimap. Click to center the map." viewBox="-3 -3 192 118" data-action="minimap">${cells}<path id="mini-view" d="" fill="none" stroke="#f5e7bc" stroke-width="1"/></svg><div class="mini-bottom"><span>CONTINENTS</span><span>SEED ${s.seed}</span></div>`;
}
export function researchDialog(s: GameState) {
  const p = s.players[0],
    available = availableTechs(p),
    income = empireYields(s).science;
  return `<div class="dialog-heading"><span class="eyebrow">IDEAS THAT CHANGE THE WORLD</span><h2>The pursuit of knowledge</h2><p>Every discovery opens a new possibility for your civilization.</p></div><div class="research-summary">${stat('science', `+${income} science / turn`, 'science')}<span>${p.techs.length} / ${TECHS.length} technologies discovered</span></div><div class="tech-eras">${AGES.map(
    (name, eraId) =>
      `<section class="tech-era"><div class="section-label"><span>${name}</span><span>0${eraId + 1}</span></div>${TECHS.filter(
        (t) => t.era === eraId,
      )
        .map((t) => {
          const done = p.techs.includes(t.id),
            current = p.research === t.id,
            unlocked = available.some((a) => a.id === t.id);
          return `<button class="tech-card ${done ? 'complete' : current ? 'current' : !unlocked ? 'locked' : ''}" data-action="choose-research" data-tech="${t.id}" ${done || !unlocked ? 'disabled' : ''}><div class="tech-top"><span class="tech-symbol">${icon(t.icon, 22)}</span>${done ? icon('check', 17) : current ? '<span class="tag">RESEARCHING</span>' : !unlocked ? icon('lock', 15) : `<span>${Math.ceil(t.cost / Math.max(1, income))} turns</span>`}</div><h3>${t.name}</h3><p>${t.description}</p><div class="tech-bottom">${done ? 'DISCOVERED' : t.requires.length ? t.requires.map((r) => TECHS.find((t) => t.id === r)!.name).join(' + ') : 'No prerequisites'}</div>${current ? bar(p.researchProgress, t.cost, 'science-bar') : ''}</button>`;
        })
        .join('')}</section>`,
  ).join(
    '',
  )}</div><p class="fine-print">Changing research resets progress on the current discovery.</p>`;
}
export function victoryDialog(s: GameState) {
  const p = s.players[0],
    capitalCount = s.cities.filter((c) => c.owner === 0 && c.capital).length;
  return `<div class="dialog-heading"><span class="eyebrow">HOW WILL YOU BE REMEMBERED?</span><h2>${s.winner !== null ? (s.winner === 0 ? 'Your legacy is written.' : 'An empire takes its place in history.') : 'Paths to a lasting legacy'}</h2><p>${s.winner !== null ? `${esc(s.players[s.winner].name)} achieved a ${s.victory!.toLowerCase()} victory on turn ${s.turn}.` : 'There is more than one way to change the course of history.'}</p></div><div class="victory-grid"><section><span class="victory-icon">${icon('telescope', 34)}</span><h3>Reach for the stars</h3><span class="eyebrow">SCIENTIFIC VICTORY</span><p>In the Modern Age, discover Rocketry, build a Spaceport, then complete the Orbital Expedition project.</p>${bar(p.techs.length, TECHS.length, 'science-bar')}<small>${p.techs.length} technologies discovered</small></section><section><span class="victory-icon">${icon('landmark', 34)}</span><h3>Inspire the world</h3><span class="eyebrow">CULTURAL VICTORY</span><p>Reach the Modern Age, discover the Mass Media civic, and accumulate ${CULTURE_TARGET} culture.</p>${bar(p.culture, CULTURE_TARGET, 'culture-bar')}<small>${p.culture} / ${CULTURE_TARGET} culture</small></section><section><span class="victory-icon">${icon('crown', 34)}</span><h3>Unite the continents</h3><span class="eyebrow">DOMINATION VICTORY</span><p>Take control of all three original capitals. A mighty army will light your path.</p>${bar(capitalCount, 3)}<small>${capitalCount} / 3 capitals controlled</small></section></div><div class="scoreboard"><div class="section-label">WORLD STANDINGS</div>${s.players.map((p) => `<div><span>${p.id === 0 || s.relations.find((r) => r.player === p.id)?.met || s.winner !== null ? esc(p.name) : 'Unknown civilization'} ${p.id === 0 ? '<small>YOU</small>' : ''}</span><b>${p.id === 0 || s.relations.find((r) => r.player === p.id)?.met || s.winner !== null ? score(s, p.id) : '—'}</b></div>`).join('')}</div><p class="fine-print">If no other victory is reached, the highest score wins on turn ${TURN_LIMIT}.</p>`;
}
export function helpDialog() {
  return `<div class="dialog-heading"><span class="eyebrow">YOUR FIRST CHAPTER</span><h2>Great things start small.</h2><p>Begin with a city, a scout, and a warrior. The rest is your story.</p></div><div class="help-grid">${[
    [
      'compass',
      '01',
      'Explore your world',
      'Select a unit marker, then click any highlighted hex to move. Scouts have three movement points. Forests and hills cost two.',
    ],
    [
      'landmark',
      '02',
      'Grow your civilization',
      'Select a city and open its production card. Place buildings in districts with two slots. Assign population growth to rural hexes or urban specialists. Settlers found towns; spend gold to promote them into cities.',
    ],
    [
      'science',
      '03',
      'Follow your curiosity',
      'Advance technologies with science and civics with culture. Equip social policies, allocate resources, and watch settlement happiness. Specialized towns supply nearby cities.',
    ],
    [
      'flag',
      '04',
      'Leave your mark',
      'Carry your leader across three ages, choose new civilizations, and spend legacy points. Win in the Modern Age through culture or an orbital expedition, or conquer all capitals.',
    ],
  ]
    .map(
      ([symbol, n, title, text]) =>
        `<section><span>${icon(symbol, 27)}<b>${n}</b></span><h3>${title}</h3><p>${text}</p></section>`,
    )
    .join(
      '',
    )}</div><div class="keyboard-guide"><span><kbd>Drag</kbd> Pan map</span><span><kbd>Scroll</kbd> Zoom</span><span><kbd>N</kbd> Next unit</span><span><kbd>Enter</kbd> Next turn</span><span><kbd>R</kbd> Research</span><span><kbd>Esc</kbd> Close</span></div><p class="fine-print">Your game saves automatically in this browser after every action. Download a save from the game menu to keep a portable copy.</p>`;
}
