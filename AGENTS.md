# HOTS game studio

Start with the requested player-facing change and the relevant spec under openspec/changes. For a hero slice, the producer coordinates the roles defined in .claude/agents. Claude Code can invoke /hero-slice. A Codex coordinator can read those same role files when delegating or working the stages itself.

| Stage | Owner | Handoff |
| --- | --- | --- |
| Concept and design | Art director and producer | Reference, gameplay camera, desired silhouette and action |
| Setup and pre-production | Technical artist and gameplay programmer | Export path, clip names, existing simulation events and hero slots |
| Production | Technical artist and gameplay programmer | Textured mesh, normal-entry integration and playable build |
| Polish | QA lead and art director | Real lobby and battle captures, observed defects, regression results |
| Release | Release manager | Tested HTML, revision, PR base and head, remaining coverage |

For each handoff give the revision, artifact path, what was observed, and the next owner. Use the existing PR or OpenSpec change to record these details. An editor render can validate the mesh; only an in-game capture demonstrates what players see. Identify desktop OS checks separately from headless browser checks.

This workflow adapts the studio hierarchy and seven development phases from [Claude Code Game Studios](https://github.com/Donchitos/Claude-Code-Game-Studios/tree/abc0de79d6ceb0b5d7aa693945849b3937afbe6a) to the existing Three.js runtime. The upstream license is in docs/licenses/game-studios.txt.
