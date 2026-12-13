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
  canSettle,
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
  <div class="resource-bar"><div class="resource gold" title="Treasury · Income minus unit upkeep">${icon('coins', 21)}<div><b>${player.gold}</b><small>+${yields.gold} <span>/ turn</span></small></div></div><div class="resource science" title="Science produced each turn">${icon('science', 21)}<div><b>+${yields.science}</b><small>Science</small></div></div><div class="resource culture" title="Culture · ${CULTURE_TARGET} needed for victory">${icon('culture', 21)}<div><b>${player.culture}<em>+${yields.culture}</em></b><small>Culture</small></div></div><div class="resource food" title="Total surplus food per turn">${icon('wheat', 21)}<div><b>+${yields.food}</b><small>Food</small></div></div><div class="resource production" title="Total production per turn">${icon('hammer', 21)}<div><b>+${yields.production}</b><small>Production</small></div></div></div>
  <div class="header-end"><div class="date"><span>${esc(year(s.turn))}</span><small>TURN ${s.turn} / 120</small></div>${tool('help', 'help', 'How to play (H)')}${tool('menu', 'menu', 'Game menu')}</div>`;
}
export function leftPanel(s: GameState) {
  const p = s.players[0],
    tech = TECHS.find((t) => t.id === p.research),
    income = empireYields(s);
  const explored = Math.round((s.tiles.filter((t) => t.revealed).length / s.tiles.length) * 100);
  return `<div class="empire-card"><div class="empire-symbol">${icon('sun', 28)}</div><div><span class="eyebrow">YOUR CIVILIZATION</span><h2>Aurelian Republic</h2></div></div>
  <button class="research-card paper" data-action="research"><div class="section-label"><span>${icon('science', 14)} RESEARCH</span>${icon('arrow-up-right', 15)}</div><div class="research-main"><span class="research-symbol">${icon(tech?.icon ?? 'science', 28)}</span><div><h3>${tech ? tech.name : 'Choose a discovery'}</h3><p>${tech ? `${Math.ceil((tech.cost - p.researchProgress) / Math.max(1, income.science))} turns remaining` : 'A new idea awaits'}</p></div></div>${bar(p.researchProgress, tech?.cost ?? 1, 'science-bar')}<div class="card-foot"><span>${tech ? 'A foundation for the future' : 'Open the technology tree'}</span>${icon('chevron-right', 14)}</div></button>
  <div class="legacy-card paper"><div class="section-label"><span>${icon('flag', 14)} A LEGACY BEGINS</span><span>01</span></div><h3>Beyond the horizon</h3><p>Send your scout into the unknown.<br/>A world of possibility awaits.</p><div class="exploration-stat">${icon('compass', 17)} <span>World explored</span><b>${explored}%</b></div>${bar(explored, 100)}<button class="text-button" data-action="next-unit">Find a unit ${icon('arrow-right', 14)}</button></div>
  <div class="empire-list"><div class="section-label"><span>YOUR CITIES</span><span>${s.cities.filter((c) => c.owner === 0).length}</span></div>${s.cities
    .filter((c) => c.owner === 0)
    .map(
      (c) =>
        `<button class="city-list-item" data-action="city" data-id="${c.id}"><span class="city-mini-icon">${icon(c.capital ? 'crown' : 'landmark', 17)}</span><span>${esc(c.name)}<small>${c.capital ? 'Capital city' : 'City'}</small></span><span class="population-pill">${icon('users', 12)} ${c.population}</span>${icon('chevron-right', 14)}</button>`,
    )
    .join('')}</div>`;
}
export function cityPanel(s: GameState, c: City) {
  const y = cityYields(s, c),
    product = productInfo(c.production),
    turns = Math.ceil((product.cost - c.progress) / y.production);
  return `<div class="inspector-title"><span class="inspector-icon">${icon(c.capital ? 'crown' : 'landmark', 24)}</span><div><span class="eyebrow">${c.capital ? 'CAPITAL CITY' : 'CITY'}</span><h2>${esc(c.name)}</h2></div>${tool('deselect', 'x', 'Close selection')}</div><div class="city-stats">${stat('users', c.population)}${stat('wheat', `+${y.food}`, 'food')}${stat('hammer', `+${y.production}`)}${stat('coins', `+${y.gold}`, 'gold')}${stat('science', `+${y.science}`, 'science')}</div>
  <div class="growth"><span>Population growth</span><b>${Math.ceil((14 + c.population * 8 - c.food) / y.food)} turns</b></div>${bar(c.food, 14 + c.population * 8, 'food-bar')}
  <button class="production-card" data-action="production" data-id="${c.id}"><span class="production-icon">${icon(product.icon, 24)}</span><span><small>IN PRODUCTION</small><b>${product.name}</b><span>${turns} ${turns === 1 ? 'turn' : 'turns'} remaining</span></span>${icon('chevron-right', 17)}${bar(c.progress, product.cost)}</button>`;
}
export function unitPanel(s: GameState, u: Unit) {
  const data = UNITS[u.kind];
  const tile = s.tiles[u.tile];
  return `<div class="inspector-title"><span class="inspector-icon">${icon(data.icon, 25)}</span><div><span class="eyebrow">${u.owner === 0 ? 'YOUR UNIT' : esc(s.players[u.owner].name)}</span><h2>${data.name}</h2></div>${tool('deselect', 'x', 'Close selection')}</div><div class="unit-stats">${stat('move', `${u.moves}/${data.moves} movement`)}${stat('heart', `${u.hp} HP`)}${data.strength ? stat('swords', strength(s, u)) : ''}</div><p class="unit-description">${data.description}</p>${u.owner === 0 ? `<div class="unit-actions">${u.kind === 'settler' ? button('settle', 'Found city', 'flag', 'primary small', `data-id="${u.id}" ${!canSettle(s, u) ? 'disabled' : ''}`) : u.kind === 'builder' ? button('improve', tile.terrain === 'hills' ? 'Build mine' : 'Build farm', 'hammer', 'primary small', `data-id="${u.id}"`) : button('fortify', u.fortified ? 'Fortified' : 'Fortify & heal', 'shield', 'secondary small', `data-id="${u.id}"`)}${button('next-unit', 'Next unit', 'arrow-right', 'text-button')}</div><div class="movement-tip">${icon('dot', 13)} ${u.moves > 0 ? 'Select a highlighted hex to move' : 'Movement spent. End your turn to continue.'}</div>` : ''}`;
}
export function tilePanel(s: GameState, tile: Tile) {
  const y = tileYields(tile),
    terrain = TERRAIN[tile.terrain];
  return `<div class="inspector-title"><span class="inspector-icon">${icon(tile.terrain === 'forest' ? 'tree' : tile.terrain === 'ocean' ? 'waves' : tile.terrain === 'mountain' || tile.terrain === 'hills' ? 'mountain' : 'leaf', 25)}</span><div><span class="eyebrow">${tile.owner === null ? 'UNCLAIMED LAND' : esc(s.players[tile.owner].name)}</span><h2>${terrain.name}</h2></div>${tool('deselect', 'x', 'Close selection')}</div><div class="city-stats">${stat('wheat', y.food, 'food')}${stat('hammer', y.production)}${stat('coins', y.gold, 'gold')}</div><p class="unit-description">${tile.resource ? `${esc(tile.resource[0].toUpperCase() + tile.resource.slice(1))} resource. ` : ''}${tile.improvement ? `Improved with a ${tile.improvement}.` : tile.terrain === 'mountain' ? 'Impassable terrain. A natural border for your empire.' : tile.terrain === 'ocean' ? 'Research Navigation to cross these waters.' : `${terrain.move} movement point${terrain.move > 1 ? 's' : ''} to enter.${terrain.defense ? ` +${terrain.defense} defense.` : ''}`}</p>`;
}
export function footer(s: GameState) {
  const available = s.units.filter((u) => u.owner === 0 && u.moves > 0 && !u.fortified).length;
  return `<div class="age-label"><span class="age-icon">${icon('sun', 26)}</span><div><small>CHAPTER I</small><span>${era(s.players[0])}</span></div></div><button class="turn-advice" data-action="${s.players[0].research ? 'next-unit' : 'research'}"><span class="status-dot"></span>${s.players[0].research ? (available ? `${available} ${available === 1 ? 'unit awaits' : 'units await'} your orders` : 'Your empire is ready') : 'Choose your next discovery'}${icon('chevron-right', 16)}</button><div class="turn-end"><span class="autosave">${icon('check-check', 14)} <span id="save-status">Autosave on</span></span>${button('end-turn', `<span>${s.winner !== null ? 'View result' : 'Next turn'}<small>${s.winner !== null ? s.victory + ' victory' : `TURN ${s.turn + 1}`}</small></span>${icon('arrow-right', 22)}`, undefined, 'end-turn')}</div>`;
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
  return `<div class="mini-title"><span>${icon('globe', 13)} THE KNOWN WORLD</span><span>${Math.round((s.tiles.filter((t) => t.revealed).length / (WIDTH * HEIGHT)) * 100)}%</span></div><svg role="img" aria-label="World minimap. Click to center the map." viewBox="-3 -3 192 118" data-action="minimap">${cells}<path id="mini-view" d="" fill="none" stroke="#f5e7bc" stroke-width="1"/></svg><div class="mini-bottom"><span>CONTINENTS</span><span>SEED ${s.seed}</span></div>`;
}
export function researchDialog(s: GameState) {
  const p = s.players[0],
    available = availableTechs(p),
    income = empireYields(s).science;
  return `<div class="dialog-heading"><span class="eyebrow">IDEAS THAT CHANGE THE WORLD</span><h2>The pursuit of knowledge</h2><p>Every discovery opens a new possibility for your civilization.</p></div><div class="research-summary">${stat('science', `+${income} science / turn`, 'science')}<span>${p.techs.length} / ${TECHS.length} technologies discovered</span></div><div class="tech-eras">${[
    'The foundations',
    'A flourishing world',
    'New horizons',
  ]
    .map(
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
    )
    .join(
      '',
    )}</div><p class="fine-print">Changing research resets progress on the current discovery.</p>`;
}
export function productionDialog(s: GameState, city: City) {
  const options = availableProducts(s, city),
    income = cityYields(s, city).production;
  return `<div class="dialog-heading"><span class="eyebrow">${esc(city.name.toUpperCase())} · ${stat('hammer', `+${income} / turn`)}</span><h2>Build your future</h2><p>Choose what your city will bring into the world next.</p></div>${[
    false,
    true,
  ]
    .map(
      (units) =>
        `<div class="section-label product-label">${units ? 'UNITS' : 'BUILDINGS & WONDERS'}</div><div class="product-grid">${options
          .filter((p) => p in UNITS === units)
          .map((key) => {
            const data = productInfo(key);
            return `<button class="product-option ${city.production === key ? 'current' : ''}" data-action="choose-production" data-product="${key}" data-id="${city.id}"><span class="product-symbol">${icon(data.icon, 25)}</span><span><h3>${data.name}</h3><p>${data.description}</p><small>${stat('hammer', data.cost)} <span>· ${Math.ceil((data.cost - (city.production === key ? city.progress : 0)) / income)} turns</span>${city.production === key ? '<b>IN PRODUCTION</b>' : ''}</small></span></button>`;
          })
          .join('')}</div>`,
    )
    .join(
      '',
    )}<p class="fine-print">Changing production resets progress on the current project. Completed units appear in or next to the city.</p>`;
}
export function diplomacyDialog(s: GameState) {
  return `<div class="dialog-heading"><span class="eyebrow">THE WORLD BEYOND YOUR BORDERS</span><h2>A meeting of civilizations</h2><p>Build lasting friendships. Or test the strength of your rivals.</p></div><div class="diplomacy-grid">${s.relations
    .map((r) => {
      const p = s.players[r.player];
      return `<section class="rival-card ${!r.met ? 'undiscovered' : ''}"><div class="rival-banner" style="--rival-color:${p.color}"><span class="rival-seal">${icon(r.met ? (r.player === 1 ? 'sun' : 'tree') : 'compass', 42)}</span><span class="eyebrow">${r.met ? (r.status === 'war' ? 'AT WAR' : r.favor >= 30 ? 'FRIENDLY' : r.favor < 0 ? 'WARY' : 'AT PEACE') : 'NOT YET ENCOUNTERED'}</span></div><div class="rival-info"><h3>${r.met ? p.name : 'An unknown civilization'}</h3><p>${r.met ? `Led by ${p.leader}` : 'Send your scouts farther to discover who shares this world.'}</p>${r.met ? `<div class="rival-stats">${stat('landmark', s.cities.filter((c) => c.owner === p.id).length + ' cities')}${stat('trophy', score(s, p.id) + ' score')}</div><div class="diplomacy-actions">${r.status === 'war' ? button('diplomacy-action', 'Negotiate peace · 60 gold', 'handshake', 'secondary', `data-player="${p.id}" data-kind="peace"`) : `${button('diplomacy-action', r.trade ? `Trade active · ${r.trade} turns` : 'Trade agreement · 30 gold', 'coins', 'secondary', `data-player="${p.id}" data-kind="trade" ${r.trade ? 'disabled' : ''}`)}${button('diplomacy-action', 'Send a gift · 25 gold', 'sparkles', 'secondary', `data-player="${p.id}" data-kind="gift"`)}${button('confirm-war', 'Declare war', 'swords', 'text-button danger', `data-player="${p.id}"`)}`}</div>` : ''}</div></section>`;
    })
    .join(
      '',
    )}</div><p class="fine-print">Trade agreements provide +3 gold each turn for 15 turns. Gifts improve relations by 25.</p>`;
}
export function victoryDialog(s: GameState) {
  const p = s.players[0],
    capitalCount = s.cities.filter((c) => c.owner === 0 && c.capital).length;
  return `<div class="dialog-heading"><span class="eyebrow">HOW WILL YOU BE REMEMBERED?</span><h2>${s.winner !== null ? (s.winner === 0 ? 'Your legacy is written.' : 'An empire takes its place in history.') : 'Paths to a lasting legacy'}</h2><p>${s.winner !== null ? `${esc(s.players[s.winner].name)} achieved a ${s.victory!.toLowerCase()} victory on turn ${s.turn}.` : 'There is more than one way to change the course of history.'}</p></div><div class="victory-grid"><section><span class="victory-icon">${icon('telescope', 34)}</span><h3>Reach for the stars</h3><span class="eyebrow">SCIENTIFIC VICTORY</span><p>Discover Astronomy and complete the Great Observatory in one of your cities.</p>${bar(p.techs.length, TECHS.length, 'science-bar')}<small>${p.techs.length} technologies discovered</small></section><section><span class="victory-icon">${icon('landmark', 34)}</span><h3>Inspire the world</h3><span class="eyebrow">CULTURAL VICTORY</span><p>Accumulate ${CULTURE_TARGET} culture through monuments, philosophy, and humanism.</p>${bar(p.culture, CULTURE_TARGET, 'culture-bar')}<small>${p.culture} / ${CULTURE_TARGET} culture</small></section><section><span class="victory-icon">${icon('crown', 34)}</span><h3>Unite the continents</h3><span class="eyebrow">DOMINATION VICTORY</span><p>Take control of all three original capitals. A mighty army will light your path.</p>${bar(capitalCount, 3)}<small>${capitalCount} / 3 capitals controlled</small></section></div><div class="scoreboard"><div class="section-label">WORLD STANDINGS</div>${s.players.map((p) => `<div><span>${p.id === 0 || s.relations.find((r) => r.player === p.id)?.met || s.winner !== null ? esc(p.name) : 'Unknown civilization'} ${p.id === 0 ? '<small>YOU</small>' : ''}</span><b>${p.id === 0 || s.relations.find((r) => r.player === p.id)?.met || s.winner !== null ? score(s, p.id) : '—'}</b></div>`).join('')}</div><p class="fine-print">If no other victory is reached, the highest score wins on turn 120.</p>`;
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
      'Select a city and open its production card. Build monuments for culture, libraries for science, and settlers to found new cities.',
    ],
    [
      'science',
      '03',
      'Follow your curiosity',
      'Open Research to choose a technology. New discoveries unlock buildings, stronger armies, and navigation across water.',
    ],
    [
      'flag',
      '04',
      'Leave your mark',
      'Win with culture, the Great Observatory, or control of all three capitals. Use the trophy button to follow your progress.',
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
