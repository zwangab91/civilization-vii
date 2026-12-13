import { icon, esc } from './icons';
import { bar, button, stat, tool } from './views';
import {
  AGES,
  AGE_LENGTH,
  TURN_LIMIT,
  TECHS,
  CIVICS,
  POLICIES,
  LEADERS,
  CIVILIZATIONS,
  BUILDINGS,
  UNITS,
  CULTURE_TARGET,
  type GameState,
  type City,
  type LegacyPath,
  empireYields,
  cityYields,
  productInfo,
  availableProducts,
  availableCivics,
  availableTechs,
  policySlots,
  settlementLimit,
  settlementHappiness,
  promotionCost,
  resourceSlots,
  availableResources,
  RESOURCE_BONUSES,
  TOWN_FOCUSES,
  suppliedCity,
  townSupply,
  legacyProgress,
  purchaseCost,
  buildingSites,
  specialistSites,
} from './engine';

export function leftPanel(s: GameState) {
  const p = s.players[0],
    tech = TECHS.find((t) => t.id === p.research),
    civic = CIVICS.find((c) => c.id === p.civic),
    income = empireYields(s),
    settlements = s.cities.filter((c) => c.owner === 0),
    growth = settlements.filter((c) => c.pendingGrowth);
  const researchCard = (
    kind: string,
    heading: string,
    name: string,
    progress: number,
    cost: number,
    rate: number,
    symbol: string,
  ) =>
    `<button class="research-card paper" data-action="${kind}"><div class="section-label"><span>${icon(kind === 'research' ? 'science' : 'culture', 14)} ${heading}</span>${icon('arrow-up-right', 15)}</div><div class="research-main"><span class="research-symbol">${icon(symbol, 27)}</span><div><h3>${name}</h3><p>${cost ? `${Math.ceil((cost - progress) / Math.max(1, rate))} turns remaining` : 'Choose the next step'}</p></div></div>${bar(progress, cost || 1, kind === 'research' ? 'science-bar' : 'culture-bar')}<div class="card-foot"><span>${kind === 'research' ? 'Technologies & discoveries' : 'Civics & social policies'}</span>${icon('chevron-right', 14)}</div></button>`;
  return `<button class="empire-card" data-action="empire"><span class="empire-symbol">${icon(CIVILIZATIONS.find((c) => c.id === p.civilization)?.icon ?? 'sun', 28)}</span><div><span class="eyebrow">${esc(LEADERS.find((l) => l.id === p.leaderId)?.name ?? 'YOUR CIVILIZATION')}</span><h2>${esc(p.name)}</h2></div></button>${researchCard('research', 'RESEARCH', tech?.name ?? 'Choose research', p.researchProgress, tech?.cost ?? 0, income.science, tech?.icon ?? 'science')}${researchCard('civics', 'CIVIC RESEARCH', civic?.name ?? 'Choose a civic', p.civicProgress, civic?.cost ?? 0, income.culture, civic?.icon ?? 'culture')}<button class="settlement-count paper" data-action="empire">${icon('landmark', 17)}<span>${settlements.length} settlements <small>Limit ${settlementLimit(p)}</small></span>${icon('chevron-right', 15)}</button>${growth.map((c) => `<button class="decision-card" data-action="develop" data-id="${c.id}">${icon('sprout', 18)}<span><b>${esc(c.name)} is growing</b><small>${c.pendingGrowth} population awaiting placement</small></span>${icon('chevron-right', 14)}</button>`).join('')}`;
}
export function cityPanel(s: GameState, c: City) {
  const y = cityYields(s, c),
    product = productInfo(c.production),
    happy = settlementHappiness(s, c),
    town = c.kind === 'town';
  return `<div class="inspector-title"><span class="inspector-icon">${icon(town ? 'flag' : c.capital ? 'crown' : 'landmark', 24)}</span><div><span class="eyebrow">${town ? 'TOWN' : c.capital ? 'CAPITAL CITY' : 'CITY'}</span><h2>${esc(c.name)}</h2></div>${tool('deselect', 'x', 'Close selection')}</div><div class="city-stats">${stat('users', c.population)}${stat('wheat', `+${y.food}`, 'food')}${stat('hammer', `+${y.production}`)}${stat('coins', `+${y.gold}`, 'gold')}${stat('science', `+${y.science}`, 'science')}</div><div class="happiness-row ${happy < 0 ? 'unhappy' : ''}"><span>${icon('sun', 13)} ${happy >= 0 ? '+' : ''}${happy} happiness</span><span>${c.celebrationTurns ? `Celebration · ${c.celebrationTurns} turns` : `${c.celebrationProgress}/100 celebration`}</span></div>${c.pendingGrowth ? `<button class="growth-choice" data-action="develop" data-id="${c.id}">${icon('sprout', 17)} Place ${c.pendingGrowth} new ${c.pendingGrowth === 1 ? 'citizen' : 'citizens'} ${icon('arrow-right', 16)}</button>` : `<div class="growth"><span>${town && c.focus !== 'growth' ? 'Specialized town · growth paused' : 'Population growth'}</span><b>${y.food ? Math.ceil((14 + c.population * 8 - c.food) / y.food) + ' turns' : '—'}</b></div>${bar(c.food, 14 + c.population * 8, 'food-bar')}`}${town ? `<button class="production-card" data-action="settlement" data-id="${c.id}"><span class="production-icon">${icon('coins', 24)}</span><span><small>TOWN SPECIALIZATION</small><b>${TOWN_FOCUSES.find((f) => f.id === c.focus)!.name}</b><span>Production is converted to gold</span></span>${icon('chevron-right', 17)}</button>` : `<button class="production-card" data-action="production" data-id="${c.id}"><span class="production-icon">${icon(product.icon, 24)}</span><span><small>IN PRODUCTION</small><b>${product.name}</b><span>${Math.max(0, Math.ceil((product.cost - c.progress) / Math.max(1, y.production)))} turns remaining</span></span>${icon('chevron-right', 17)}${bar(c.progress, product.cost)}</button>`}<div class="inspector-links">${button('settlement', 'Manage', 'settings', 'text-button', `data-id="${c.id}"`)}${button('production', town ? 'Purchase' : 'Build & purchase', town ? 'coins' : 'hammer', 'text-button', `data-id="${c.id}"`)}</div>`;
}
export function footer(s: GameState) {
  const growth = s.cities.find((c) => c.owner === 0 && c.pendingGrowth),
    p = s.players[0],
    unitCount = s.units.filter((u) => u.owner === 0 && u.moves > 0 && !u.fortified).length;
  const action = s.transition
    ? 'campaign'
    : growth
      ? 'develop'
      : !p.research
        ? 'research'
        : !p.civic
          ? 'civics'
          : 'next-unit';
  return `<button class="age-label" data-action="campaign"><span class="age-icon">${icon(s.age === 0 ? 'sun' : s.age === 1 ? 'ship' : 'cog', 26)}</span><div><small>AGE ${['I', 'II', 'III'][s.age]} · ${s.ageProgress}%</small><span>${AGES[s.age]} Age</span>${bar(s.ageProgress, 100)}</div></button><button class="turn-advice" data-action="${action}" ${growth ? `data-id="${growth.id}"` : ''}><span class="status-dot"></span>${s.transition ? 'Choose your next civilization' : growth ? `${growth.name}: place new population` : !p.research ? 'Choose a technology' : !p.civic ? 'Choose a civic' : `${unitCount} units await orders`}${icon('chevron-right', 16)}</button><div class="turn-end"><span class="autosave">${icon('check-check', 14)}<span id="save-status">Autosave on</span></span>${button('end-turn', `<span>${s.winner !== null ? 'View result' : s.transition ? 'Next age' : 'Next turn'}<small>${s.winner !== null ? s.victory + ' victory' : s.transition ? 'CHOOSE CIVILIZATION' : `TURN ${s.turn + 1}`}</small></span>${icon('arrow-right', 22)}`, undefined, 'end-turn')}</div>`;
}
export function productionDialog(s: GameState, city: City) {
  const y = cityYields(s, city),
    options = availableProducts(s, city);
  return `<div class="dialog-heading"><span class="eyebrow">${esc(city.name.toUpperCase())} · ${city.kind.toUpperCase()}</span><h2>Build your future</h2><p>${city.kind === 'town' ? 'Towns purchase with gold. Promote to a city to build with production.' : 'Place buildings in urban districts. Each district holds two buildings; converting a rural district replaces its improvement.'}</p></div><div class="production-summary">${stat('coins', s.players[0].gold + ' available', 'gold')}${stat('hammer', `+${y.production} production / turn`)}${stat('users', city.population + ' population')}</div>${[
    false,
    true,
  ]
    .map(
      (units) =>
        `<div class="section-label product-label">${units ? 'UNITS' : 'BUILDINGS & PROJECTS'}</div><div class="product-grid">${options
          .filter((p) => p in UNITS === units)
          .map((key) => {
            const data = productInfo(key),
              turns = Math.ceil(
                (data.cost -
                  (city.production === key ? city.progress : (city.projectProgress[key] ?? 0))) /
                  Math.max(1, y.production),
              );
            return `<div class="product-choice ${city.production === key ? 'current' : ''}"><div class="product-choice-heading"><span class="product-symbol">${icon(data.icon, 27)}</span><div><h3>${data.name}</h3><p>${data.description}</p></div></div><div class="product-actions">${city.kind === 'city' ? button('choose-production', `${city.production === key ? 'Continue' : 'Build'} · ${turns} turns`, 'hammer', 'secondary small', `data-product="${key}" data-id="${city.id}"`) : ''}${key !== 'launch' ? button('purchase-product', `${purchaseCost(key)}`, 'coins', 'secondary small', `data-purchase="${key}" data-id="${city.id}" ${s.players[0].gold < purchaseCost(key) ? 'disabled' : ''}`) : ''}</div></div>`;
          })
          .join('')}</div>`,
    )
    .join(
      '',
    )}<p class="fine-print">Switching projects preserves invested production. Buildings require an available map district. Purchases complete immediately.</p>`;
}
export function civicDialog(s: GameState) {
  const p = s.players[0],
    income = empireYields(s).culture,
    available = availableCivics(p);
  return `<div class="dialog-heading"><span class="eyebrow">THE IDEAS THAT BIND A PEOPLE</span><h2>Shape your society</h2><p>Cultural output advances civic research and unlocks policies. Your policies turn those ideas into empire-wide benefits.</p></div><div class="research-summary">${stat('culture', `+${income} culture / turn`, 'culture')}${button('policies', `Social policies · ${policySlots(p)} slots`, 'landmark', 'secondary small')}</div><div class="tech-eras">${AGES.map(
    (name, age) =>
      `<section class="tech-era"><div class="section-label"><span>${name}</span><span>${age > p.age ? 'FUTURE AGE' : ''}</span></div>${CIVICS.filter(
        (c) => c.age === age,
      )
        .map((c) => {
          const done = p.civics.includes(c.id),
            current = p.civic === c.id,
            unlocked = available.some((a) => a.id === c.id);
          return `<button class="tech-card ${done ? 'complete' : current ? 'current' : !unlocked ? 'locked' : ''}" data-action="choose-civic" data-civic="${c.id}" ${done || !unlocked ? 'disabled' : ''}><div class="tech-top"><span class="tech-symbol">${icon(c.icon, 22)}</span>${done ? icon('check', 17) : current ? '<span class="tag">RESEARCHING</span>' : unlocked ? `${Math.ceil(c.cost / Math.max(1, income))} turns` : icon('lock', 15)}</div><h3>${c.name}</h3><p>${c.description}</p><div class="tech-bottom">${done ? 'DISCOVERED' : c.requires.map((id) => CIVICS.find((c) => c.id === id)!.name).join(' + ') || 'Age foundation'}</div>${current ? bar(p.civicProgress, c.cost, 'culture-bar') : ''}</button>`;
        })
        .join('')}</section>`,
  ).join('')}</div>`;
}
export function policyDialog(s: GameState) {
  const p = s.players[0],
    unlocked = POLICIES.filter((x) => p.civics.includes(x.civic));
  return `<div class="dialog-heading"><span class="eyebrow">GOVERNMENT & SOCIAL POLICIES</span><h2>The character of your empire</h2><p>Choose a different unlocked policy in each slot. Changes apply to settlement yields, happiness, military strength, and settlement limits immediately.</p></div><div class="policy-slots">${Array.from({ length: policySlots(p) }, (_, slot) => `<label class="policy-slot"><span class="section-label">POLICY SLOT ${slot + 1}</span><select data-policy-slot="${slot}" aria-label="Policy slot ${slot + 1}"><option value="">No policy</option>${unlocked.map((policy) => `<option value="${policy.id}" ${p.policies[slot] === policy.id ? 'selected' : ''} ${p.policies.includes(policy.id) && p.policies[slot] !== policy.id ? 'disabled' : ''}>${policy.name}</option>`).join('')}</select><p>${POLICIES.find((x) => x.id === p.policies[slot])?.description ?? 'Research civics to unlock more choices.'}</p></label>`).join('')}</div><div class="section-label product-label">POLICY CATALOG</div><div class="policy-catalog">${POLICIES.map((x) => `<div class="${unlocked.includes(x) ? '' : 'locked'}">${icon(x.icon, 18)}<span><b>${x.name}</b><small>${x.description}</small></span><em>${CIVICS.find((c) => c.id === x.civic)!.name}</em></div>`).join('')}</div>`;
}

