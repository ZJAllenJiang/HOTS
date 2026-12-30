# Moonbloom · optional fourth player slot

Base 9962bbd on main. This branch adds an experimental, player-selectable healer for training and battle. Bot rosters stay unchanged. The three-hero build is still the default without local assets.

## Build with Sylvara Lunamoth

[Character](https://opengame.io/gcd/sylvara-lunamoth) · [OpenGame GCD license](https://github.com/opengamehq/game-character-database/blob/main/LICENSE.md)

Keep source and processed assets private. Offer only the playable game. The models, animations and derived images are outside the MIT license.

From the root with Node 24, Python Playwright and Chromium available:

1. Run `npm ci` and `npm ci --prefix tools/moonbloom`.
2. Run `node tools/moonbloom/prepare.mjs`. Optionally pass the downloaded animated GLB path as an argument. The script checks the pinned file digest, keeps five clips, preserves the rig's local Z height, simplifies geometry and resizes textures.
3. Start `npm run dev -- --port 5173 --strictPort`. Run `python tools/moonbloom/portraits.py` separately. Set CHROMIUM to a local executable if needed. The script renders both images from the same model through HeroShowcase.
4. Restart Vite after generating all three files. Run `npm test` and `npm run build:offline`. Open dist-offline/hots-aram-offline.html and select 月绽灵医.

If the upstream asset changes, review its terms and animation tracks before updating the pinned URL or digest. Do not commit public/models/moonbloom.

## Grayharbor 05.0 roster

Before starting Vite in step 3, run `node tools/moonbloom/prepare.mjs - ranger`, then repeat for frost and guardian. Replace the dash with a local animated GLB path to use a previously downloaded file. The pinned sources are Iridia, Valkyra Froststride and Halvard Skjold. Generate their portraits with `python tools/moonbloom/portraits.py ranger frost guardian` in addition to the healer. Restart Vite before testing. The source-only build falls back to the original art where the licensed files are missing.
