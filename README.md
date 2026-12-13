# Empires of Earth

An original, playable browser civilization strategy game. Guide the Aurelian Republic from its first settlement through discovery, expansion, diplomacy, and war.

![Empires of Earth game screenshot](docs/screenshot.png)

This is an independent game, **not a byte-identical clone of Civilization VII**. It contains no proprietary Civilization code, art, music, or assets and is not affiliated with its creators.

## Play locally

Requires Node.js 22.12+ (or Node.js 20.19+) and a modern browser with WebGL 2.

```bash
npm ci
npm run dev
```

Open the local URL printed by Vite (port 3000 by default). In a cloud workspace, use a configured HTTP preview or SSH port forwarding; the cloud machine's localhost is not your computer's localhost.

```bash
npm run build    # Type checking and production build
npm run preview  # Serve the compiled game
```

The `dist/` folder is a static website with relative asset paths, suitable for hosting at a domain root or subdirectory. Runtime assets, fonts, and icons are bundled; gameplay makes no external service calls and needs no API keys or backend.

## What is playable

- A seeded 520-hex world with original procedural 3D terrain, forests, mountain ranges, farms, mines, and settlements.
- Exploration, persistent discovered terrain, territory growth, movement costs, defensive terrain, fortification, healing, melee battles, and city capture.
- Four unit types: scouts, warriors, settlers, and builders.
- Growing cities with food, production, gold, science, and culture; five buildings and a victory wonder.
- Twelve technologies across three ages, including military bonuses and navigation across water.
- Two AI rivals that research, build, explore, settle, and fight. Rivals use the same economy and combat rules; they have full map knowledge and simple heuristics.
- Diplomacy with gifts, trade agreements, declarations of war, and peace accords.
- Scientific, cultural, and domination victories; a score victory at turn 120 and defeat when your last city falls.
- Autosave after every gameplay action, portable JSON save import/export, and reproducible world seeds.
- Responsive desktop/mobile controls, keyboard shortcuts, a minimap, resource overlays, a chronicle, and optional synthesized sound effects.

## How to play

1. Select your scout's marker, then select a highlighted destination. Drag the map to pan; scroll or use the buttons to zoom.
2. Select Aurelia and open its production card to train a unit or construct a building. Changing projects discards that project's progress.
3. Choose technologies in the Research panel. Completed research unlocks more options; choose another technology after each discovery.
4. Train a settler, move it to land at least four hexes from every city, and select **Found city**. A builder creates one permanent improvement and is consumed.
5. End your turn to collect income, advance construction and research, grow cities, and let the rivals act.

Scouts move three points per turn; other units move two. Forests, hills, and water cost two points. Mountains are impassable. Water requires Navigation. One unit may occupy a hex. Military units attack by moving into a hostile unit or city after war is declared.

Fortified units heal 18 HP per turn and gain 5 defense. Units that remain idle for a full turn heal 10 HP. Moving a fortified unit wakes it. Trade costs 30 gold and produces 3 gold per turn for 15 turns. Gifts cost 25 gold; peace costs 60 gold.

| Key    | Action                                                 |
| ------ | ------------------------------------------------------ |
| N      | Select the next unit awaiting orders                   |
| R      | Open research                                          |
| H      | Open the guide                                         |
| Enter  | End turn when the map or page has focus                |
| Escape | Close the dialog or clear the selection                |
| Tab    | Navigate buttons, including reachable map destinations |

To win, accumulate **300 culture**, research Astronomy and construct the **Great Observatory**, or control **all three original capitals**. At turn 120, the highest score wins.

## Development and validation

```bash
npm test         # Deterministic simulation and save validation tests
npm run test:e2e # Chromium interaction tests
npm run format  # Format source and documentation
```

Browser tests use `/usr/bin/chromium` when installed, otherwise Playwright's Chromium (`npx playwright install chromium`). Set `CHROMIUM_PATH` to another Chromium executable as needed. The tests start Vite automatically and use headless rendering. They cover map movement, save recovery, research and construction, diplomacy, export/import, city founding, combat, victory, keyboard controls, and the mobile viewport.

The engine lives in `src/engine.ts`; the renderer in `src/world.ts`; pure HTML views in `src/views.ts`; event and persistence handling in `src/main.ts`. Renderer geometry is batched by material, terrain is rebuilt only when the world changes, and frames render only when the camera or scene changes.

This release is a compact single-player game. It does not include multiplayer, separate naval or ranged units, a full historical era system, or the depth and content volume of a commercial 4X game. The river is a decorative map feature; it does not affect movement or yields. Discovered tiles remain visible rather than using live line of sight.

See [the roadmap](docs/ROADMAP.md) and [third-party notices](THIRD_PARTY.md).
