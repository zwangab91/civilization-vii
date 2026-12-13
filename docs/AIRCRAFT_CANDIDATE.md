# Sopwith Camel candidate review

Reviewed on 2026-12-13 against [revision `bf65b9615474ee6bd83994b69cfcbf6f0459b06c`](https://github.com/bhugh/SopwithCamel-JSBSim-Flightgear/tree/bf65b9615474ee6bd83994b69cfcbf6f0459b06c). This is a source audit, not a shipped asset or a rendered-model acceptance result. The game still has no aircraft unit or aircraft art.

## Two separate model generations

The older `Models/uiuc/sopwithCamel/cambelg.ac` comes with explicit permission from A. F. Scrub to distribute his visual model under the GPL. Its [README](https://github.com/bhugh/SopwithCamel-JSBSim-Flightgear/blob/bf65b9615474ee6bd83994b69cfcbf6f0459b06c/sopwithCamel-Bombable/Models/uiuc/sopwithCamel/README.TXT) identifies a Belgian Camel and includes the permission correspondence. It has 39 AC3D objects, 1,104 surface records and ten referenced RGB textures. All ten texture paths exist in the pinned repository.

The newer assembly uses `Models/camel.ac`, a separate engine/propeller and two instances of a Vickers gun. Its authorship evidence is distinct from the older model's permission. The [flight-model notes](https://github.com/bhugh/SopwithCamel-JSBSim-Flightgear/blob/bf65b9615474ee6bd83994b69cfcbf6f0459b06c/sopwithCamel-Bombable/Docs/SopwithCamel-Realistic-JSBSim-Flight-Model-Notes.txt), under “ACKNOWLEDGEMENTS,” credit the FlightGear models to AJ MacLeod and Vivian Meazza, with adaptations for weapons and updated systems. “LICENSE, COPYING” states that the FDM and associated files use the GNU GPL. The [aircraft definition](https://github.com/bhugh/SopwithCamel-JSBSim-Flightgear/blob/bf65b9615474ee6bd83994b69cfcbf6f0459b06c/sopwithCamel-Bombable/sopwithCamel-JSBSim-Bombable-set.xml) names AJ MacLeod, Vivian Meazza and Brent Hugh. The repository includes the [GPL version 2 text](https://github.com/bhugh/SopwithCamel-JSBSim-Flightgear/blob/bf65b9615474ee6bd83994b69cfcbf6f0459b06c/sopwithCamel-Bombable/LICENSE.md).

## Newer assembly inventory

Paths below are relative to `sopwithCamel-Bombable/Models/`. These counts describe the source files before selection, triangulation, simplification or conversion; they are not runtime triangle budgets.

| Component                    | Source              | Source bytes | AC3D objects | Surface records | Assembly evidence                             |
| ---------------------------- | ------------------- | -----------: | -----------: | --------------: | --------------------------------------------- |
| Airframe and pilot           | `camel.ac`          |    5,741,456 |          302 |          56,550 | `sopwithCamel-model.xml`                      |
| Engine and propeller         | `clerget.ac`        |    1,478,154 |          151 |          20,356 | `clerget.xml`, placed by the main XML         |
| Machine gun, instanced twice | `vickersMG-ver6.ac` |      774,721 |           54 |           9,159 | `vickers.xml`, two placements in the main XML |

The three core files reference **17 distinct textures**, and every referenced path exists in the pinned tree. These include livery maps, pilot clothing, wood, leather, wicker, alloy, brass, fasteners and the propeller disk. Existence has been checked; decode quality, UV orientation, transparency and converted materials have not yet been validated.

Recorded SHA-256 digests:

| File                           | SHA-256                                                            |
| ------------------------------ | ------------------------------------------------------------------ |
| `camel.ac`                     | `9b5b91f8dfee44ef7449570e9a70c5d0d7527fb5b35deab44d7435abc7fc74b8` |
| `clerget.ac`                   | `867538c7003a9466654703ab4a731ef5804b97827032d1c65ba6e6a82cd5d784` |
| `vickersMG-ver6.ac`            | `87dcbc60277825c5139b1d5caf7450543433e46ad2de722c1fad9870a2427f5e` |
| `uiuc/sopwithCamel/cambelg.ac` | `5ea0388d22d1fdaffc01b92b97dc4719d30bbc0bb1958877fc036a3bf0555ded` |

## Integration work still required

The newer assembly is the stronger candidate for a close-view historical fighter. Its full cockpit and optional high-detail parts are excessive for a small strategy-map unit. The XML contains selection conditions, separate low/high gun parts, a propeller disk and attached cockpit instruments. Importing every object without interpreting those conditions would produce duplicate or inappropriate geometry.

Before admission, select and record the exterior configuration, resolve the engine/gun transforms and visible propeller state, convert AC3D polygons and smoothing, verify all material bindings, and review the result in the actual renderer. Preserve the selected original files and license/credit notices alongside reproducible conversion records. Measure the converted triangle, texture and draw-call costs before choosing a map-unit budget.

Aircraft gameplay also remains required: unit identity, recruitment, range and targeting rules, presentation, AI use and saves. This candidate would cover one early fighter type, not all target-game aircraft, and it does not by itself close the modern-art gap.
