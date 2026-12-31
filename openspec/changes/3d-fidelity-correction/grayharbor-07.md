# Grayharbor 07.1

Base 1655dbb. The release commit contains this handoff.

- Combat uses per-hero basic intervals from 1.35 to 1.75 seconds. AI decisions are spaced by 2.1 seconds. Player spell cooldowns, towers and lane soldiers retain their timings.
- Art preparation keeps falling_back_death as fall for each of the ten rigs in public/models/moonbloom. Regenerate the optional local assets with tools/moonbloom/prepare.mjs before building. Imported rigs without that clip use the fallback tilt.
- The hero HUD renders a separate animated close-up at limited frequency. The single lane map uses hero faces, team colours, HP arcs, structures and minions. Fallen units disappear until respawn.
- QA on Grayharbor-07.1.html in offline Linux headless Chromium at 1280 × 800 forced a low-health Spark into tower range. Observed the prone body, hidden overhead bar, dim portrait, initial death marker and return at full health. Removed the marker for 07.1. Shortened the remaining wait for the browser check. Simulation tests cover the unmodified timer, individual attack schedules and stacked markers. 172 tests passed.
- Release QA should verify native desktop frame rates and other heroes' fall poses on hardware.
