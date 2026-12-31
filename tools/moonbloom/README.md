# Grayharbor 07.1 · ten playable heroes

## Build with Sylvara Lunamoth

[Character](https://opengame.io/gcd/sylvara-lunamoth) · [OpenGame GCD license](https://github.com/opengamehq/game-character-database/blob/main/LICENSE.md)

Keep source and processed assets private. Offer only the playable game. The models, animations and derived images are outside the MIT license.

From the root with Node 24, Python Playwright and Chromium available:

1. Run `npm ci` and `npm ci --prefix tools/moonbloom`.
2. Run `node tools/moonbloom/prepare.mjs`. Optionally pass the downloaded animated GLB path as an argument. The script checks the pinned file digest, keeps six clips, preserves the rig's local Z height, simplifies geometry and resizes textures.
3. Start `npm run dev -- --port 5173 --strictPort`. Run `python tools/moonbloom/portraits.py` separately. Set CHROMIUM to a local executable if needed. The script renders both images from the same model through HeroShowcase.
4. Restart Vite after generating all three files. Run `npm test` and `npm run build:offline`. Open dist-offline/hots-aram-offline.html and select 月绽灵医.

If the upstream asset changes, review its terms and animation tracks before updating the pinned URL or digest. Do not commit public/models/moonbloom.

## Full ten-hero build

Before step 3, prepare the other nine slots with the pinned sources in prepare.mjs.

```sh
for slot in ranger guardian frost bull sun oak spark lynx ember
do
  node tools/moonbloom/prepare.mjs - "$slot" || exit 1
done
```

Replace the dash with a previously downloaded animated GLB path if needed. During step 3 use `python tools/moonbloom/portraits.py bloom ranger guardian frost bull sun oak spark lynx ember`. Restart Vite so the model and both portraits for each hero are detected together. Check for ten cards. Without these private assets, the development build keeps the original three slots. The online and offline ten-hero releases use a full set of processed assets.

The original slots use Iridia, Valkyra Froststride, Halvard Skjold and Sylvara Lunamoth. New slots use Gorath Brasshorn, Aelindra Solcrest, Gnarlroot Sentinel, Vexa Cinderwink, Sable Lynxstride and Zahir Flamebrand. Each slot keeps idle, run, attack, cast, nova and fall tracks.
