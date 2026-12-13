# Civilization VII functional-parity work

## Acceptance boundary

The goal is comparable playable systems and campaign decisions in the browser, with original code, interface, and assets. The existing release is a prototype, **not functional parity**. Feature names in this checklist describe a comparison target, not a claim that the implementation matches a particular patch or all numerical rules.

Completion requires all major systems below to be playable, exercised by AI where relevant, verified through browser flows and simulation tests, and assessed through full campaigns. A passing prototype test suite does not establish parity. Exact content breadth, tuning, and current-patch changes need separate reference verification.

The official game-guide host is currently denied by the environment network policy. A request to permit the official host did not complete; no network settings changed. Until source access is available, source-specific values are provisional, and unverified rules will not be labeled matching.

| Area               | Prototype baseline                         | Required work and acceptance evidence                                                                                                                                  |
| ------------------ | ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Campaign ages      | Cosmetic age names based on research count | Antiquity, Exploration, Modern; global progress, transition decisions, persistent leaders, civilization changes, legacies, crises, continuity of settlements and units |
| Setup              | One fixed human civilization, two rivals   | Leader and civilization selection, meaningful traits, map/speed/difficulty configuration, starting options                                                             |
| Settlements        | Settlers instantly create cities           | Towns, promotion, town specialization and supply, settlement limits, urban/rural population, expansion decisions                                                       |
| City development   | Buildings add global yields                | Map placement, two-building urban districts, rural improvements, adjacency, specialists, production choices, purchases, overbuilding and age effects                   |
| Economy            | Five simple yields                         | Happiness, celebrations, resource slots/allocation, maintenance, trade connectivity, empire costs and meaningful growth choices                                        |
| Technology         | Twelve technologies in one tree            | Age-specific trees, prerequisites, masteries, unlocks, completion notifications and AI choices                                                                         |
| Civics/government  | Missing                                    | Independent civic research, policies, policy slots, government and civilization-specific progression                                                                   |
| Legacy paths       | Three immediate win thresholds             | Age-specific military/science/culture/economic milestones, rewards, transition spending and final victory projects                                                     |
| Land combat        | Melee warrior/scout combat                 | Ranged and siege units, commanders, packing/deploying armies, promotions, support and fortifications                                                                   |
| Naval/exploration  | Land units can cross water after research  | Naval combat and transports, meaningful oceans, distant lands, discovery events and treasures                                                                          |
| Diplomacy          | Gift, flat trade bonus, war, paid peace    | Influence, agreements, sanctions, support/opposition, relationships, alliances and war support                                                                         |
| Independent powers | Missing                                    | Settlements with diplomacy, hostility, befriending, suzerainty and incorporation                                                                                       |
| Trade              | Temporary flat income modifier             | Merchants and map routes, imported resources, town connections, route safety and economic objectives                                                                   |
| Religion           | Missing                                    | Founding, beliefs, spread/conversion, religious units and age-specific objectives                                                                                      |
| AI                 | Full-map simple heuristics                 | Coordinated development, settlement choice, contextual diplomacy, research, army use and victory planning                                                              |
| Multiplayer        | Missing                                    | Turn authority, game synchronization, reconnect/save behavior and multiple human players                                                                               |
| Persistence        | Version 1 JSON + browser autosave          | Versioned migrations, save/load across every system, import validation and corruption recovery                                                                         |
| Interface          | Basic panels and map                       | All systems reachable and understandable, clear pending decisions, combat previews, tooltips and responsive input                                                      |
| Visual fidelity    | Procedural low-poly terrain                | Better terrain, units, districts, animation, selection and feedback; original visual identity                                                                          |

## Current implementation sequence

1. Campaign and settlement foundations: towns/cities, district placement, growth decisions, civics/policies, happiness/resources, three ages with civilization choices and saved legacies.
2. Warfare and world interaction: ranged/siege/naval units, commanders, independent powers, merchants/routes, exploration events, religion.
3. Complete campaign objectives, AI planning, setup variety, multiplayer, deeper content and visual improvement.
4. Full-campaign parity review against accessible reference material, remaining differences, balance and regression checks.

This sequence is implementation order, not a reduction of the overall goal. Do not mark the goal complete at an intermediate milestone.

## Campaign-foundation milestone

Implemented and covered by simulation/browser checks: three ages with paused transitions, three persistent leaders and nine civilizations, legacy records and bonuses, towns/cities/promotion, five town focuses, population placement, rural improvements, two-building urban districts, adjacency, specialists, resource slots/allocation, happiness/celebrations, technology and civic trees, policies, gold purchases, and saved production progress. Version-1 imports migrate into version 2. AI uses these economy and campaign systems.

This is partial coverage of the areas above. Ages still use a fixed schedule; crises and actual age-specific legacy objectives are missing. Town connectivity uses distance. Policies are not a full government system. Buildings do not yet support overbuilding or age-based obsolescence. Influence accumulates but does not yet drive diplomacy. Modern victory requirements are original placeholders for deeper final projects.

## Warfare-foundation milestone

Added archers, cavalry, catapults, galleys, frigates, infantry, artillery, and army commanders. Ranged attacks require war, range, and mountain line of sight; siege attacks soften settlements for melee capture. Naval units require coastal construction and move on water. Commanders carry four troops (six with logistics), move packed armies, deploy onto free neighboring land, grant nearby strength, and earn experience for three promotions. Combat previews and all army actions are exposed in the browser. Saves validate packed-unit ownership, capacity and positions. AI recruits mixed forces, fires ranged attacks, uses commander support, packs/deploys troops and promotes commanders.

This is still partial warfare coverage: no naval commanders, deep promotion trees, reinforcement routing, multi-unit formation orders, explicit upgrade selection, or animated combat. The AI can use the new actions but does not yet coordinate strategic fronts. Eight warfare simulation cases and three browser flows cover the foundation, including campaign saves while the AI is at war.

## Diplomacy and commerce milestone

Added influence-funded research and cultural agreements, support for endeavors, open borders, alliances, sanctions, war support and settlement war weariness. AI proposals are explicit offers that wait for acceptance or rejection. War and age transitions end agreements. Merchants establish 25-turn map routes subject to route capacity and a traversable, explored path. Foreign routes import developed resources into the existing allocation system. Routes have visible map paths and can be blocked, canceled, expire, or be plundered. War/capture cleans affected routes and resource assignments. Town food supply now checks traversability instead of distance alone.

Still missing: diplomatic relationships between AI rivals, third-party war declarations and support, coalition planning, richer AI negotiation, deeper road/rail/port infrastructure, and economic final-victory projects. Current agreement, route and support values are original provisional rules. Eleven commerce simulation cases and four browser flows exercise this milestone, including resource cleanup and AI offer consent.
