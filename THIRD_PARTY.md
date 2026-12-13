# Asset and dependency provenance

The game code, rules, interface, world layout and synthesized sound were created for this project. No Civilization game files or assets are used.

Historical structures, trees, rocks, crop/grass cards, figures, a galley and terrain materials are adapted from **0 A.D. by [Wildfire Games](https://wildfiregames.com/)**. These assets and their converted derivatives are distributed under [Creative Commons Attribution-ShareAlike 3.0](https://creativecommons.org/licenses/by-sa/3.0/). See the bundled [license](public/assets/0ad/LICENSE.txt), [asset manifest](public/assets/0ad/manifest.json), and [conversion notes](public/assets/0ad/README.md). The manifest pins the upstream commit and records the source paths and SHA-256 hashes. The asset license does not relabel the project's separately written game code.

The following third-party libraries and fonts are bundled by the build. Their full copyright and license texts are included in [the distributed notices](public/third-party-licenses.txt), copied from the installed packages and shipped in every production build.

| Package                          | Use                                  | License                   |
| -------------------------------- | ------------------------------------ | ------------------------- |
| `three`                          | 3D rendering, geometry, map controls | MIT                       |
| `lucide`                         | Interface icons                      | ISC                       |
| `@fontsource/dm-sans`            | Interface typeface                   | SIL Open Font License 1.1 |
| `@fontsource/cormorant-garamond` | Display typeface                     | SIL Open Font License 1.1 |

Development tooling includes TypeScript, Vite, tsx, Playwright, and Prettier. Exact versions and dependency integrity hashes are recorded in `package-lock.json`.
