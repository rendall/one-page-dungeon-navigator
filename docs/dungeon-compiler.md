# Compiling a dungeon

**The compiler determines what exists in the dungeon. The runtime determines what happens to it.**

[Watabou’s One Page Dungeon](https://watabou.github.io/one-page-dungeon/) supplies the map, notes and story. The same [compiler](../scripts/compile-dungeon.ts) turns each JSON and SVG pair into a playable map. For example, it can decide that a mural hangs on the wall and prepare its subject. The browser decides when the player studies the mural and reveals that subject.

## Where compilation runs

- **Bundled maps.** Keep the original pairs in `static/dungeons`. Webpack [compiles them](../scripts/compile-bundled.cjs) into `dungeons/v1/<file>.json` and `.svg` in memory during development and under `dist` in production. The menu and Open Graph previews still use the original exports. The browser fetches only the selected pair.
- **Other seeds and tag combinations.** The [Netlify function](../netlify/functions/dungeon-v1.js) behind `GET /api/v1/dungeon?seed=…&tags=…` obtains both exports from one Watabou session, plans the encounter balance and compiles the result. The development server runs the same handler. A successful response requests five minutes of browser caching and 90 days of durable CDN caching by seed and tags. Errors carry `no-store`. Canceling a request can leave the server finishing the work.
- **Balance.** Bundled sources contain the saved plans from `npm run balance`. Run it when maps, enemy generation or combat rules change and review the JSON changes. Routine builds only apply those plans. The live planner limits its search to 32 routes per step, or eight above 50 rooms. A missing plan leaves the original encounters intact.

## The playable pair

The [format](../lib/compiledDungeon.ts) stores the source identity, room and door IDs, exits, descriptions, parsed interactions, artifact, starting player, opponents and their equipment. The compiler records the random generator state immediately after setup. Each replay resumes there with fresh game state. Cosmetic wording has a separate seeded sequence so it cannot change combat rolls.

The compiler [reads the room geometry](../lib/roomProse.ts) to describe proportions, columns and water. It omits hidden doors from that reading. A room can have a fuller first impression, and a boss can have a separate introduction. The game loop checks the previous turn’s visited rooms, current door state and living opponents before showing either. Older v1 maps without those optional fields use their ordinary descriptions.

The compiler [selects reactions](../lib/creatureTraits.ts) for bosses, story creatures, monsters and elites. The [runtime](../lib/opponent.ts) describes a blow using the share of health it took from the opponent immediately before the hit. It compares remaining health with starting health to choose the condition on the attack button. Crossing several thresholds triggers only the final reaction. Enemies from older cached maps or created during play still get hit descriptions and condition cues even without compiled reactions. None of these choices consumes a combat roll.

The compiler also [pairs hits with misses](../lib/creatureAttacks.ts) for monsters and bosses. It checks the creature’s traits and the gear it still carries after balancing. Each opponent cycles through its own pairs as it attacks. The existing combat roll selects which line to show. The runtime names the attacker in a crowd, since an alarm can draw a lone creature into a different fight. Ordinary enemies and older cached maps use short named hits and misses.

Each principal boss gets [two lines for its final moments](../lib/bossDeath.ts). Handwritten scenes check the seed, title, boss and any details they rely on. Other encounters pair the creature’s last action with an image drawn from its theme or surroundings. Only the selected lines travel with the map. Combat emits the pair once in the turn’s effects, including for indirect kills. Cached maps without a scene retain the short death message.

The compiler includes a [legendary artifact discovery](../lib/artifactDiscovery.ts) only when the seed, tags, dungeon title and full item name match. The game shows the passage once per expedition, when the player first acquires the item. Existing equipment bonuses and the victory summary still use the original item name. Maps without a passage, including older cached maps, keep their usual loot messages.

The [map preparation step](../scripts/prepare-map.ts) keeps the drawing order, clipping paths and shading, calculates the map bounds and avatar positions, then drops the print layout. Room and door IDs index paths after the first two helper paths in the floor group. The browser adds the reveal mask and avatar. For generated maps it loads [DOMPurify and the SVG allowlist](../src/sanitizeMap.ts) before inserting any markup. Treat the checked-in SVGs as trusted code and review them when adding maps. The service worker skips dungeon files and the sanitizer chunk.

The compiler rejects missing paths, invalid exits, misplaced enemies and unreachable rooms. Its reachability check assumes successful searches and combat, observes one-way gates and considers keys in reachable loot. It allows each gate to use any eligible subset of those keys. This catches keys behind their own gate, but cannot prove a winning route or resolve competition for keys between multiple gates.

The [game loop](../lib/gameLoop.ts) handles turns, discoveries, clues based on the current state, combat, inventory and the final outcome. The raw entry point remains available to command-line tools and comparison tests.

## Rebuilding and verifying

Use Node.js 24 and run `npm ci` once. Generated files stay in `dist` and are never committed. Restart the dev server after editing the compiler itself.

```sh
npm run serve -- --port 3000 --no-open
```

For a production check, run the following from the repository root. Set `CHROMIUM_PATH` to an installed Chrome or Chromium executable on macOS and Windows.

```sh
npx tsc --noEmit -p scripts/tsconfig.build.json
npm test -- --runInBand
npm run build
node --test --test-concurrency=1 tests/*.test.cjs
```

The [comparison test](../tests/compiled-dungeons.test.cjs) checks each emitted pair against a fresh compilation, then compares scripted turns and random state against a game started from the source. The browser checks cover both loading paths, sanitization, navigation, cancellation, replay and preview metadata.

## Changing the format

The compiled format version is independent of Watabou’s `version`. For incompatible changes, bump `formatVersion`, add the matching function and update the rewrite in [netlify.toml](../netlify.toml) and the development routes in [webpack.config.js](../webpack.config.js). Use a new URL when existing cached results must be bypassed. The browser checks the format before play. The legacy `/api/dungeon` route still serves raw exports for earlier clients.
