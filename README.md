# Empires of Earth

A browser 4X strategy game being expanded toward the functional depth of Civilization VII, using original code and licensed historical artwork. **Functional parity has not been reached.** The current build adds campaign, settlement, warfare, commerce, and independent-power systems to the original prototype; [the parity checklist](docs/PARITY.md) tracks the remaining work.

![Developed Roman-style city in the live renderer; a reproducible review fixture](docs/graphics-roman.png)

## Run the game

Requires Node.js 22.12+ (or 20.19+) and a browser with WebGL 2.

```bash
npm ci
npm run dev
```

Open Vite's local URL (port 3000 by default). Cloud workspaces need an HTTP preview or SSH forwarding: the cloud machine's localhost is not your computer's localhost.

```bash
npm run build
npm run preview
```

The generated `dist/` is a static site. Fonts, icons, and runtime assets are bundled. No API keys or external services are required to play.

## Current campaign

- A seeded 520-hex world with continuous ridged terrain, depth-colored coastal water, authored historical architecture, foliage, crops, visible armies, and rural/urban development.
- Three campaign ages: Antiquity, Exploration, Modern. Ages pause for a civilization choice, record four legacy paths, and allow spending legacy points. Leaders persist; most cities become towns, while territory, population, and buildings survive.
- Three selectable leaders and nine original civilizations, with different economic and military bonuses.
- Town founding, promotion to cities, town specializations and food supply, settlement limits, happiness, and celebrations.
- Population placement on adjacent rural hexes or as specialists in complete urban districts. Improvements are automatic. Urban districts hold two buildings, replace rural yields, and provide adjacency bonuses.
- Production with retained progress when switching, immediate gold purchases, age-gated buildings, science and culture trees, and configurable social policies.
- Five resource types, settlement resource slots, and allocation of resource bonuses.
- Scouts, warriors, settlers, archers, cavalry, catapults, galleys, frigates, infantry, artillery, and army commanders. Legacy builders remain usable when importing old saves.
- Ranged targeting and mountain line of sight, siege bonuses, coastal naval production, melee settlement capture, combat previews, terrain defenses, fortification and healing.
- Formation travel follows legal paths, with ranged volleys, melee lunges, impact particles and damage labels. Orders and saves resolve immediately; reduced motion skips the visual playback.
- Commanders pack and transport land armies, deploy onto chosen hexes, support nearby troops, earn combat experience and unlock promotions. AI rivals recruit mixed armies and use ranged fire and commander abilities.
- Influence-funded research and cultural agreements, support for shared endeavors, open borders, alliances, sanctions, war support and war weariness. Incoming AI proposals wait for a player decision.
- Independent settlements with discovery, peaceful or hostile relations, timed envoy missions, contested suzerainty, economic and military bonuses, temporary troop levies, incorporation into towns, and garrison combat. AI invests influence and incorporates allies.
- Merchants establish visible, traversable map routes. Foreign routes import rural resources; capacity, expiration, cancellation, war, blockades and plunder affect the network. Town food supply requires a traversable connection.
- Modern scientific and cultural victories, capital conquest, score victory at turn 210, and defeat after losing every settlement.
- Versioned autosaves and portable JSON import/export. Original version-1 saves migrate to the new campaign structure without losing existing progress.
- Desktop and mobile controls, keyboard access, map overlays, minimap, chronicle, and optional synthesized sound.

## Playing

1. Explore with the scout. Select its marker, then a highlighted destination. Drag to pan; scroll or use the map controls to zoom.
2. Select a settlement to choose production or purchases. A building asks you to select a valid district on the map. Changing production preserves invested work.
3. When population grows, choose a rural expansion or open **Manage** to assign a specialist to a district with two buildings.
4. Train a settler and found a town at least four hexes from other settlements. Towns convert production to gold. At four population they can specialize; nearby cities receive their food. Promotion costs gold and restores a production queue.
5. Choose technologies and civics independently. Equip policies and allocate improved resources using the world-panel buttons.
6. Spend influence in Diplomacy to cooperate with rivals or rally support during war. Train a merchant after Currency, travel next to another settlement, and select **Establish trade**. Assign imported resources from an active foreign route in the resource panel.
7. Open **Independent powers** or select a settlement’s teal map marker. Envoys restore peace and add standing over time; support adds standing immediately. Reach 100 standing to become suzerain, or lead an existing suzerain by 20. After five turns as suzerain, incorporation costs 80 influence and 100 gold. Levied troops serve for ten turns.
8. End turns to advance the economy, research, production, and AI. At an age boundary, choose the civilization and legacy bonus for the next age.

Movement costs vary by terrain. Navigation permits water crossing; mountains are impassable. One deployed unit occupies each hex; packed troops travel with their commander. Melee troops attack by entering hostile hexes. Ranged troops fire at red targets, and mountains block their line of sight. Ranged attacks leave settlements at 1 HP for melee capture. Ships are produced in coastal settlements and use water routes. Fortified units gain defense and heal faster.

