# Asset and dependency provenance

All terrain, structures, improvements, crests, interface design, game rules, and synthesized sound in this project were created for this project. No Civilization game files or assets are used.

The following third-party libraries and fonts are bundled by the build. Their full copyright and license texts are included in [the distributed notices](public/third-party-licenses.txt), copied from the installed packages and shipped in every production build.

| Package                          | Use                                  | License                   |
| -------------------------------- | ------------------------------------ | ------------------------- |
| `three`                          | 3D rendering, geometry, map controls | MIT                       |
| `lucide`                         | Interface icons                      | ISC                       |
| `@fontsource/dm-sans`            | Interface typeface                   | SIL Open Font License 1.1 |
| `@fontsource/cormorant-garamond` | Display typeface                     | SIL Open Font License 1.1 |

Development tooling includes TypeScript, Vite, tsx, Playwright, and Prettier. Exact versions and dependency integrity hashes are recorded in `package-lock.json`.
