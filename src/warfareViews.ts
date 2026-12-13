import {
  UNITS,
  COMMANDER_PROMOTIONS,
  packedUnits,
  packableUnits,
  commanderCapacity,
  promotionCostCommander,
  deploymentSites,
  type GameState,
  type Unit,
} from './engine';
import { icon } from './icons';
import { bar, button } from './views';

export function armyDialog(s: GameState, commander: Unit) {
  const cargo = packedUnits(s, commander),
    nearby = packableUnits(s, commander),
    xp = commander.experience ?? 0,
    cost = promotionCostCommander(commander);
  return `<div class="dialog-heading"><span class="eyebrow">ARMY COMMANDER · ${commander.hp} HP</span><h2>An army, moving as one</h2><p>Pack adjacent land combat units, move your commander, then deploy onto free neighboring hexes. Deployed troops can act next turn. A commander lost in battle takes the packed army with it.</p></div><div class="army-summary"><span>${icon('users', 22)} ${cargo.length} / ${commanderCapacity(commander)} army slots</span><span>${icon('flag', 20)} +${commander.promotions?.includes('tactics') ? 8 : 3} strength within two hexes</span></div><div class="section-label product-label">PACKED ARMY</div><div class="army-units">${cargo.length ? cargo.map((u) => `<div>${icon(UNITS[u.kind].icon, 25)}<span><h3>${UNITS[u.kind].name}</h3><small>${u.hp} HP · Ready for deployment</small></span>${button('deploy-army', 'Deploy', 'arrow-right', 'secondary small', `data-id="${commander.id}" data-unit="${u.id}" ${!deploymentSites(s, commander).length ? 'disabled' : ''}`)}</div>`).join('') : '<p class="fine-print">No troops packed. Bring units next to the commander to assemble an army.</p>'}</div><div class="section-label product-label">NEARBY TROOPS</div><div class="army-units">${nearby.length ? nearby.map((u) => `<div>${icon(UNITS[u.kind].icon, 25)}<span><h3>${UNITS[u.kind].name}</h3><small>${u.hp} HP · ${u.moves} movement remaining</small></span>${button('pack-army', 'Pack unit', 'users', 'secondary small', `data-id="${commander.id}" data-unit="${u.id}"`)}</div>`).join('') : '<p class="fine-print">No available adjacent troops, or the army is full. Units and the commander need movement remaining to pack.</p>'}</div><div class="section-label product-label">COMMANDER PROMOTIONS · ${xp} / ${cost} EXPERIENCE</div>${bar(xp, cost)}<p class="fine-print">Nearby combat earns experience for this commander. Promote to strengthen your army.</p><div class="commander-promotions">${COMMANDER_PROMOTIONS.map((p) => `<button class="promotion-choice ${commander.promotions?.includes(p.id) ? 'selected' : ''}" data-action="promote-commander" data-id="${commander.id}" data-promotion="${p.id}" ${commander.promotions?.includes(p.id) || xp < cost ? 'disabled' : ''}>${icon(p.icon, 22)}<h3>${p.name}</h3><p>${p.description}</p><span>${commander.promotions?.includes(p.id) ? 'PROMOTED' : `${cost} EXPERIENCE`}</span></button>`).join('')}</div>`;
}
