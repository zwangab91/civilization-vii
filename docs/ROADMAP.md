# Implementation roadmap

The active objective is functional parity with Civilization VII using original implementation and original or properly licensed assets. A playable prototype or an intermediate milestone does not complete that objective. See [PARITY.md](PARITY.md) for system-level acceptance criteria and known gaps.

- [x] Initial engine, procedural map, movement, melee combat, basic diplomacy and persistence.
- [x] Campaign and settlement foundation: three ages, civilization choices, persistent leaders, legacy records, towns and promotion, specializations, districts, population choices, specialists, resource allocation, happiness, civics and policies.
- [x] Old-save migration, full multi-age simulation checks, and browser interaction coverage for the campaign foundation.
- [x] Warfare foundation: ranged, siege and naval units; army commanders, packing/deployment, three promotions, support auras and combat previews.
- [ ] Warfare depth: naval commanders, formation orders, reinforcement systems, explicit age upgrades and broader promotion trees.
- [x] Diplomacy and commerce foundation: influence-funded agreements, alliances, sanctions, war support and weariness, incoming AI offers, merchants, map routes, imported resources, blockades, plunder and traversable town supply.
- [x] Independent-power foundation: discovery, protected territory, influence missions, contested suzerainty, patron bonuses, temporary levies, incorporation, hostile garrisons, AI participation and version-2 migration.
- [x] First authored-art integration: licensed historical buildings, foliage, rocks, figures and terrain maps; continuous textured ground; close-up camera and cinematic controls.
- [x] Historical unit identities: posed scouts/bowmen, mounted cavalry, catapults, trade carts, transports and sailing warships; equipment sockets and centered formations.
- [x] Terrain presentation: continuous ridged mountains, slope-based cliff materials, level urban pads, coastal depth colors and animated ripples; surface picking and draped overlays.
- [x] Action presentation: legal-route formation travel, commander packing/deployment, coast model changes, projectiles, impact particles and defeat effects; immediate saves and reduced-motion support.
- [ ] Visual fidelity: modern architecture, distinct and animated unit classes, natural rivers/coasts, weather, richer effects and reference-by-reference comparison. This remains the immediate user priority.
- [ ] Religion foundation: founding, beliefs, religious units, conversion, AI spread and age-specific objectives.
- [ ] World interaction: deeper independent-power actions and mobile armies, distant-land objectives, third-party diplomatic coalitions and deeper route infrastructure.
- [ ] Campaign depth: crises, masteries, age-specific legacy objectives and final projects, overbuilding, government choices and civilization-specific progression.
- [ ] Setup variety, stronger AI plans, multiplayer synchronization and reconnect behavior.
- [ ] Visual improvement, content breadth, balance, reference comparison, and full-campaign acceptance review.

Changes are saved incrementally on `codex/empires-of-earth` and reviewed in PR #1. Numerical tuning and reference-specific rules remain provisional until checked against the target game's public guides and gameplay.
