# Modern unit model candidates

Reviewed on 2026-12-13. These files are under review and are **not included in the shipped game**. They have not replaced the existing infantry, artillery or frigate substitutes, and no armor unit has been implemented.

The [Freeciv 3D repository](https://github.com/Boyquotes/freeciv3d/tree/3a1b429a17c4e6079f03bedb139ca1d90c6b8b97) contains compact, textured GLB models for these roles. Its [model-directory README](https://github.com/Boyquotes/freeciv3d/blob/3a1b429a17c4e6079f03bedb139ca1d90c6b8b97/freeciv-web/src/main/webapp/gltf/README.md) explicitly applies the bundled GNU Affero General Public License. The model directory includes the [version 3 license text](https://github.com/Boyquotes/freeciv3d/blob/3a1b429a17c4e6079f03bedb139ca1d90c6b8b97/freeciv-web/src/main/webapp/gltf/LICENSE.txt).

## File inventory

Files are relative to `freeciv-web/src/main/webapp/gltf/` at revision `3a1b429a17c4e6079f03bedb139ca1d90c6b8b97`. Triangle counts come from the GLB index accessors; these are source metadata, not a renderer performance measurement.

| File            |   Bytes | Triangles | Meshes / primitives | Embedded images | Animation clips |
| --------------- | ------: | --------: | ------------------: | --------------: | --------------: |
| `Armor.glb`     | 126,764 |     5,144 |               1 / 1 |               1 |               0 |
| `Artillery.glb` |  35,604 |     2,716 |               1 / 1 |               1 |               0 |
| `Riflemen.glb`  | 141,604 |     2,989 |               1 / 1 |               1 |               0 |
| `Frigate.glb`   |  95,500 |     5,792 |               1 / 2 |               2 |               0 |

All four require `KHR_draco_mesh_compression`. The current shipped art loader does not enable a Draco decoder. The files record glTF-Transform 3.7.3 as their generator; no skeletal or articulated animation is supplied in these four exports.

| File            | SHA-256                                                            |
| --------------- | ------------------------------------------------------------------ |
| `Armor.glb`     | `9d8f45a042680af7dc8fcece70a3ef96ec9d3fc02b8b635aeff6e413d34b1a1b` |
| `Artillery.glb` | `67c1a11e03ec488aafacd192beaf7053e982c4ee52dac1d25597a225d3776012` |
| `Riflemen.glb`  | `ee56e2694ab5d6b3c5c6ecf0cd02df9ee2a6124fdee026e4448e223f72c89d39` |
| `Frigate.glb`   | `f2094c6cfa0fb6e7c06c5549c73f84fab949fdce1a02aeaeb3ec00a9a4bb741d` |

## Provenance and suitability still to resolve

The inspected history for Armor and Riflemen leads to the [2024-04-13 repository import](https://github.com/Boyquotes/freeciv3d/commit/93a41f7a06160d267825ebe20e6d0e926d9f5ff0). That import alone does not identify each model's original artist or its intermediate edits.

The older [Freeciv-web Blender source collection](https://github.com/freeciv/freeciv-web/tree/c19ce060fadc99663f8aba3652ca94b07174467c/blender) contains same-named editable files. Its [README](https://github.com/freeciv/freeciv-web/blob/c19ce060fadc99663f8aba3652ca94b07174467c/blender/README.md) points to an OpenGameArt collection, and its [credits](https://github.com/freeciv/freeciv-web/blob/c19ce060fadc99663f8aba3652ca94b07174467c/blender/CREDITS) identify several public-domain inputs. That does not establish public-domain status for the later derivatives. The OpenGameArt page could not be read from this environment because the network proxy returned 403.

The older upstream GLBs and these four candidates differ in mesh counts or index counts, embedded image bytes and materials. They are not merely byte-identical copies under different compression. The exact source/adaptation chain and preferred editable form still need to be established before preparing a distributable package and corresponding sources.

## Isolated render review

All four files decoded with Three.js r182 and Draco in a separate headless Chromium scene, with no page errors. Their embedded materials were rendered together under a common camera and lighting setup. No models or textures were changed. This establishes that the candidate exports can be displayed; it is not integration with the game's instancing, terrain, selection or save behavior, and it is not a hardware performance measurement.

| Candidate | Observed appearance                                                                                 | Decision implications                                                                                                                  |
| --------- | --------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Armor     | Tracked tank, rotating-turret silhouette, green painted shading; soft texture detail at close range | A useful armor identity, but no turret/track animation or reference-quality surface detail                                             |
| Artillery | Muzzle-loading cannon with wooden carriage and spoked wheels                                        | Does not represent the modern field artillery in the user's reference; investigate a howitzer before choosing an artillery replacement |
| Riflemen  | Helmeted rifle figure in a fixed standing pose                                                      | Better weapon identity than the ancient infantry substitute; era, faction appearance and articulated actions need review               |
| Frigate   | Tall-masted sailing warship, prominent sail emblems and flags                                       | More relevant hull/rigging than an ancient trireme, but the emblems and flags are unsuitable as a generic fleet appearance             |

Unscaled bounding-box dimensions from the loaded scenes were Armor `2.050 × 1.611 × 4.268`, Artillery `5.518 × 2.859 × 2.660`, Riflemen `0.691 × 1.690 × 0.398`, and Frigate `2.168 × 4.080 × 6.902` (x/y/z in source units, not established meters). All four have zero skins and zero animation clips. A future integration needs explicit orientation/scale choices and the source/adaptation work above. Correct role identity would improve the ancient substitutes; it would not establish Civilization VII visual fidelity.