export function resourceDialog(s: GameState) {
  const p = s.players[0],
    resources = availableResources(s),
    cities = s.cities.filter((c) => c.owner === 0);
  return `<div class="dialog-heading"><span class="eyebrow">RESOURCES & SETTLEMENT ECONOMY</span><h2>The wealth of your lands</h2><p>Develop resource hexes as rural districts, then assign their resource bonuses to a settlement with an open slot. Active foreign merchant routes also supply resources.</p></div><div class="resource-capacities">${cities.map((c) => `<div><b>${esc(c.name)}</b><span>${Object.values(p.resourceAssignments).filter((id) => id === c.id).length} / ${resourceSlots(s, c)} slots</span></div>`).join('')}</div>${
    resources.length
      ? `<div class="resource-allocation">${resources
          .map((t) => {
            const data = RESOURCE_BONUSES[t.resource!],
              assigned = p.resourceAssignments[t.id];
            return `<div class="resource-row"><span class="allocation-icon">${icon(data.icon, 26)}</span><div><h3>${data.name}</h3><p>${data.description}</p><small>${t.owner !== 0 ? 'Imported · ' : ''}${esc(s.cities.find((c) => c.id === t.settlementId)?.name ?? 'Your territory')} · Hex ${t.q}, ${t.r}</small></div><select data-resource="${t.id}" aria-label="Assign ${data.name} from hex ${t.id}"><option value="">Unassigned</option>${cities.map((c) => `<option value="${c.id}" ${assigned === c.id ? 'selected' : ''} ${assigned !== c.id && Object.values(p.resourceAssignments).filter((id) => id === c.id).length >= resourceSlots(s, c) ? 'disabled' : ''}>${esc(c.name)}</option>`).join('')}</select></div>`;
          })
          .join('')}</div>`
      : `<div class="empty-panel">${icon('wheat', 36)}<h3>Resources await development</h3><p>When a settlement grows, choose a hex with wheat, fish, game, iron, or gold to begin using its resource.</p></div>`
  }`;
}
export function settlementDialog(s: GameState, c: City) {
  const y = cityYields(s, c),
    happy = settlementHappiness(s, c),
    districts = s.tiles.filter((t) => t.settlementId === c.id && t.district),
    supply = suppliedCity(s, c);
  return `<div class="dialog-heading"><span class="eyebrow">${c.kind.toUpperCase()} MANAGEMENT</span><h2>${esc(c.name)}</h2><p>${c.kind === 'town' ? 'Towns convert their production into gold. At four population, specialize to supply food to a nearby city.' : 'Grow rural districts to support your economy, or assign new citizens as specialists in complete urban districts.'}</p></div><div class="settlement-metrics">${[
    ['users', c.population, 'Population'],
    ['wheat', `+${y.food}`, 'Food'],
    ['hammer', `+${y.production}`, 'Production'],
    ['coins', `+${y.gold}`, 'Gold'],
    ['science', `+${y.science}`, 'Science'],
    ['culture', `+${y.culture}`, 'Culture'],
    ['sun', `${happy >= 0 ? '+' : ''}${happy}`, 'Happiness'],
  ]
    .map(
      ([symbol, value, label]) =>
        `<div>${icon(String(symbol), 21)}<b>${value}</b><small>${label}</small></div>`,
    )
    .join(
      '',
    )}</div>${c.pendingGrowth ? `<div class="growth-management"><h3>${c.pendingGrowth} citizens await assignment</h3><p>Expand onto a neighboring hex, or support a specialist in a district with two buildings.</p><div>${button('develop', 'Expand rural district', 'sprout', 'primary', `data-id="${c.id}"`)}${button('specialist', 'Assign specialist', 'users', 'secondary', `data-id="${c.id}" ${!specialistSites(s, c).length ? 'disabled' : ''}`)}</div></div>` : ''}${c.kind === 'town' ? `<div class="town-promotion"><div><h3>Become a city</h3><p>Gain a production queue while retaining your population and districts.</p></div>${button('promote-town', `Promote · ${promotionCost(s, c)} gold`, 'landmark', 'primary', `data-id="${c.id}" ${s.players[0].gold < promotionCost(s, c) ? 'disabled' : ''}`)}</div><div class="section-label product-label">TOWN SPECIALIZATION</div><div class="town-focus-grid">${TOWN_FOCUSES.map((f) => `<button class="focus-option ${c.focus === f.id ? 'selected' : ''}" data-action="town-focus" data-focus="${f.id}" data-id="${c.id}" ${c.population < 4 && f.id !== 'growth' ? 'disabled' : ''}>${icon(f.icon, 23)}<span><b>${f.name}</b><small>${f.description}</small></span>${c.focus === f.id ? icon('check', 16) : ''}</button>`).join('')}</div>${c.focus !== 'growth' ? `<p class="fine-print">${supply ? `Supplying ${townSupply(s, c)} food per turn to ${esc(supply.name)}.` : 'No traversable connection to a city within eight hexes. Explore or connect the route to deliver food.'}</p>` : ''}` : ''}<div class="section-label product-label">DISTRICTS · ${districts.length}</div><div class="district-list">${districts.map((t) => `<div>${icon(t.district === 'urban' ? 'landmark' : t.improvement === 'mine' ? 'pickaxe' : t.improvement === 'lumber' ? 'tree' : 'wheat', 20)}<span><b>${t.id === c.tile ? 'City center' : t.district === 'urban' ? 'Urban district' : t.improvement === 'lumber' ? 'Lumber camp' : t.improvement === 'mine' ? 'Mine' : t.improvement === 'fishery' ? 'Fishery' : 'Farm'}</b><small>${t.district === 'urban' ? t.buildings?.map((b) => BUILDINGS[b].name).join(' + ') || 'Two building slots available' : `Hex ${t.q}, ${t.r}${t.resource ? ' · ' + RESOURCE_BONUSES[t.resource].name : ''}`}</small></span><em>${t.district === 'urban' ? `${t.buildings?.length ?? 0}/2 buildings${t.specialists ? ' · ' + t.specialists + ' specialists' : ''}` : 'RURAL'}</em></div>`).join('')}</div><div class="dialog-actions">${button('resources', 'Allocate resources', 'coins', 'secondary')}${button('production', 'Build & purchase', 'hammer', 'primary', `data-id="${c.id}"`)}</div>`;
}
export function empireDialog(s: GameState) {
  const p = s.players[0],
    cities = s.cities.filter((c) => c.owner === 0),
    limit = settlementLimit(p);
  return `<div class="dialog-heading"><span class="eyebrow">${esc(p.name.toUpperCase())}</span><h2>Your growing empire</h2><p>${cities.length} / ${limit} settlements. Each settlement over the limit causes −5 happiness in every settlement.</p></div><div class="empire-overview">${cities
    .map((c) => {
      const y = cityYields(s, c);
      return `<button class="empire-settlement" data-action="city" data-id="${c.id}"><span class="empire-settlement-icon">${icon(c.kind === 'town' ? 'flag' : c.capital ? 'crown' : 'landmark', 27)}</span><span><h3>${esc(c.name)}</h3><small>${c.kind.toUpperCase()} · ${c.population} population${c.pendingGrowth ? ' · GROWTH AWAITING ORDERS' : ''}</small></span><span class="settlement-yields">${stat('wheat', `+${y.food}`, 'food')}${stat('hammer', `+${y.production}`)}${stat('coins', `+${y.gold}`, 'gold')}${stat('sun', settlementHappiness(s, c))}</span>${icon('chevron-right', 17)}</button>`;
    })
    .join(
      '',
    )}</div><div class="dialog-actions">${button('resources', 'Manage resources', 'coins', 'secondary')}${button('policies', 'Social policies', 'landmark', 'secondary')}</div>`;
}

