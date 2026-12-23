# Content handoff

Added three courses, six boats, three rulesets, dependency-free validators and deterministic track and boat generators. See docs/CONTENT.md for authoring prompts and replay options.

The shared contract uses stats.boost. Rules assume a 100-point boost meter. Confirm meter units and course feel during engine integration.

Run `node --test tests/`. The suite checks shipped data, JSON round trips, error paths, options and 50 seeds per generator. tests/index.js provides the directory entry point for Node 24.
