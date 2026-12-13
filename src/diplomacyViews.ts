import {
  AGREEMENTS,
  UNITS,
  hasAgreement,
  merchantDestinations,
  merchantOrigin,
  tradeCapacity,
  routeActive,
  importedResources,
  type GameState,
  type Unit,
} from './engine';
import { icon, esc } from './icons';
import { button, stat } from './views';

export function diplomacyDialog(s: GameState) {
  const player = s.players[0];
  return `<div class="dialog-heading"><span class="eyebrow">INFLUENCE & INTERNATIONAL RELATIONS</span><h2>A meeting of civilizations</h2><p>Spend influence on shared endeavors, alliances, sanctions, or support during war. Strong relationships unlock deeper cooperation.</p></div><div class="diplomatic-treasury">${icon('handshake', 24)}<b>${player.influence}</b><span>Influence available</span>${button('trade-routes', 'Trade routes', 'coins', 'secondary small')}</div><div class="diplomacy-grid">${s.relations
    .map((r) => {
      const p = s.players[r.player],
        active = r.agreements ?? [];
      return `<section class="rival-card ${!r.met ? 'undiscovered' : ''}"><div class="rival-banner" style="--rival-color:${p.color}"><span class="rival-seal">${icon(r.met ? 'flag' : 'compass', 40)}</span><span class="eyebrow">${!r.met ? 'UNKNOWN' : r.status === 'war' ? 'AT WAR' : hasAgreement(s, 0, p.id, 'alliance') ? 'ALLIED' : r.favor >= 30 ? 'FRIENDLY' : r.favor < 0 ? 'WARY' : 'AT PEACE'}</span></div><div class="rival-info"><h3>${r.met ? esc(p.name) : 'An unknown civilization'}</h3><p>${r.met ? `${esc(p.leader)} · Relationship ${r.favor}` : 'Send scouts to meet this civilization.'}</p>${
        r.met
          ? `${r.offer ? `<div class="diplomatic-offer"><b>Proposal received</b><p>${AGREEMENTS.find((a) => a.id === r.offer)!.name}</p>${button('propose-agreement', 'Accept proposal', 'check', 'primary small', `data-player="${p.id}" data-kind="${r.offer}"`)}${button('decline-offer', 'Decline', undefined, 'text-button', `data-player="${p.id}"`)}</div>` : ''}${(r.sanctionsTurns ?? 0) > 0 ? `<p class="diplomatic-warning">Sanctions · ${r.sanctionsTurns} turns · ${r.sanctionedBy === 0 ? 'Their' : 'Your'} income −4 gold</p>` : ''}${
              r.status === 'war'
                ? `<div class="war-support-panel"><b>War support ${r.warSupport ?? 0}</b><p>${(r.warSupport ?? 0) >= 0 ? 'Your' : 'Their'} diplomatic advantage. Prolonged wars increase unhappiness.</p>${button('influence-action', 'Rally support · 25 influence', 'flag', 'secondary', `data-player="${p.id}" data-kind="war-support"`)}</div>${button('diplomacy-action', 'Negotiate peace · 60 gold', 'handshake', 'secondary', `data-player="${p.id}" data-kind="peace"`)}`
                : `<div class="agreement-list">${AGREEMENTS.map((rule) => {
                    const a = active.find((a) => a.kind === rule.id);
                    return `<div class="agreement-item"><span>${icon(rule.icon, 19)}</span><div><b>${rule.name}</b><small>${a ? `${a.remaining} turns remaining${a.supported ? ' · SUPPORTED' : ''}` : rule.description}</small>${a ? (['research', 'culture'].includes(rule.id) && !a.supported ? button('support-agreement', 'Support · 10 influence', undefined, 'text-button', `data-player="${p.id}" data-kind="${rule.id}"`) : '') : button('propose-agreement', `${rule.cost} influence${r.favor < rule.favor ? ` · needs ${rule.favor} relationship` : ''}`, undefined, 'text-button', `data-player="${p.id}" data-kind="${rule.id}" ${player.influence < rule.cost || r.favor < rule.favor ? 'disabled' : ''}`)}</div>${a ? icon('check', 16) : ''}</div>`;
                  }).join(
                    '',
                  )}</div><div class="diplomacy-actions">${button('diplomacy-action', r.trade ? `Trade active · ${r.trade} turns` : 'Trade agreement · 30 gold', 'coins', 'secondary', `data-player="${p.id}" data-kind="trade" ${r.trade ? 'disabled' : ''}`)}${button('diplomacy-action', 'Send a gift · 25 gold', 'sparkles', 'secondary', `data-player="${p.id}" data-kind="gift"`)}${button('influence-action', 'Sanctions · 30 influence', 'coins', 'secondary', `data-player="${p.id}" data-kind="sanction" ${(r.sanctionsTurns ?? 0) > 0 ? 'disabled' : ''}`)}${button('confirm-war', 'Declare war', 'swords', 'text-button danger', `data-player="${p.id}"`)}</div>`
            }`
          : ''
      }</div></section>`;
    })
    .join(
      '',
    )}</div><p class="fine-print">Agreements consume influence from both sides. War ends agreements and trade between the belligerents. Review incoming AI proposals here; they do not spend your influence until you accept.</p>`;
}

