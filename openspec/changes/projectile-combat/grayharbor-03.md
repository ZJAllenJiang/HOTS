# Grayharbor 03 · Skill readability and lane pressure

This change follows main at 374a0f1. The release marker in the lobby is GRAYHARBOR 03. The hosted build uses `dist/` and the standalone build uses `dist-offline/hots-aram-offline.html`.

## Appearance

Rows from top to bottom show Pathfinder, Prism Warden and Dawn Guardian. Each row runs Q impact, W burst, E utility, R ultimate. The design check below samples the runtime mesh positions and color attributes at 21% of the animation using a software projection on a neutral background. It excludes the arena, heroes, HUD, live lighting and projectile flight. In-game contrast and frame times still need desktop WebGL review.

![Twelve spell meshes at the same animation phase](grayharbor-03.png)

The Q charge and tail in `src/projectile-view.ts` follow authoritative projectiles. Shared vertex gradients in `src/spell-shapes.ts` provide the hit effects used by `src/combat-fx.ts`. Player flashes and warning outlines stay readable when other area effects overlap. The simulation retains the spell ranges, damage and timing, including the 350 ms Prism Rain warning.

## Lane behavior

Soldiers automatically acquire targets within 8 units and attack every 1.65 seconds in 2.4-unit reach. They favor reachable opponents, then opposing soldiers within each range band. Soldier hits deal 8 damage to heroes at all team levels and 14 base damage against other targets with normal level scaling. Idle player attacks and explicit movement commands are unchanged.

In the three deterministic passive-player scenarios, the first kill stayed at 17.3 seconds. First tower destruction moved from about 183 to 208 seconds. Mean time to victory changed from about 318 to 316 seconds. These samples check for pacing regressions and cannot establish human match balance.

## QA handoff

Local type check, 110 tests in 23 suites, production build and offline build passed. For desktop QA, enter training with each hero, fire Q at the center dummy, check that W and R differ, then use E away from the dummy. In battle inspect soldier attacks and overlapping telegraphs at the first wave. Check bar contrast and frame times on Mac and Windows separately.
