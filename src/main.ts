import './style.css';
import {
  newGame,
  type GameState,
  type Unit,
  type Product,
  type Building,
  type TownFocus,
  type LegacyPath,
  UNITS,
  TERRAIN,
  SAVE_KEY,
  WIDTH,
  HEIGHT,
  serialize,
  deserialize,
  reachable,
  moveUnit,
  settle,
  improve,
  fortify,
  endTurn,
  setResearch,
  setProduction,
  diplomacy,
  tileYields,
  year,
  BUILDINGS,
  buildingSites,
  growthSites,
  specialistSites,
  allocateGrowth,
  purchaseProduct,
  promoteTown,
  setTownFocus,
  chooseCivic,
  choosePolicy,
  assignResource,
  transitionAge,
  deployed,
  rangedTargets,
  rangedAttack,
  combatPreview,
  packUnit,
  packedUnits,
  deployUnit,
  deploymentSites,
  promoteCommander,
  proposeAgreement,
  supportAgreement,
  influenceAction,
  declineOffer,
  establishTradeRoute,
  cancelTradeRoute,
  cleanResourceAssignments,
  plunderTradeRoute,
  type AgreementKind,
  powerAt,
  INDEPENDENT_KINDS,
  independentAction,
  levyIndependent,
  incorporateIndependent,
} from './engine';
import { World } from './world';
import { icon, crest, esc } from './icons';
import * as view from './views';
import * as empire from './empireViews';
import { armyDialog } from './warfareViews';
import { diplomacyDialog, tradeDialog } from './diplomacyViews';
import { independentDialog } from './independentViews';

const app = document.querySelector<HTMLDivElement>('#app')!;
let state: GameState;
let loadWarning = '';
try {
  const saved = localStorage.getItem(SAVE_KEY);
  state = saved ? deserialize(saved) : newGame();
} catch {
  state = newGame();
  loadWarning =
    'Your previous save could not be loaded. A new world is ready; the old save has not been overwritten.';
}
let preserveBrokenSave = !!loadWarning;
let world: World | null = null;
let selectedTile: number | null = state.cities.find((c) => c.owner === 0)?.tile ?? null;
let selectedUnitId: number | null = null;
let showYields = false;
let toastTimer = 0;
let dialogReturnFocus: HTMLElement | null = null;
let dialogKind = '';
let soundEnabled = false;
let soundContext: AudioContext | null = null;
let turning = false;
type Placement =
  | {
      kind: 'building' | 'growth' | 'specialist';
      cityId: number;
      product?: Building;
      purchase?: boolean;
    }
  | { kind: 'deployment'; commanderId: number; unitId: number };
let placement: Placement | null = null;
const initialChrome = `<div id="world"></div><div class="map-vignette"></div><div id="map-markers"></div><header id="header"></header><aside id="left-panel" aria-label="Empire overview"></aside><div class="world-heading"><span class="ornament">— ◇ —</span><span>A WORLD TO MAKE YOUR OWN</span><small>Explore. Build. Leave a legacy.</small></div><div class="map-tools" aria-label="Map controls">${view.tool('zoom-in', 'plus', 'Zoom in')}${view.tool('zoom-out', 'minus', 'Zoom out')}<span></span>${view.tool('home', 'locate', 'Center on capital')}${view.tool('rotate', 'rotate', 'Rotate map')}${view.tool('grid', 'layers', 'Toggle hex grid', 'aria-pressed="false"')}${view.tool('yields', 'wheat', 'Toggle resource yields', 'aria-pressed="false"')}</div><nav class="world-navigation" aria-label="World panels">${view.tool('diplomacy', 'handshake', 'Diplomacy')}${view.tool('victory', 'trophy', 'Victory progress')}${view.tool('chronicle', 'scroll', 'Chronicle')}</nav><section id="inspector" class="paper inspector" aria-label="Selected location"></section><div id="minimap" class="minimap"></div><div class="map-hint">${icon('move', 13)} Drag to explore <i>·</i> Scroll to zoom</div><footer id="footer"></footer><div id="tile-tooltip" role="tooltip"></div><div id="toast" role="status" aria-live="polite"></div><div id="dialog-root"></div><input type="file" id="import-file" accept=".json,application/json" hidden />`;
app.innerHTML = initialChrome;
const $ = (selector: string) => document.querySelector<HTMLElement>(selector)!;
$('.map-tools').insertAdjacentHTML(
  'beforeend',
  view.tool('cinematic', 'camera', 'Toggle cinematic view', 'aria-pressed="false"'),
);
app.insertAdjacentHTML(
  'beforeend',
  '<button class="cinematic-exit" data-action="cinematic">Return to game <kbd>Esc</kbd></button>',
);
function cinematic(enabled = !document.body.classList.contains('cinematic')) {
  document.body.classList.toggle('cinematic', enabled);
  world?.setCinematic(enabled);
  world?.resize();
  $('.map-tools [data-action="cinematic"]').setAttribute('aria-pressed', String(enabled));
  if (enabled) $('.cinematic-exit').focus();
  else $('.map-tools [data-action="cinematic"]').focus();
}
$('.world-navigation').insertAdjacentHTML(
  'afterbegin',
  view.tool('empire', 'landmark', 'Settlements') +
    view.tool('civics', 'culture', 'Civics and government') +
    view.tool('resources', 'coins', 'Resource allocation') +
    view.tool('trade-routes', 'ship', 'Trade routes') +
    view.tool('campaign', 'flag', 'Ages and legacies') +
    view.tool('independents', 'landmark', 'Independent powers'),
);
app.insertAdjacentHTML('beforeend', '<div id="placement-banner" hidden></div>');