Select an Army Commander and open **Manage army** to pack adjacent troops. Move the commander normally, then deploy troops onto highlighted adjacent land. Deployed troops wait until the next turn to act. Battles within two hexes earn commander experience. Losing the commander also loses its packed army.

| Key    | Action                                             |
| ------ | -------------------------------------------------- |
| N      | Next unit awaiting orders                          |
| R      | Technologies                                       |
| C      | Civics                                             |
| F10    | Toggle cinematic view (Escape returns to the game) |
| H      | Help                                               |
| Enter  | Next turn when the map/page has focus              |
| Escape | Close dialog, cancel placement, or clear selection |
| Tab    | Navigate controls and map destinations             |

In the Modern Age, scientific victory requires Rocketry, a Spaceport, and the Orbital Expedition project. Cultural victory requires Mass Media and 900 accumulated culture. Capturing all three original capitals wins domination. These are current original rules, not a claim of matching Civilization VII's exact victory rules.

## Development and verification

```bash
npm test
npm run test:e2e
npm run format:check
npm run build
```

Browser tests use `/usr/bin/chromium` when available, otherwise Playwright Chromium (`npx playwright install chromium`). Set `CHROMIUM_PATH` for another executable. Tests cover the actual map controls, settlement management, resource and policy choices, age transitions, persistence, battle and victory flows, diplomacy, trade, independent-power encounters, and mobile layouts. Simulation tests include full multi-age campaigns and migration of an actual version-1 fixture.

Art-pipeline contributors can also run `npm run test:art-pipeline` with Python and NumPy installed. These fixtures verify weighted skinning, source-axis conversion, equipment sockets and missing-joint failures. Playing the bundled game requires no Python installation.

`src/catalog.ts` defines data and types; `engine.ts` coordinates turns and actions; `settlements.ts` implements development and economy; `governance.ts` implements civics, traits and age transitions; `warfare.ts` handles ranged attacks and commanders; `diplomaticSystems.ts` and `trade.ts` handle international agreements and map commerce; `independents.ts` handles discovery, standing, suzerainty, levies and garrisons; `migrations.ts` validates campaign saves. `world.ts` renders the map, `views.ts` and `empireViews.ts` render the interface, and `main.ts` connects controls and persistence.

## Remaining gaps

Religion, crisis systems, richer legacy objectives, masteries, multiplayer, deeper AI planning, and content breadth still need implementation. Independent powers currently use fixed garrisons and local raids, with generic bonuses; mobile independent armies, quests, specialized city-state actions, neutral trade, and target-specific relationship progression remain incomplete. Diplomacy still needs third-party war declarations and coalition planning; trade needs deeper route infrastructure and economic victory projects. Warfare still needs naval commanders, richer promotion trees, reinforcement orders, unit upgrade choices, and army formations. Town supply requires a traversable path of at most eight hexes. AI has full map knowledge. Revealed terrain stays visible; natural river networks are still missing. Source-specific rules and balance require comparison with accessible reference material.

See [the implementation roadmap](docs/ROADMAP.md), [parity acceptance criteria](docs/PARITY.md), and [third-party notices](THIRD_PARTY.md). This is an independent project and is not affiliated with Civilization's creators.

## Artwork

The current art pack contains 48 models and eight terrain/water texture maps adapted from [0 A.D. by Wildfire Games](https://wildfiregames.com/) under [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/). It is served locally and is approximately 35 MB. [Provenance and licenses](THIRD_PARTY.md) include pinned source files and a reproducible conversion pipeline. The camera button or F10 hides the interface, movement highlights and territorial overlays for a close-up of the live map; scroll to zoom and press Escape to return.

Scouts, bowmen, mounted cavalry, catapults, trade carts, transports and sailing warships have distinct models. Source idle poses and equipment attachments are baked into static geometry, and formations face consistently. Modern infantry, artillery and frigates still use historical substitutes. Formations now travel and face their paths, with projectile and impact effects; their limbs remain in the baked pose. Articulated walking/attacking, modern architectural sets, richer effects, and substantial lighting/terrain improvements remain missing. This is not a visual match to Civilization VII. Review screenshots use valid city and unit fixtures, not an assertion of complete campaign play or parity.

Mountains are now part of the continuous ground mesh, with slope-based cliff materials and level urban pads. Water blends shallow and deep colors, has a narrow moving shoreline foam band and two ripple layers, and stays still when the browser requests reduced motion. Map picking uses the rendered ground/water surfaces; borders, routes and selection outlines follow the relief. These rendering changes do not add rivers, seasons or new simulation terrain types.

[Visual targets and remaining differences](docs/VISUAL_TARGET.md) compare the current renderer with the three supplied reference scenes.
