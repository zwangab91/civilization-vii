import './style.css';
import {
  newGame,
  type GameState,
  type Unit,
  type Product,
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
} from './engine';
import { World } from './world';
import { icon, crest, esc } from './icons';
import * as view from './views';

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
const initialChrome = `<div id="world"></div><div class="map-vignette"></div><div id="map-markers"></div><header id="header"></header><aside id="left-panel" aria-label="Empire overview"></aside><div class="world-heading"><span class="ornament">— ◇ —</span><span>A WORLD TO MAKE YOUR OWN</span><small>Explore. Build. Leave a legacy.</small></div><div class="map-tools" aria-label="Map controls">${view.tool('zoom-in', 'plus', 'Zoom in')}${view.tool('zoom-out', 'minus', 'Zoom out')}<span></span>${view.tool('home', 'locate', 'Center on capital')}${view.tool('rotate', 'rotate', 'Rotate map')}${view.tool('grid', 'layers', 'Toggle hex grid', 'aria-pressed="true"')}${view.tool('yields', 'wheat', 'Toggle resource yields', 'aria-pressed="false"')}</div><nav class="world-navigation" aria-label="World panels">${view.tool('diplomacy', 'handshake', 'Diplomacy')}${view.tool('victory', 'trophy', 'Victory progress')}${view.tool('chronicle', 'scroll', 'Chronicle')}</nav><section id="inspector" class="paper inspector" aria-label="Selected location"></section><div id="minimap" class="minimap"></div><div class="map-hint">${icon('move', 13)} Drag to explore <i>·</i> Scroll to zoom</div><footer id="footer"></footer><div id="tile-tooltip" role="tooltip"></div><div id="toast" role="status" aria-live="polite"></div><div id="dialog-root"></div><input type="file" id="import-file" accept=".json,application/json" hidden />`;
app.innerHTML = initialChrome;
const $ = (selector: string) => document.querySelector<HTMLElement>(selector)!;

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
  $('#left-panel').innerHTML = view.leftPanel(state);
  $('#footer').innerHTML = view.footer(state);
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
      ? view.cityPanel(state, city)
      : tile?.revealed
        ? view.tilePanel(state, tile)
        : '';
  renderMarkers();
  world?.update(state);
  world?.setSelection(selectedTile, unit);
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
  panel.style.maxHeight = `${Math.max(100, bottom - panel.getBoundingClientRect().top)}px`;
}
function renderMarkers() {
  let html = '';
  const selected = getSelectedUnit();
  if (selected?.owner === 0)
    for (const [id, cost] of reachable(state, selected)) {
      const t = state.tiles[id];
      html += `<button class="move-target" data-action="move-to" data-id="${id}" data-tile="${id}" data-height=".05" aria-label="Move ${UNITS[selected.kind].name} to ${TERRAIN[t.terrain].name} at ${t.q}, ${t.r}, ${cost} movement">${icon('dot', 12)}</button>`;
    }
  for (const city of state.cities)
    if (state.tiles[city.tile].revealed) {
      html += `<button class="map-city ${selectedTile === city.tile && selectedUnitId === null ? 'selected' : ''}" data-action="city" data-id="${city.id}" data-tile="${city.tile}" data-height="1.3" style="--faction:${state.players[city.owner].color}" aria-label="${esc(city.name)}, ${city.population} population"><span class="city-level">${city.population}</span>${city.capital ? icon('crown', 12) : ''}<b>${esc(city.name)}</b><span class="city-marker-status">${city.owner === 0 ? icon('hammer', 11) : icon('shield', 11)}</span></button>`;
    }
  for (const unit of state.units)
    if (state.tiles[unit.tile].revealed) {
      const selected = unit.id === selectedUnitId;
      html += `<button class="map-unit ${unit.owner === 0 ? 'friendly' : 'foreign'} ${selected ? 'selected' : ''} ${unit.moves === 0 ? 'spent' : ''}" data-action="unit" data-id="${unit.id}" data-tile="${unit.tile}" data-height=".65" style="--faction:${state.players[unit.owner].color}" title="${UNITS[unit.kind].name} · ${unit.hp} HP" aria-label="${unit.owner === 0 ? 'Your' : esc(state.players[unit.owner].name)} ${UNITS[unit.kind].name}" aria-pressed="${selected}">${icon(UNITS[unit.kind].icon, 19)}<span class="unit-health" style="width:${unit.hp * 0.7}%"></span>${unit.owner === 0 && unit.moves > 0 ? '<i class="unit-ready"></i>' : ''}</button>`;
    }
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
    const point = map.project(Number(element.dataset.tile), Number(element.dataset.height));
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
  const unit = state.units.find((u) => u.id === id);
  if (!unit) return;
  selectedUnitId = id;
  selectedTile = unit.tile;
  if (focus) world?.focus(unit.tile);
  render();
  playSound();
}
function selectTile(id: number) {
  const tile = state.tiles[id];
  if (!tile.revealed) {
    toast('Uncharted territory. Move a scout closer to reveal it.');
    return;
  }
  const selected = getSelectedUnit();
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
  const unit = state.units.find((u) => u.tile === id && u.owner === 0);
  const city = state.cities.find((c) => c.tile === id);
  if (unit && !city) {
    selectUnit(unit.id);
    return;
  }
  selectedTile = id;
  selectedUnitId = null;
  render();
  playSound();
}
function nextUnit() {
  const units = state.units.filter((u) => u.owner === 0 && u.moves > 0 && !u.fortified);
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
  tooltip.style.left = `${Math.min(window.innerWidth - 175, x + 20)}px`;
  tooltip.style.top = `${Math.min(window.innerHeight - 180, y + 22)}px`;
}