function playSound(kind: 'select' | 'turn' | 'success' = 'select') {
  if (!soundEnabled) return;
  try {
    soundContext ??= new AudioContext();
    void soundContext.resume();
    const now = soundContext.currentTime;
    const frequencies =
      kind === 'turn' ? [261.6, 329.6, 392] : kind === 'success' ? [392, 523.25] : [440];
    for (const [i, f] of frequencies.entries()) {
      const oscillator = soundContext.createOscillator(),
        gain = soundContext.createGain();
      oscillator.type = 'sine';
      oscillator.frequency.value = f;
      gain.gain.setValueAtTime(0, now + i * 0.07);
      gain.gain.linearRampToValueAtTime(0.035, now + i * 0.07 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.07 + 0.4);
      oscillator.connect(gain);
      gain.connect(soundContext.destination);
      oscillator.start(now + i * 0.07);
      oscillator.stop(now + i * 0.07 + 0.45);
    }
  } catch {
    /* Sound is optional. */
  }
}
function toast(message: string, error = false) {
  const target = $('#toast');
  target.innerHTML = `${icon(error ? 'help' : 'check', 18)}<span>${esc(message)}</span>`;
  target.className = `visible ${error ? 'error' : ''}`;
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => target.classList.remove('visible'), 4200);
}
function save(showToast = false) {
  if (preserveBrokenSave) {
    if (showToast) {
      preserveBrokenSave = false;
    } else return;
  }
  try {
    localStorage.setItem(SAVE_KEY, serialize(state));
    if (showToast) toast('Your world has been saved in this browser.');
    $('#save-status').textContent = 'All changes saved';
  } catch {
    $('#save-status').textContent = 'Save unavailable';
    toast('Browser storage is unavailable. Download a save from the game menu.', true);
  }
}
function getSelectedUnit() {
  return state.units.find((u) => u.id === selectedUnitId);
}
function render() {
  $('#header').innerHTML = view.header(state);
  $('#left-panel').innerHTML = empire.leftPanel(state);
  $('#footer').innerHTML = empire.footer(state);
  $('#minimap').innerHTML = view.minimap(state);
  const unit = getSelectedUnit();
  if (selectedUnitId !== null && !unit) selectedUnitId = null;
  const tile = selectedTile === null ? undefined : state.tiles[selectedTile];
  const city = state.cities.find((c) => c.tile === selectedTile);
  const inspector = $('#inspector');
  inspector.hidden = !tile?.revealed;
  inspector.innerHTML = unit
    ? view.unitPanel(state, unit)
    : city && city.owner === 0
      ? empire.cityPanel(state, city)
      : tile?.revealed
        ? view.tilePanel(state, tile)
        : '';
  renderMarkers();
  world?.update(state);
  world?.setSelection(selectedTile, unit);
  if (placement) world?.setPlacement(placementTiles().map((t) => t.id));
  const banner = $('#placement-banner');
  banner.hidden = !placement;
  if (placement) {
    const title =
      placement.kind === 'deployment'
        ? 'Deploy your army'
        : placement.kind === 'building'
          ? `Place ${BUILDINGS[placement.product!].name}`
          : placement.kind === 'specialist'
            ? 'Assign a specialist'
            : 'Choose a rural expansion';
    const detail =
      placement.kind === 'deployment'
        ? 'Choose a free adjacent hex. Troops can act next turn.'
        : placement.kind === 'building'
          ? 'Two buildings per urban district. Rural improvements are replaced.'
          : 'Select a highlighted hex on the map.';
    banner.innerHTML = `<span>${icon(placement.kind === 'deployment' ? 'flag' : placement.kind === 'building' ? 'landmark' : 'sprout', 20)}<strong>${title}</strong><small>${detail}</small></span>${view.button('cancel-placement', 'Cancel', undefined, 'text-button')}`;
  }
  $('.world-heading').hidden = !!placement;
  if (world) projectMarkers(world);
  $('.world-heading').classList.toggle('subtle', state.turn > 3);
  layoutPanels();
}
function layoutPanels() {
  const panel = $('#left-panel'),
    inspector = $('#inspector');
  const bottom = inspector.hidden
    ? $('#footer').getBoundingClientRect().top - 20
    : inspector.getBoundingClientRect().top - 16;
  const available = bottom - panel.getBoundingClientRect().top;
  panel.style.maxHeight = `${Math.max(0, available)}px`;
  panel.style.visibility = available < 80 ? 'hidden' : 'visible';
}
function placementTiles() {
  if (!placement) return [];
  const choice = placement;
  if (choice.kind === 'deployment') {
    const commander = state.units.find((u) => u.id === choice.commanderId);
    return commander ? deploymentSites(state, commander) : [];
  }
  const city = state.cities.find((c) => c.id === choice.cityId);
  if (!city) return [];
  return placement.kind === 'building'
    ? buildingSites(state, city, placement.product!)
    : placement.kind === 'specialist'
      ? specialistSites(state, city)
      : growthSites(state, city);
}
function startPlacement(
  kind: 'building' | 'growth' | 'specialist',
  cityId: number,
  product?: Building,
  purchase = false,
) {
  const city = state.cities.find((c) => c.id === cityId && c.owner === 0);
  if (!city) return;
  placement = { kind, cityId, product, purchase };
  if (!placementTiles().length) {
    placement = null;
    toast(
      kind === 'building'
        ? 'Grow your settlement to create another building site.'
        : 'No valid district is available for this assignment.',
      true,
    );
    return;
  }
  selectedUnitId = null;
  selectedTile = city.tile;
  closeDialog();
  world?.focus(city.tile);
  render();
}
function finishPlacement(tileId: number) {
  if (!placement) return;
  const choice = placement;
  if (choice.kind === 'deployment') {
    const error = deployUnit(state, choice.commanderId, choice.unitId, tileId);
    if (error) {
      toast(error, true);
      return;
    }
    placement = null;
    selectedUnitId = choice.unitId;
    selectedTile = tileId;
    applyAction(null, 'Army unit deployed. It can act next turn.');
    return;
  }
  const error =
    choice.kind === 'building'
      ? choice.purchase
        ? purchaseProduct(state, choice.cityId, choice.product!, tileId)
        : setProduction(state, choice.cityId, choice.product!, tileId)
      : allocateGrowth(state, choice.cityId, tileId, choice.kind === 'specialist');
  if (error) {
    toast(error, true);
    return;
  }
  placement = null;
  selectedTile = state.cities.find((c) => c.id === choice.cityId)!.tile;
  applyAction(
    null,
    choice.kind === 'building'
      ? 'District selected. Your settlement is developing.'
      : 'Your new citizen has been assigned.',
  );
}
function renderMarkers() {
  let html = '';
  if (placement)
    for (const tile of placementTiles())
      html += `<button class="development-target" data-action="place-development" data-id="${tile.id}" data-tile="${tile.id}" data-height=".2" aria-label="${placement.kind === 'deployment' ? 'Deploy army unit' : placement.kind === 'building' ? 'Place building' : placement.kind === 'specialist' ? 'Assign specialist' : 'Expand settlement'} at hex ${tile.q}, ${tile.r}">${icon(placement.kind === 'deployment' ? 'flag' : placement.kind === 'building' ? 'plus' : 'sprout', 20)}</button>`;
  const selected = getSelectedUnit();
  if (!placement && selected?.owner === 0)
    for (const [id, cost] of reachable(state, selected)) {
      const t = state.tiles[id];
      html += `<button class="move-target" data-action="move-to" data-id="${id}" data-tile="${id}" data-height=".05" aria-label="Move ${UNITS[selected.kind].name} to ${TERRAIN[t.terrain].name} at ${t.q}, ${t.r}, ${cost} movement">${icon('dot', 12)}</button>`;
    }
  if (!placement && selected?.owner === 0)
    for (const tile of rangedTargets(state, selected))
      html += `<button class="ranged-target" data-action="fire-at" data-id="${tile.id}" data-tile="${tile.id}" data-height=".15" aria-label="Fire ${UNITS[selected.kind].name} at hex ${tile.q}, ${tile.r}">${icon('crosshair', 19)}</button>`;
  for (const city of state.cities)
    if (state.tiles[city.tile].revealed) {
      html += `<button class="map-city ${selectedTile === city.tile && selectedUnitId === null ? 'selected' : ''}" data-action="city" data-id="${city.id}" data-tile="${city.tile}" data-height="1.3" style="--faction:${state.players[city.owner].color}" aria-label="${esc(city.name)}, ${city.population} population"><span class="city-level">${city.population}</span>${city.capital ? icon('crown', 12) : ''}<b>${esc(city.name)}</b><span class="city-marker-status">${city.owner === 0 ? icon('hammer', 11) : icon('shield', 11)}</span></button>`;
    }
  for (const unit of state.units)
    if (deployed(unit) && state.tiles[unit.tile].revealed) {
      const selected = unit.id === selectedUnitId;
      html += `<button class="map-unit ${unit.owner === 0 ? 'friendly' : 'foreign'} ${selected ? 'selected' : ''} ${unit.moves === 0 ? 'spent' : ''}" data-action="unit" data-id="${unit.id}" data-tile="${unit.tile}" data-height=".65" style="--faction:${state.players[unit.owner].color}" title="${UNITS[unit.kind].name} · ${unit.hp} HP" aria-label="${unit.owner === 0 ? 'Your' : esc(state.players[unit.owner].name)} ${UNITS[unit.kind].name}" aria-pressed="${selected}">${icon(UNITS[unit.kind].icon, 19)}<span class="unit-health" style="width:${unit.hp * 0.7}%"></span>${unit.owner === 0 && unit.moves > 0 ? '<i class="unit-ready"></i>' : ''}</button>`;
    }
  for (const power of state.independentPowers ?? [])
    if (state.tiles[power.tile].revealed)
      html += `<button class="map-city map-independent" data-action="power-marker" data-id="${power.id}" data-tile="${power.tile}" data-height="1.9" style="--faction:${power.hostileTo.includes(0) ? '#d69c89' : '#a4c5c3'}" aria-label="${esc(power.name)}, independent power"><span class="city-level">${icon(INDEPENDENT_KINDS[power.kind].icon, 15)}</span><b>${esc(power.name)}</b><span class="city-marker-status">${icon(power.suzerain === 0 ? 'crown' : power.hostileTo.includes(0) ? 'swords' : 'handshake', 13)}</span></button>`;
  if (showYields)
    for (const tile of state.tiles)
      if (
        tile.revealed &&
        tile.terrain !== 'mountain' &&
        !state.cities.some((c) => c.tile === tile.id)
      ) {
        const y = tileYields(tile);
        html += `<span class="tile-yield" data-tile="${tile.id}" data-height=".2">${y.food ? view.stat('wheat', y.food, 'food') : ''}${y.production ? view.stat('hammer', y.production) : ''}${y.gold ? view.stat('coins', y.gold, 'gold') : ''}</span>`;
      }
  $('#map-markers').innerHTML = html;
}
function projectMarkers(map: World) {
  document.querySelectorAll<HTMLElement>('#map-markers [data-tile]').forEach((element) => {
    const point =
      element.dataset.action === 'unit'
        ? map.projectUnit(Number(element.dataset.id), Number(element.dataset.height))
        : map.project(Number(element.dataset.tile), Number(element.dataset.height));
    element.style.transform = `translate(${point.x}px, ${point.y}px) translate(-50%, -50%)`;
    element.style.visibility = point.visible ? 'visible' : 'hidden';
  });
  const miniview = document.querySelector('#mini-view');
  if (miniview) {
    const q = (Math.sqrt(3) / 3) * map.controls.target.x - map.controls.target.z / 3,
      r = (map.controls.target.z * 2) / 3,
      x = (q + r / 2) * 7,
      y = r * 5.5;
    miniview.setAttribute('d', `M${x - 22},${y - 14}h44v28h-44z`);
  }
}
function selectUnit(id: number, focus = false) {
  placement = null;
  const unit = state.units.find((u) => u.id === id);
  if (!unit) return;
  selectedUnitId = id;
  selectedTile = unit.tile;
  if (focus) world?.focus(unit.tile);
  render();
  playSound();
}
function selectTile(id: number) {
  if (placement) {
    finishPlacement(id);
    return;
  }
  const tile = state.tiles[id];
  if (!tile.revealed) {
    toast('Uncharted territory. Move a scout closer to reveal it.');
    return;
  }
  const selected = getSelectedUnit();
  if (selected?.owner === 0 && rangedTargets(state, selected).some((t) => t.id === id)) {
    applyAction(rangedAttack(state, selected.id, id), 'Ranged attack resolved.');
    return;
  }
  if (selected?.owner === 0 && selected.tile !== id && reachable(state, selected).has(id)) {
    const result = moveUnit(state, selected.id, id);
    if (result) toast(result, true);
    else {
      selectedTile = selected.tile;
      playSound();
      render();
      save();
      if (state.winner !== null) openDialog('victory');
    }
    return;
  }
  const unit = state.units.find((u) => deployed(u) && u.tile === id && u.owner === 0);
  const city = state.cities.find((c) => c.tile === id);
  if (unit && !city) {
    selectUnit(unit.id);
    return;
  }
  selectedTile = id;
  selectedUnitId = null;
  render();
  playSound();
  const power = powerAt(state, id);
  if (power) openDialog('independent', power.id);
}
function nextUnit() {
  const units = state.units.filter(
    (u) => u.owner === 0 && deployed(u) && u.moves > 0 && !u.fortified,
  );
  if (!units.length) {
    toast('All units have orders. You can end your turn.');
    return;
  }
  const index = units.findIndex((u) => u.id === selectedUnitId);
  selectUnit(units[(index + 1) % units.length].id, true);
}
function hover(id: number | null, x: number, y: number) {
  const tooltip = $('#tile-tooltip');
  if (id === null || dialogKind) {
    tooltip.hidden = true;
    return;
  }
  const t = state.tiles[id];
  if (!t.revealed) {
    tooltip.hidden = true;
    return;
  }
  tooltip.hidden = false;
  const yields = tileYields(t);
  tooltip.innerHTML = `<b>${TERRAIN[t.terrain].name}</b>${t.resource ? `<span class="tooltip-resource">${esc(t.resource)}</span>` : ''}<div>${view.stat('wheat', yields.food, 'food')}${view.stat('hammer', yields.production)}${view.stat('coins', yields.gold, 'gold')}</div>`;
  const attacker = getSelectedUnit(),
    ranged = !!attacker && rangedTargets(state, attacker).some((t) => t.id === id);
  const prediction =
    attacker?.owner === 0 && (ranged || reachable(state, attacker).has(id))
      ? combatPreview(state, attacker, id, ranged)
      : null;
  if (prediction)
    tooltip.innerHTML = `<div class="combat-preview"><strong>${ranged ? 'Ranged attack' : 'Melee attack'}</strong><span>${prediction.attack} attack · ${prediction.defense} defense</span><b>${prediction.dealt} damage dealt</b><span>${prediction.received} damage received</span>${(prediction.city || prediction.power) && ranged ? '<small>Melee troops must capture or disperse settlements.</small>' : ''}</div>`;
  tooltip.style.left = `${Math.min(window.innerWidth - 175, x + 20)}px`;
  tooltip.style.top = `${Math.min(window.innerHeight - 180, y + 22)}px`;
}

