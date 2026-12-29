# games/

Base code for building a Counter-Strike-style team shooter, split into parts you can reuse one by one.

## openstrike/

Copy of **OpenStrike** (https://github.com/pocket-nexus/openstrike), commit `43460a0ad542ea6fe29a0938515a308bfd6b6531`, default branch `main`.

- Licence: MIT (`openstrike/LICENSE`). Copyright (c) 2026 pocket-stack contributors.
- Textures: Poly Haven, CC0 1.0 (credits in `openstrike/assets/CREDITS.md`).
- Sounds, weapon models, characters and maps: made in code by the project (see `assets/CREDITS.md`). No third-party audio.
- Included: `src/` (game code), `assets/`, `maps/`, `tools/` (asset and model generators), `docs/`, config files.
- Not included: `media/` (screenshots), `ports/` (PSP/3DS port, needs git submodules), git history.
- Needs ThreeRT (MIT, https://threert.dev) to build and run. See `openstrike/README.md`.

Not included on purpose: Valve's Counter-Strike maps, models or sounds. The game can import CS maps only from a copy the player owns, and those files are never committed.
