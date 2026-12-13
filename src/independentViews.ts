import { INDEPENDENT_KINDS, incorporationError, levyError, type GameState } from './engine';
import { icon, esc } from './icons';
import { button } from './views';

export function independentDialog(s: GameState, id?: number) {
  const known = (s.independentPowers ?? []).filter((p) => p.metBy.includes(0));
  const power = known.find((p) => p.id === id);
  const playerName = (owner: number | null) =>
    owner === null
      ? 'No suzerain'
      : owner === 0
        ? 'Your civilization'
        : s.relations.find((r) => r.player === owner)?.met
          ? esc(s.players[owner].name)
          : 'An unmet civilization';
  if (!power)
    return `<div class="dialog-heading"><span class="eyebrow">ENVOYS & LOCAL ALLIES</span><h2>Independent powers</h2><p>Explore to meet self-governing settlements. Build standing with influence, compete for suzerainty, and gain an ally’s support.</p></div><div class="independent-overview">${known.length ? known.map((p) => `<button class="independent-card" data-action="independent" data-id="${p.id}"><span class="independent-seal">${icon(INDEPENDENT_KINDS[p.kind].icon, 30)}</span><span><b>${esc(p.name)}</b><small>${INDEPENDENT_KINDS[p.kind].name} · ${p.hostileTo.includes(0) ? 'Hostile' : 'Peaceful'}</small><small>${playerName(p.suzerain)} · Your standing ${p.standing[0] ?? 0}</small></span>${icon('arrow-right', 20)}</button>`).join('') : '<div class="empty-panel">' + icon('compass', 36) + '<h3>More neighbors await</h3><p>Move scouts beyond your borders to discover independent settlements.</p></div>'}</div><p class="fine-print">Reach 100 standing to become suzerain. An existing suzerain holds its position until a challenger leads by at least 20. Influence invested in envoys produces standing over several turns.</p>`;
  const kind = INDEPENDENT_KINDS[power.kind],
    hostile = power.hostileTo.includes(0),
    standing = power.standing[0] ?? 0,
    mission = power.envoys[0] ?? 0;
  const incorporation = incorporationError(s, power.id),
    levy = levyError(s, power.id);
  const inactive = s.winner !== null || !!s.transition;
  return `<div class="dialog-heading independent-heading"><span class="independent-seal">${icon(kind.icon, 36)}</span><span class="eyebrow">${kind.name.toUpperCase()} INDEPENDENT POWER</span><h2>${esc(power.name)}</h2><p>${hostile ? 'Hostile garrison. Its raiders strike nearby armies; sending envoys restores peace.' : 'A self-governing settlement open to your envoys and support.'}</p></div><div class="independent-status"><span>${icon(hostile ? 'swords' : 'handshake', 18)}${hostile ? 'HOSTILE' : 'AT PEACE'}</span><span>${icon('shield', 18)}${power.hp} / 100 defense</span><span>${icon('crown', 18)}${playerName(power.suzerain)}</span></div><section class="standing-panel"><div><b>Your standing</b><strong>${standing} <small>/ 200</small></strong></div><div class="standing-track" role="progressbar" aria-label="Standing with ${esc(power.name)}" aria-valuenow="${standing}" aria-valuemin="0" aria-valuemax="200"><span style="width:${standing / 2}%"></span><i></i></div><p>${mission ? `Envoys active · +5 standing per turn · ${mission} turns remaining` : 'No envoy mission underway'}${power.suzerain === 0 ? ` · Suzerain for ${power.suzerainTurns} turns` : ''}</p><div class="standing-rivals">${s.players
    .slice(1)
    .filter((p) => power.metBy.includes(p.id))
    .map((p) => `<span>${playerName(p.id)} <b>${power.standing[p.id] ?? 0}</b></span>`)
    .join(
      '',
    )}</div></section><div class="independent-benefit">${icon(kind.icon, 24)}<div><b>Suzerain benefit</b><p>${kind.description}</p></div></div><div class="independent-actions"><section><h3>Build a relationship</h3><p>100 standing earns suzerainty. Overtake an incumbent by 20 standing to replace it.</p>${button('independent-action', 'Send envoys · 20 influence', 'handshake', 'secondary', `data-id="${power.id}" data-kind="befriend" ${inactive || mission > 0 || standing >= 200 || s.players[0].influence < 20 ? 'disabled' : ''}`)}<small>Restores peace and adds 50 standing over 10 turns.</small>${button('independent-action', 'Offer support · 15 influence', 'sparkles', 'secondary', `data-id="${power.id}" data-kind="support" ${inactive || hostile || standing >= 200 || s.players[0].influence < 15 ? 'disabled' : ''}`)}<small>Immediately adds 20 standing.</small></section><section><h3>Exercise suzerainty</h3><p>Choose military support or expand your empire with this settlement.</p>${button('levy-independent', 'Levy troops', 'flag', 'secondary', `data-id="${power.id}" ${levy ? 'disabled' : ''}`)}<small>20 influence + 50 gold · 10 turns of service. ${esc(levy ?? 'Troops appear exhausted next to this settlement.')}</small>${button('incorporate-independent', 'Incorporate settlement', 'landmark', 'primary', `data-id="${power.id}" ${incorporation ? 'disabled' : ''}`)}<small>80 influence + 100 gold · ${esc(incorporation ?? 'Adds a town with three population. Your levied troops become permanent.')}</small></section></div><div class="dialog-actions">${button('focus-independent', 'View settlement', 'map', 'secondary', `data-id="${power.id}"`)}${button('independents', 'All independent powers', undefined, 'text-button')}${!hostile ? button('independent-war', 'Begin hostilities', 'swords', 'text-button danger', `data-id="${power.id}" ${inactive ? 'disabled' : ''}`) : ''}</div><p class="fine-print">Influence available: ${s.players[0].influence} · Treasury: ${s.players[0].gold} gold. Ranged attacks can weaken a garrison; melee troops must disperse it. Age transitions retain half of each civilization’s standing.</p>`;
}