function menuContent() {
  return `<div class="dialog-heading menu-heading"><span class="menu-crest">${crest}</span><span class="eyebrow">YOUR WORLD. YOUR STORY.</span><h2>Empires of Earth</h2><p>${esc(year(state.turn))} · Turn ${state.turn} · Seed ${state.seed}</p></div><div class="menu-actions">${view.button('save', 'Save game', 'save', 'primary')}${view.button('export', 'Download save', 'download', 'secondary')}${view.button('import', 'Import a save', 'upload', 'secondary')}${view.button('sound', soundEnabled ? 'Sound on' : 'Sound off', soundEnabled ? 'volume' : 'mute', 'secondary')}${view.button('new-world', 'Begin a new world', 'globe', 'secondary')}${view.button('help', 'How to play', 'help', 'secondary')}</div><p class="fine-print">An original civilization strategy game.<br/>Historical art adapted from <a href="https://wildfiregames.com/" target="_blank" rel="noreferrer">Wildfire Games</a> · <a href="./assets/0ad/README.md" target="_blank" rel="noreferrer">CC BY-SA 3.0 art credits</a>.</p>`;
}
function openDialog(kind: string, id?: number) {
  if (!dialogKind) dialogReturnFocus = document.activeElement as HTMLElement;
  dialogKind = kind;
  let html = '',
    size = '';
  if (kind === 'research') {
    html = view.researchDialog(state);
    size = 'wide';
  } else if (kind === 'production') {
    const city = state.cities.find((c) => c.id === id && c.owner === 0);
    if (!city) return;
    html = empire.productionDialog(state, city);
  } else if (kind === 'army') {
    const commander = state.units.find(
      (u) => u.id === id && u.owner === 0 && u.kind === 'commander',
    );
    if (!commander) return;
    html = armyDialog(state, commander);
  } else if (kind === 'diplomacy') html = diplomacyDialog(state);
  else if (kind === 'independents' || kind === 'independent') html = independentDialog(state, id);
  else if (kind === 'independent-war') {
    const power = state.independentPowers?.find((p) => p.id === id);
    html = `<div class="dialog-heading"><span class="eyebrow">AN END TO DIPLOMACY</span><h2>Begin hostilities?</h2><p>Reset your standing with ${esc(power?.name ?? 'this power')}, end your envoy mission, and allow combat with its garrison.</p></div><div class="dialog-actions">${view.button('independent', 'Keep the peace', 'handshake', 'secondary', `data-id="${id}"`)}${view.button('independent-action', 'Begin hostilities', 'swords', 'primary danger', `data-id="${id}" data-kind="hostility"`)}</div>`;
    size = 'compact';
  } else if (kind === 'trade-routes')
    html = tradeDialog(
      state,
      state.units.find((u) => u.id === id && u.kind === 'merchant' && u.owner === 0),
    );
  else if (kind === 'victory') {
    html = view.victoryDialog(state);
    size = 'wide';
  } else if (kind === 'help') html = view.helpDialog();
  else if (kind === 'civics') {
    html = empire.civicDialog(state);
    size = 'wide';
  } else if (kind === 'policies') html = empire.policyDialog(state);
  else if (kind === 'resources') html = empire.resourceDialog(state);
  else if (kind === 'empire') html = empire.empireDialog(state);
  else if (kind === 'campaign') {
    html = empire.campaignDialog(state);
    size = 'wide';
  } else if (kind === 'settlement') {
    const city = state.cities.find((c) => c.id === id && c.owner === 0);
    if (!city) return;
    html = empire.settlementDialog(state, city);
  } else if (kind === 'chronicle')
    html = `<div class="dialog-heading"><span class="eyebrow">THE STORY SO FAR</span><h2>Chronicle of an empire</h2><p>Every great civilization begins with a single moment.</p></div><div class="chronicle">${state.events.map((e) => `<article><span class="event-icon ${e.type}">${icon(e.type === 'war' ? 'swords' : e.type === 'good' ? 'sparkles' : 'scroll', 18)}</span><div><small>TURN ${e.turn} · ${esc(year(e.turn))}</small><p>${esc(e.text)}</p></div></article>`).join('')}</div>`;
  else if (kind === 'menu') {
    html = menuContent();
    size = 'compact';
  } else if (kind === 'new-world') {
    html = empire.setupDialog();
    size = 'wide';
  } else if (kind === 'war') {
    const player = state.players[id!];
    html = `<div class="dialog-heading"><span class="eyebrow">A TURNING POINT</span><h2>Declare war?</h2><p>This will end trade with the ${esc(player.name)} and allow your armies to attack each other.</p></div><div class="dialog-actions">${view.button('diplomacy', 'Keep the peace', 'handshake', 'secondary')}${view.button('diplomacy-action', 'Declare war', 'swords', 'primary danger', `data-player="${id}" data-kind="war"`)}</div>`;
    size = 'compact';
  }
  $('#dialog-root').innerHTML =
    `<div class="modal-backdrop" data-action="backdrop"><section class="dialog ${size}" role="dialog" aria-modal="true" aria-label="${kind === 'war' ? 'Declare war' : kind[0].toUpperCase() + kind.slice(1)}" tabindex="-1">${view.tool('close-dialog', 'x', 'Close dialog')}${html}</section></div>`;
  $('#tile-tooltip').hidden = true;
  for (const selector of [
    '#header',
    '#left-panel',
    '#footer',
    '#inspector',
    '#world',
    '#map-markers',
    '.map-tools',
    '.world-navigation',
    '#minimap',
    '#placement-banner',
  ])
    $(selector).setAttribute('inert', '');
  $('.dialog').focus();
}
function closeDialog() {
  dialogKind = '';
  $('#dialog-root').innerHTML = '';
  document.querySelectorAll('[inert]').forEach((el) => el.removeAttribute('inert'));
  if (dialogReturnFocus?.isConnected) dialogReturnFocus.focus();
}
function applyAction(error: string | null, message?: string) {
  if (error) toast(error, true);
  else {
    render();
    save();
    playSound('success');
    if (message) toast(message);
  }
}
async function advanceTurn() {
  if (turning) return;
  if (state.transition) {
    openDialog('campaign');
    return;
  }
  placement = null;
  if (state.winner !== null) {
    openDialog('victory');
    return;
  }
  turning = true;
  const button = document.querySelector<HTMLButtonElement>('[data-action="end-turn"]')!;
  button.disabled = true;
  button.innerHTML = `<span>History unfolds…</span>${icon('globe', 22)}`;
  await new Promise((resolve) => window.setTimeout(resolve, 180));
  const eventCount = state.events[0];
  endTurn(state);
  selectedTile = getSelectedUnit()?.tile ?? selectedTile;
  render();
  save();
  playSound('turn');
  turning = false;
  if (state.winner !== null) openDialog('victory');
  else if (state.transition) openDialog('campaign');
  else if (state.events[0] !== eventCount) toast(state.events[0].text);
}
async function handleAction(element: HTMLElement, event: MouseEvent) {
  const action = element.dataset.action!,
    id = Number(element.dataset.id);
  if (action === 'backdrop') {
    if (event.target === element) closeDialog();
    return;
  }
  event.preventDefault();
  if (action === 'end-turn') {
    await advanceTurn();
    return;
  }
  if (action === 'close-dialog') {
    closeDialog();
    return;
  }
  if (
    [
      'research',
      'diplomacy',
      'victory',
      'help',
      'chronicle',
      'menu',
      'new-world',
      'production',
      'civics',
      'policies',
      'resources',
      'empire',
      'campaign',
      'settlement',
      'army',
      'trade-routes',
      'independents',
      'independent',
      'independent-war',
    ].includes(action)
  ) {
    openDialog(action, id);
    return;
  }
  if (action === 'power-marker' || action === 'focus-independent') {
    const power = state.independentPowers?.find((p) => p.id === id);
    if (!power) return;
    if (action === 'power-marker') selectTile(power.tile);
    else {
      closeDialog();
      selectedTile = power.tile;
      selectedUnitId = null;
      world?.focus(power.tile);
      render();
    }
    return;
  }
  if (
    action === 'independent-action' ||
    action === 'levy-independent' ||
    action === 'incorporate-independent'
  ) {
    const error =
      action === 'levy-independent'
        ? levyIndependent(state, id)
        : action === 'incorporate-independent'
          ? incorporateIndependent(state, id)
          : independentAction(
              state,
              id,
              element.dataset.kind as 'befriend' | 'support' | 'hostility',
            );
    applyAction(error);
    if (!error) openDialog(action === 'incorporate-independent' ? 'empire' : 'independent', id);
    return;
  }
  if (
    action === 'propose-agreement' ||
    action === 'support-agreement' ||
    action === 'influence-action' ||
    action === 'decline-offer'
  ) {
    const partner = Number(element.dataset.player);
    const error =
      action === 'propose-agreement'
        ? proposeAgreement(state, partner, element.dataset.kind as AgreementKind)
        : action === 'support-agreement'
          ? supportAgreement(state, partner, element.dataset.kind as AgreementKind)
          : action === 'decline-offer'
            ? declineOffer(state, partner)
            : influenceAction(state, partner, element.dataset.kind as 'sanction' | 'war-support');
    applyAction(error);
    if (!error) openDialog('diplomacy');
    return;
  }
  if (action === 'establish-route') {
    const error = establishTradeRoute(state, id, Number(element.dataset.city));
    if (!error) selectedUnitId = null;
    applyAction(error);
    if (!error) openDialog('trade-routes');
    return;
  }
  if (action === 'cancel-route') {
    const error = cancelTradeRoute(state, id);
    cleanResourceAssignments(state);
    applyAction(error);
    if (!error) openDialog('trade-routes');
    return;
  }
  if (action === 'focus-route') {
    const route = state.tradeRoutes?.find((r) => r.id === id);
    if (route) {
      closeDialog();
      world?.focus(route.path[Math.floor(route.path.length / 2)]);
    }
    return;
  }
  if (action === 'plunder-route') {
    const error = plunderTradeRoute(state, Number(element.dataset.route), id);
    cleanResourceAssignments(state);
    applyAction(error);
    return;
  }
  if (action === 'choose-research') {
    const error = setResearch(state, element.dataset.tech!);
    if (!error) closeDialog();
    applyAction(error, 'Your scholars have begun their work.');
  } else if (action === 'choose-production') {
    const product = element.dataset.product as Product;
    if (product in BUILDINGS) {
      startPlacement('building', id, product as Building);
      return;
    }
    const error = setProduction(state, id, element.dataset.product as Product);
    if (!error) closeDialog();
    applyAction(error, 'A new project is underway.');
  } else if (action === 'purchase-product') {
    const product = element.dataset.purchase as Product;
    if (product in BUILDINGS) {
      startPlacement('building', id, product as Building, true);
      return;
    }
    const error = purchaseProduct(state, id, product);
    applyAction(error);
    if (!error) openDialog('production', id);
  } else if (action === 'choose-civic') {
    const error = chooseCivic(state, element.dataset.civic!);
    if (!error) closeDialog();
    applyAction(error, 'A new civic is being developed.');
  } else if (action === 'develop' || action === 'specialist')
    startPlacement(action === 'develop' ? 'growth' : 'specialist', id);
  else if (action === 'place-development') finishPlacement(id);
  else if (action === 'cancel-placement') {
    placement = null;
    render();
  } else if (action === 'promote-town') {
    const error = promoteTown(state, id);
    applyAction(error, 'Your town has become a city.');
    if (!error) openDialog('settlement', id);
  } else if (action === 'town-focus') {
    const error = setTownFocus(state, id, element.dataset.focus as TownFocus);
    applyAction(error);
    if (!error) openDialog('settlement', id);
  } else if (action === 'transition-age') {
    const civilization = ($('.dialog input[name="next-civilization"]:checked') as HTMLInputElement)
        .value,
      bonus = ($('.dialog input[name="legacy-bonus"]:checked') as HTMLInputElement).value;
    const error = transitionAge(state, civilization, (bonus || null) as LegacyPath | null);
    if (!error) {
      placement = null;
      closeDialog();
    }
    applyAction(error, 'A new age begins. Your legacy carries forward.');
  } else if (action === 'fire-at') {
    selectTile(id);
  } else if (action === 'pack-army') {
    const error = packUnit(state, id, Number(element.dataset.unit));
    applyAction(error);
    if (!error) openDialog('army', id);
  } else if (action === 'deploy-army') {
    placement = { kind: 'deployment', commanderId: id, unitId: Number(element.dataset.unit) };
    selectedUnitId = id;
    selectedTile = state.units.find((u) => u.id === id)!.tile;
    closeDialog();
    world?.focus(selectedTile);
    render();
  } else if (action === 'promote-commander') {
    const error = promoteCommander(state, id, element.dataset.promotion!);
    applyAction(error);
    if (!error) openDialog('army', id);
  } else if (action === 'unit') {
    const target = state.units.find((u) => u.id === id),
      selected = getSelectedUnit();
    if (
      target &&
      target.owner !== 0 &&
      selected?.owner === 0 &&
      (reachable(state, selected).has(target.tile) ||
        rangedTargets(state, selected).some((t) => t.id === target.tile))
    )
      selectTile(target.tile);
    else selectUnit(id);
  } else if (action === 'city') {
    const city = state.cities.find((c) => c.id === id);
    if (!city) return;
    const unit = getSelectedUnit();
    if (
      city.owner !== 0 &&
      unit?.owner === 0 &&
      (reachable(state, unit).has(city.tile) ||
        rangedTargets(state, unit).some((t) => t.id === city.tile))
    )
      selectTile(city.tile);
    else {
      closeDialog();
      placement = null;
      selectedTile = city.tile;
      selectedUnitId = null;
      world?.focus(city.tile);
      render();
      playSound();
    }
  } else if (action === 'next-unit') nextUnit();
  else if (action === 'move-to') selectTile(id);
  else if (action === 'deselect') {
    placement = null;
    selectedTile = null;
    selectedUnitId = null;
    render();
  } else if (action === 'settle') {
    const error = settle(state, id);
    if (!error) selectedUnitId = null;
    applyAction(error, 'A new town joins your civilization. Promote it when you are ready.');
  } else if (action === 'improve') {
    const error = improve(state, id);
    if (!error) selectedUnitId = null;
    applyAction(error, 'A lasting improvement to your land.');
  } else if (action === 'fortify')
    applyAction(fortify(state, id), 'Unit fortified. It will heal at the end of each turn.');
  else if (action === 'confirm-war') openDialog('war', Number(element.dataset.player));
  else if (action === 'diplomacy-action') {
    const error = diplomacy(
      state,
      Number(element.dataset.player),
      element.dataset.kind as 'war' | 'peace' | 'gift' | 'trade',
    );
    applyAction(error);
    if (!error) {
      openDialog('diplomacy');
      toast(state.events[0].text);
    }
  } else if (action === 'home') {
    const city =
      state.cities.find((c) => c.owner === 0 && c.capital) ??
      state.cities.find((c) => c.owner === 0);
    if (city) world?.focus(city.tile);
  } else if (action === 'zoom-in') world?.zoom(1.22);
  else if (action === 'zoom-out') world?.zoom(1 / 1.22);
  else if (action === 'rotate') world?.rotate();
  else if (action === 'cinematic') cinematic();
  else if (action === 'grid') {
    world?.toggleGrid();
    element.setAttribute('aria-pressed', String(world?.hexGrid));
  } else if (action === 'yields') {
    showYields = !showYields;
    element.setAttribute('aria-pressed', String(showYields));
    renderMarkers();
    if (world) projectMarkers(world);
  } else if (action === 'minimap') {
    const rect = element.getBoundingClientRect();
    const col = Math.floor(((event.clientX - rect.left) / rect.width) * WIDTH),
      row = Math.floor(((event.clientY - rect.top) / rect.height) * HEIGHT);
    world?.focus(Math.max(0, Math.min(state.tiles.length - 1, row * WIDTH + col)));
  } else if (action === 'save') save(true);
  else if (action === 'export') {
    const blob = new Blob([serialize(state)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `empires-of-earth-turn-${state.turn}.json`;
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast('Your save is ready to download.');
  } else if (action === 'import') ($('#import-file') as HTMLInputElement).click();
  else if (action === 'sound') {
    soundEnabled = !soundEnabled;
    if (soundEnabled) playSound('success');
    openDialog('menu');
  } else if (action === 'start-world') {
    const seed = Number(($('.seed-input') as HTMLInputElement).value);
    if (!Number.isSafeInteger(seed) || seed < 1 || seed > 4294967295) {
      toast('Choose a whole-number seed between 1 and 4,294,967,295.', true);
      return;
    }
    const leaderId = ($('.dialog input[name="leader"]:checked') as HTMLInputElement).value,
      civilization = ($('.dialog input[name="civilization"]:checked') as HTMLInputElement).value;
    state = newGame(seed, { leaderId, civilization });
    placement = null;
    selectedTile = state.cities[0].tile;
    selectedUnitId = null;
    preserveBrokenSave = false;
    closeDialog();
    render();
    world?.focus(state.cities[0].tile, true);
    save();
    toast('A new world. A new chapter.');
  }
}
document.addEventListener('click', (event) => {
  const element = (event.target as Element).closest<HTMLElement>('[data-action]');
  if (element) void handleAction(element, event);
});
document.addEventListener('pointerover', (event) => {
  const marker = (event.target as HTMLElement).closest<HTMLElement>('#map-markers [data-tile]');
  if (marker) hover(Number(marker.dataset.tile), event.clientX, event.clientY);
});
document.addEventListener('pointerout', (event) => {
  if ((event.target as HTMLElement).closest('#map-markers [data-tile]')) hover(null, 0, 0);
});
window.addEventListener('resize', layoutPanels);
document.addEventListener('change', (event) => {
  const element = event.target as HTMLSelectElement;
  if (element.matches('[data-policy-slot]')) {
    const error = choosePolicy(state, Number(element.dataset.policySlot), element.value);
    applyAction(error);
    if (!error) openDialog('policies');
  } else if (element.matches('[data-resource]')) {
    const error = assignResource(
      state,
      Number(element.dataset.resource),
      element.value === '' ? null : Number(element.value),
    );
    applyAction(error);
    if (!error) openDialog('resources');
  }
});
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && document.body.classList.contains('cinematic')) {
    cinematic(false);
    return;
  }
  if (event.key === 'F10' && !dialogKind) {
    event.preventDefault();
    cinematic();
    return;
  }
  if (dialogKind) {
    if (event.key === 'Escape') {
      event.preventDefault();
      closeDialog();
    }
    if (event.key === 'Tab') {
      const elements = [
        ...document.querySelectorAll<HTMLElement>(
          '.dialog button:not(:disabled), .dialog input, .dialog a, .dialog select',
        ),
      ];
      const first = elements[0],
        last = elements.at(-1);
      if (
        event.shiftKey &&
        (document.activeElement === first || document.activeElement === $('.dialog'))
      ) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    }
    return;
  }
  if (
    (event.target as HTMLElement).matches('input, textarea, select') ||
    event.ctrlKey ||
    event.metaKey ||
    event.altKey
  )
    return;
  if (event.key === 'Enter' && !(event.target as HTMLElement).closest('button, a')) {
    event.preventDefault();
    void advanceTurn();
  } else if (event.key.toLowerCase() === 'n') nextUnit();
  else if (event.key.toLowerCase() === 'r') openDialog('research');
  else if (event.key.toLowerCase() === 'h') openDialog('help');
  else if (event.key.toLowerCase() === 'c') openDialog('civics');
  else if (event.key === 'Escape') {
    placement = null;
    selectedUnitId = null;
    selectedTile = null;
    render();
  }
});
$('#import-file').addEventListener('change', async (event) => {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;
  try {
    if (file.size > 2_000_000) throw new Error('This save file is too large.');
    const imported = deserialize(await file.text());
    state = imported;
    placement = null;
    preserveBrokenSave = false;
    selectedTile = state.cities.find((c) => c.owner === 0)?.tile ?? null;
    selectedUnitId = null;
    closeDialog();
    render();
    if (selectedTile !== null) world?.focus(selectedTile);
    save();
    toast(`Welcome back. Your world is restored to turn ${state.turn}.`);
  } catch (error) {
    toast(error instanceof Error ? error.message : 'Could not read this save.', true);
  }
  input.value = '';
});

render();
try {
  world = new World($('#world'), state, { select: selectTile, hover, project: projectMarkers });
  world.setSelection(selectedTile);
  render();
} catch (error) {
  console.error(error);
  $('#world').innerHTML =
    `<div class="webgl-error"><span>${icon('globe', 48)}</span><h2>Your world needs WebGL</h2><p>Enable hardware acceleration or use a browser with WebGL support, then reload this page.</p>${view.button('export', 'Download current save', 'download', 'primary')}</div>`;
}
if (loadWarning) window.setTimeout(() => toast(loadWarning, true), 600);
else if (state.turn === 1)
  window.setTimeout(() => toast('Welcome, founder. Select your scout to begin exploring.'), 900);
if (state.winner !== null) openDialog('victory');
else if (state.transition) openDialog('campaign');
