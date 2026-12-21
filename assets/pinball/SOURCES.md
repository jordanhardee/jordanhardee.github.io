# 3D Pinball for Windows – Space Cadet in the browser

The original Windows pinball game, running in your browser from a WebAssembly
build of a reverse-engineered source port. There is no account or telemetry.
Options stay in your browser's storage (IndexedDB) on this site; the High
Scores table is shared between visitors and kept on the site's own server
(`js/pinball-scores.js`, `infrastructure/pinball-scores/`).

- Engine glue (`SpaceCadetPinball.js`), WebAssembly (`SpaceCadetPinball.wasm`)
  and bundled game data (`SpaceCadetPinball.data`):
  [alula/SpaceCadetPinball `gh-pages` at a935472](https://github.com/alula/SpaceCadetPinball/tree/a93547299a2ed7bd602630c0be3a43648e25a886),
  the build published at [pinball.alula.me](https://pinball.alula.me/). The
  files are unmodified. alula's repository is an Emscripten port of
  [k4zmu2a/SpaceCadetPinball](https://github.com/k4zmu2a/SpaceCadetPinball),
  a decompilation of the Windows game.
- Source port license: MIT; see [LICENSE](LICENSE).
- `SpaceCadetPinball.data` packs the original table data, artwork, sounds and
  music from the Windows release. Those remain the property of Microsoft and
  the game's other rights holders (Cinematronics developed the table for
  Maxis's *Full Tilt! Pinball*); the MIT license covers only the source port.
- `pinball.html`: this site's launcher, adapted from alula's Emscripten page
  without its imitation title bar, plus the site's audio-focus handoff.
- Program icon: see [`assets/nostalgia/SOURCES.md`](../nostalgia/SOURCES.md).

The Pages workflow downloads the pinned upstream files and verifies their
SHA-256 hashes, so the Git repository itself does not contain the binaries or
game data. The published site serves them from the same origin as the website.