export function tradeDialog(s: GameState, merchant?: Unit) {
  const routes = (s.tradeRoutes ?? []).filter((r) => r.owner === 0),
    destinations = merchant ? merchantDestinations(s, merchant) : [],
    origin = merchant ? merchantOrigin(s, merchant) : undefined;
  return `<div class="dialog-heading"><span class="eyebrow">COMMERCE & MAP CONNECTIONS</span><h2>Across borders, prosperity</h2><p>Move a merchant next to another settlement, then establish a route along an explored, traversable path. Foreign routes import its rural resources and earn 5 gold and 1 culture each turn; domestic routes earn 2 gold.</p></div><div class="trade-summary">${stat('coins', `${routes.length} / ${tradeCapacity(s)} routes`)}${stat('wheat', `${importedResources(s, 0).length} imported resources`)}</div>${merchant ? `<section class="merchant-destinations"><h3>Establish a new route</h3><p>Merchant from ${esc(origin?.name ?? 'your nearest settlement')} · ${merchant.moves} movement remaining</p>${destinations.length ? destinations.map((c) => `<button class="trade-destination" data-action="establish-route" data-id="${merchant.id}" data-city="${c.id}">${icon(c.owner === 0 ? 'landmark' : 'globe', 24)}<span><b>${esc(c.name)}</b><small>${esc(s.players[c.owner].name)} · ${c.owner === 0 ? 'Domestic connection' : 'Foreign trade and resources'}</small></span>${icon('arrow-right', 18)}</button>`).join('') : '<p class="fine-print">No eligible destination nearby. Move next to another peaceful settlement with movement remaining. A market increases route capacity.</p>'}</section>` : ''}<div class="section-label product-label">YOUR TRADE NETWORK</div><div class="trade-route-list">${
    routes.length
      ? routes
          .map((r) => {
            const from = s.cities.find((c) => c.id === r.origin)!,
              to = s.cities.find((c) => c.id === r.destination)!;
            return `<section class="trade-route"><div>${icon('coins', 23)}<span><h3>${esc(from.name)} → ${esc(to.name)}</h3><small>${r.remaining} turns · ${r.path.length - 1} hexes · ${routeActive(s, r) ? 'ACTIVE' : 'BLOCKADED'}</small></span></div><p>${r.partner === 0 ? 'Domestic trade' : 'Imports improved resources from ' + esc(to.name)}. ${routeActive(s, r) ? 'The route is clear.' : 'Hostile troops on the route prevent trade.'}</p><div>${button('focus-route', 'View route', 'map', 'text-button', `data-id="${r.id}"`)}${button('cancel-route', 'End route', undefined, 'text-button danger', `data-id="${r.id}"`)}</div></section>`;
          })
          .join('')
      : '<div class="empty-panel">' +
        icon('coins', 32) +
        '<h3>Your merchants await a destination</h3><p>Research Currency, train or purchase a merchant, and travel to another settlement.</p></div>'
  }</div><div class="dialog-actions">${button('resources', 'Allocate imported resources', 'wheat', 'secondary')}${button('diplomacy', 'Diplomacy', 'handshake', 'secondary')}</div>`;
}