function menuContent() {
  return `<div class="dialog-heading menu-heading"><span class="menu-crest">${crest}</span><span class="eyebrow">YOUR WORLD. YOUR STORY.</span><h2>Empires of Earth</h2><p>${esc(year(state.turn))} · Turn ${state.turn} · Seed ${state.seed}</p></div><div class="menu-actions">${view.button('save', 'Save game', 'save', 'primary')}${view.button('export', 'Download save', 'download', 'secondary')}${view.button('import', 'Import a save', 'upload', 'secondary')}${view.button('sound', soundEnabled ? 'Sound on' : 'Sound off', soundEnabled ? 'volume' : 'mute', 'secondary')}${view.button('new-world', 'Begin a new world', 'globe', 'secondary')}${view.button('help', 'How to play', 'help', 'secondary')}</div><p class="fine-print">An original civilization strategy game.<br/>All landscapes and settlements are procedurally created.</p>`;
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
    html = view.productionDialog(state, city);
  } else if (kind === 'diplomacy') html = view.diplomacyDialog(state);
  else if (kind === 'victory') {
    html = view.victoryDialog(state);
    size = 'wide';
  } else if (kind === 'help') html = view.helpDialog();
  else if (kind === 'chronicle')
    html = `<div class="dialog-heading"><span class="eyebrow">THE STORY SO FAR</span><h2>Chronicle of an empire</h2><p>Every great civilization begins with a single moment.</p></div><div class="chronicle">${state.events.map((e) => `<article><span class="event-icon ${e.type}">${icon(e.type === 'war' ? 'swords' : e.type === 'good' ? 'sparkles' : 'scroll', 18)}</span><div><small>TURN ${e.turn} · ${esc(year(e.turn))}</small><p>${esc(e.text)}</p></div></article>`).join('')}</div>`;
  else if (kind === 'menu') {
    html = menuContent();
    size = 'compact';
  } else if (kind === 'new-world') {
    html = `<div class="dialog-heading"><span class="eyebrow">A NEW BEGINNING</span><h2>A blank page in history.</h2><p>Start a fresh world with new terrain. Your current autosave will be replaced. Download a save first to keep it.</p></div><label class="seed-label" for="world-seed">World seed</label><input id="world-seed" class="seed-input" type="number" min="1" max="4294967295" value="${Math.floor(Math.random() * 999999) + 1}"/><p class="fine-print">The same seed creates the same world. Your capital begins with a scout and a warrior.</p><div class="dialog-actions">${view.button('menu', 'Go back', undefined, 'secondary')}${view.button('start-world', 'Write a new history', 'arrow-right', 'primary')}</div>`;
    size = 'compact';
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
    ].includes(action)
  ) {
    openDialog(action, id);
    return;
  }
  if (action === 'choose-research') {
    const error = setResearch(state, element.dataset.tech!);
    if (!error) closeDialog();
    applyAction(error, 'Your scholars have begun their work.');
  } else if (action === 'choose-production') {
    const error = setProduction(state, id, element.dataset.product as Product);
    if (!error) closeDialog();
    applyAction(error, 'A new project is underway.');
  } else if (action === 'unit') {
    const target = state.units.find((u) => u.id === id),
      selected = getSelectedUnit();
    if (
      target &&
      target.owner !== 0 &&
      selected?.owner === 0 &&
      reachable(state, selected).has(target.tile)
    )
      selectTile(target.tile);
    else selectUnit(id);
  } else if (action === 'city') {
    const city = state.cities.find((c) => c.id === id);
    if (!city) return;
    const unit = getSelectedUnit();
    if (city.owner !== 0 && unit?.owner === 0 && reachable(state, unit).has(city.tile))
      selectTile(city.tile);
    else {
      selectedTile = city.tile;
      selectedUnitId = null;
      world?.focus(city.tile);
      render();
      playSound();
    }
  } else if (action === 'next-unit') nextUnit();
  else if (action === 'move-to') selectTile(id);
  else if (action === 'deselect') {
    selectedTile = null;
    selectedUnitId = null;
    render();
  } else if (action === 'settle') {
    const error = settle(state, id);
    if (!error) selectedUnitId = null;
    applyAction(error, 'A new city joins your civilization.');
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
    state = newGame(seed);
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
window.addEventListener('resize', layoutPanels);
document.addEventListener('keydown', (event) => {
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
  else if (event.key === 'Escape') {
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