const pathNames: Record<LegacyPath, string> = {
  science: 'Scientific legacy',
  culture: 'Cultural legacy',
  economic: 'Economic legacy',
  military: 'Military legacy',
};
const pathIcons: Record<LegacyPath, string> = {
  science: 'science',
  culture: 'landmark',
  economic: 'coins',
  military: 'swords',
};
const pathDescriptions: Record<LegacyPath, string> = {
  science: 'Discover technologies from the current age.',
  culture: 'Construct buildings across your settlements.',
  economic: 'Develop resources and assign their bonuses.',
  military: 'Expand your civilization with new settlements.',
};
export function campaignDialog(s: GameState) {
  const p = s.players[0],
    paths = legacyProgress(s),
    earned = paths.reduce((n, t) => n + t.milestones, 0),
    points = p.legacyPoints + earned;
  return `<div class="dialog-heading"><span class="eyebrow">A CIVILIZATION ACROSS THE AGES</span><h2>${s.transition ? `The ${AGES[s.transition.to]} Age awaits` : 'A legacy beyond one lifetime'}</h2><p>${s.transition ? 'Choose a new civilization. Your leader, population, territory, buildings, and legacy endure. Settlements outside your capital become towns; wars end and resources can be reassigned.' : 'Lead your people through Antiquity, Exploration, and the Modern Age. Earn milestones now to carry lasting bonuses into the next chapter.'}</p></div><div class="age-timeline">${AGES.map((name, age) => `<div class="${age === s.age ? 'current' : age < s.age ? 'complete' : ''}"><span>0${age + 1}</span><b>${name}</b><small>${age === s.age ? `Turn ${s.ageTurn} · ${s.ageProgress}%` : age < s.age ? 'Legacy recorded' : 'A new horizon'}</small></div>`).join('')}</div>${bar(s.ageProgress, 100)}<div class="legacy-paths">${paths.map((path) => `<section><span class="legacy-path-icon">${icon(pathIcons[path.path], 25)}</span><h3>${pathNames[path.path]}</h3><p>${pathDescriptions[path.path]}</p><div class="legacy-tiers">${path.thresholds.map((threshold, i) => `<span class="${path.value >= threshold ? 'earned' : ''}" title="Milestone ${i + 1}: ${threshold}">${path.value >= threshold ? icon('check', 13) : threshold}</span>`).join('')}</div><small>${path.value} progress · ${path.milestones}/3 milestones</small></section>`).join('')}</div>${
    s.transition
      ? `<div class="section-label product-label">CHOOSE YOUR NEXT CIVILIZATION</div><div class="civilization-choices">${CIVILIZATIONS.filter(
          (c) => c.age === s.transition!.to,
        )
          .map(
            (c, i) =>
              `<label class="civilization-choice"><input type="radio" name="next-civilization" value="${c.id}" ${i === 0 ? 'checked' : ''}/>${icon(c.icon, 30)}<h3>${c.name}</h3><p>${c.description}</p></label>`,
          )
          .join(
            '',
          )}</div><div class="section-label product-label">LEGACY BONUSES · ${points} POINTS AVAILABLE</div><div class="legacy-choice-row"><label><input type="radio" name="legacy-bonus" value="" checked/> Save your points</label>${paths.map((path) => `<label class="${points < 2 ? 'locked' : ''}"><input type="radio" name="legacy-bonus" value="${path.path}" ${points < 2 ? 'disabled' : ''}/> ${pathNames[path.path]} · 2 points<small>${path.path === 'military' ? '+4 combat strength' : `+2 ${path.path === 'economic' ? 'gold' : path.path} per settlement`}</small></label>`).join('')}</div><div class="dialog-actions">${button('transition-age', `Begin ${AGES[s.transition.to]} Age`, 'arrow-right', 'primary')}</div>`
      : `<div class="campaign-summary"><span>${icon('flag', 18)} ${earned} legacy points earned this age</span><span>${AGE_LENGTH - s.ageTurn > 0 ? `${AGE_LENGTH - s.ageTurn} turns until the age ends` : 'Final age'} · ${p.legacyPoints} saved points</span></div>${p.legacies.length ? `<div class="section-label product-label">YOUR HISTORY</div>${p.legacies.map((l) => `<div class="history-entry"><b>${AGES[l.age]} · ${CIVILIZATIONS.find((c) => c.id === l.civilization)?.name}</b><span>${l.points} legacy points</span></div>`).join('')}` : ''}`
  }`;
}
export function setupDialog() {
  return `<div class="dialog-heading"><span class="eyebrow">A NEW CAMPAIGN</span><h2>Who will shape this world?</h2><p>Your leader stays with you through three ages. Choose your first civilization, then build a legacy that survives its transformation. Starting a campaign replaces the browser autosave; download your current save first to keep it.</p></div><div class="section-label product-label">CHOOSE YOUR LEADER</div><div class="civilization-choices">${LEADERS.map((l, i) => `<label class="civilization-choice"><input type="radio" name="leader" value="${l.id}" ${i === 0 ? 'checked' : ''}/>${icon(l.icon, 28)}<h3>${l.name}</h3><p>${l.description}</p></label>`).join('')}</div><div class="section-label product-label">ANTIQUITY CIVILIZATION</div><div class="civilization-choices">${CIVILIZATIONS.filter(
    (c) => c.age === 0,
  )
    .map(
      (c, i) =>
        `<label class="civilization-choice"><input type="radio" name="civilization" value="${c.id}" ${i === 0 ? 'checked' : ''}/>${icon(c.icon, 28)}<h3>${c.name}</h3><p>${c.description}</p></label>`,
    )
    .join(
      '',
    )}</div><label class="seed-label" for="world-seed">World seed</label><input id="world-seed" class="seed-input" type="number" min="1" max="4294967295" value="${Math.floor(Math.random() * 999999) + 1}"/><div class="dialog-actions">${button('menu', 'Go back', undefined, 'secondary')}${button('start-world', 'Write a new history', 'arrow-right', 'primary')}</div>`;
}
