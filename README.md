# Dungeon Explorer

Dungeon Explorer is an old-school hack-n-slash dungeon-crawler mini-game that you play in your browser. Explore sprawling dungeons, collect loot, and battle monsters. Addictive, quick and random.

Give it a try! [one-map.netlify.app](https://one-map.netlify.app/)

This project is based on the popular [One Page Dungeon](https://watabou.github.io/dungeon.html). The One Page Dungeon generator procedurally generates static maps that you can use in your own projects.

The Dungeon Explorer project converts One Page Dungeon static, graphic maps into mini-games that you can play.

## Play a dungeon by seed

Open [Underwater Crypt of the Golden God](http://localhost:3000/?seed=651767673) on the local server, or append `?seed=651767673` to the deployed site URL. Seeds range from 1 to 2147483646. To reproduce a map with specific generator settings, include the same comma-separated tags, for example `?seed=651767673&tags=small,wet`.

Press Escape or choose **Return to menu** to stop waiting. **Try Again** reuses the seed and tags. Choosing a bundled dungeon clears them. Without a seed, the game uses the bundled maps as usual.

### Run locally

Use Node.js 24 and run `npm ci`, then `npm run serve -- --port 3000 --no-open`. On macOS or Windows, set `CHROMIUM_PATH` to the full path of a local Chrome or Chromium executable before starting the server.

Webpack and Netlify both serve `GET /api/dungeon`. A cache miss requires network access to Watabou's generator. The function downloads SVG and JSON from the same browser session. Successful responses request five minutes of browser caching and 90 days of durable Netlify CDN caching per seed and tag combination. Errors are not cached. Canceling stops the browser request, but generation may finish on the server.

Run `npm test -- --runInBand` for offline tests and `npm run build` for the production bundle. Serving the static `dist` directory alone only supports bundled maps.

## Room interactions

Click or tap a room action, use Tab and Enter to choose one, or press `u` for the first available interaction. The Node game prints the corresponding `use <note ID>` commands. Search still collects loot. Items that people carry or offer for trade require a separate interaction.

- A resting smith can hone a blade for +1 attack or give an unarmed adventurer an iron sword. A captive smith needs rescuing instead.
- Trade costs some gold, or rations if the trader offers gold. Giving requested gear hands it over in return for help on your next attack. Allies help with one swing (+2). Use `i` to check your inventory and pending effects.
- A successful interaction is remembered for that run. You can return with missing supplies or save a healing object until you are hurt. Lockpicks and crowbars are reusable, and rescues leave door keys alone.
- Treasure hints follow open routes. Creatures and magical objects can also warn you of danger, draw in nearby enemies or start a fight. Some effects are purely descriptive.

## Action panel and combat

When you enter a room, its description appears at the top of the action panel. New results fill the space above the controls. If a turn is too long to fit, scroll down for the remaining controls or up to review past turns.

Enemies with the same name share an attack button. **Attack a cultist (6 here)** strikes one cultist per tap and keeps targeting that cultist until it falls. Tap the group's attack summary to read the individual hits and misses without taking a turn.

The action panel shows your health after you take damage or heal. When you automatically quaff a potion of healing, it also tells you how many healing potions you have left.

## [Credits](https://one-map.netlify.app/credits.html)

- [Oleg Dolya of Watabou's Procgen Arcana](https://watabou.github.io/) is the creator of the One Page Dungeon Generator, upon which this game is entirely based. One Page Dungeon procedurally generates a static map that you can use in your own projects. [Support Oleg on Patreon](https://www.patreon.com/watawatabou/) and be cool like me!
- [Daniel DaLoia](https://thenounproject.com/daloiadan1988/) - [Barbarian Helmet](https://thenounproject.com/icon/barbarian-helmet-2855450/) from the [Noun Project](https://thenounproject.com/) - This icon is used as the avatar for the adventurer.
- [Polina Konkova](https://thenounproject.com/artchampie/) - [Treasure](https://thenounproject.com/icon/treasure-4759221/) from the [Noun Project](https://thenounproject.com/) - This icon is used as the victory graphic.
- [VERA](https://thenounproject.com/verasepti/) - [Skull](https://thenounproject.com/icon/skull-5595130/) from the [Noun Project](https://thenounproject.com/) - This icon is used as the defeat graphic.
- [Design Circle](https://thenounproject.com/designcircle41/) - [Escape](https://thenounproject.com/icon/escape-5237399/) from the [Noun Project](https://thenounproject.com/) - This icon is used as the quit graphic.
- [Rendall Koski](https://rendall.dev) - built this project with ❤️.

## Development

### Webpage

- `npm run build`
- `npm run serve`

### Node app

- `npm run build:node`
- `npm run run:node` or `node ./script/node.js`

### Test

- `npm run test`
- `npm run build && node --test --test-concurrency=1 tests/*.test.cjs` checks action scrolling, combat, room interactions, dungeon selection and replay in Chromium at desktop and phone sizes. On macOS or Windows, set `CHROMIUM_PATH` as described above.
