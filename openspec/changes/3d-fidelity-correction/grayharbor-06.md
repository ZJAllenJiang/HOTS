# Grayharbor 06.0 handoff

Based on 278626f in PR 19. The release commit contains this record.

- Art and design selected six silhouettes for paired roles. See src/tide.ts for the five pairings and 24 new skill definitions. The existing four heroes retain their kits.
- Technical art reduced the new rigs to roughly 30–53k triangles each. tools/moonbloom/prepare.mjs pins the inputs. src/hero-gear.ts tracks wrist direction for bracers, hand spacing for the launcher and hand position for blades and floating lights. Keep the licensed files outside Git.
- Gameplay uses a single draft for both the intro and the match. The intro shares the preview camera, supports reduced motion and allows skipping. Preparation waits for the actual selected assets before starting the simulation.
- QA used headless Chromium with software WebGL and networking disabled. Observed the 10-card lobby, Spark and Bull intros and battles, and Lynx pursuing and repeatedly attacking the central dummy in training. Moved the settings button off slot ten, opened solid wrist caps and drew the first battle frame on entry. The CPU simulation covered all ten draft choices, all six new kits and passive matches. npm test passed 160 tests.
- Release build Grayharbor-06.0.html. Next QA owner should check hardware frame pacing, trackpad and reduced-motion presentation on physical Windows and Mac systems. The headless run does not measure desktop FPS.
