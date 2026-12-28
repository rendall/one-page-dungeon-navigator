# Dungeon Explorer

Dungeon Explorer is an old-school hack-n-slash dungeon-crawler mini-game that you play in your browser. Explore sprawling dungeons, collect loot, and battle monsters. Addictive, quick and random.

Give it a try! [one-map.netlify.app](https://one-map.netlify.app/)

This project is based on the popular [One Page Dungeon](https://watabou.github.io/dungeon.html). The One Page Dungeon generator procedurally generates static maps that you can use in your own projects.

The Dungeon Explorer project converts One Page Dungeon static, graphic maps into mini-games that you can play.

## Share and revisit dungeons

Copy the address bar to share the current dungeon, including the random one you get on arrival. Starting a different dungeon adds it to browser history. Back, Forward and shared links start a fresh run at the entrance. **Try Again** keeps the same history entry.

Open [Duskstar House](https://one-map.netlify.app/?seed=1632393232) to play a bundled map. A bare seed looks in the bundled list first and picks up that map’s generator tags. The game calls the backend for other seeds or explicitly different tags, such as [a small, wet dungeon](https://one-map.netlify.app/?seed=651767673&tags=small,wet). Seeds range from 1 to 2147483646. Press Escape or choose **Return to menu** to stop waiting for generation.

After victory, defeat or escape, **View full map on Watabou** opens One Page Dungeon in a new tab with the same seed and tags. Watabou regenerates the map, so future generator updates may change it.

Shared links for bundled dungeons include the dungeon title, the opening of its story and a cropped map of the entrance. Other seeds and different combinations of tags keep the generic Dungeon Explorer preview.

### Bundled maps

The collection includes 76 dungeons, two for each of the 38 dungeon types in One Page Dungeon 1.2.7. Each was exported with its own seed and tags. When sharing a dungeon, keep the tags in the URL so the generator can reproduce it even if the bundled selection changes.

Each JSON file in `static/dungeons` stores its numeric `seed` and optional comma-separated `tags`. Keep the matching SVG and Markdown notes beside it with the same filename stem. The build reads the JSON metadata to generate the selection menu, checks for duplicate seeds and requires a matching SVG. Only the selected dungeon’s JSON and SVG are fetched during play.

After webpack finishes, `npm run build` generates a playable HTML page and a 1200 × 630 PNG for each bundled seed in `dist/previews`. Netlify uses `dist/_redirects` to serve the right page at the original seeded URL. Link previews work without JavaScript or a call to Watabou. The build uses Netlify’s `DEPLOY_PRIME_URL` or `URL` for absolute links, with `https://one-map.netlify.app` as the local default.

### Run locally

Use Node.js 24 and run `npm ci`, then `npm run serve -- --port 3000 --no-open`. On macOS or Windows, set `CHROMIUM_PATH` to the full path of a local Chrome or Chromium executable before starting the server.

Webpack and Netlify both serve generated maps at `GET /api/v1/dungeon`. A cache miss requires network access to Watabou’s generator. See [Compiling a dungeon](docs/dungeon-compiler.md) for the shared build and generation steps, cache policy and playable format.

Run `npm test -- --runInBand` for offline tests and `npm run build` for the production bundle. Serving the static `dist` directory alone only supports bundled maps.

## How bosses are chosen

A boss named in the title always takes precedence. *Monastery of the Immortal Magus* keeps the Immortal Magus, and *Monastery of Karax* keeps Karax. If the title names only the place, the seed chooses a boss suited to that kind of dungeon. A word from the title can supply the adjective when it belongs to Watabou’s boss vocabulary. For example, *Shadowmist Monastery* gets the Shadow Priest.

| Dungeon type | Possible bosses when unnamed |
| --- | --- |
| Abbey, basilica, chapel, monastery | Priest, oracle, messiah |
| Temple, shrine, sanctum | Priest, oracle, god |
| Library, archive, observatory, asylum | Savant, magus, witch |
| Castle, palace | King, queen, prince, emperor |
| House, manor, mansion, hall, halls, chambers | Lord, lady, baron |
| Fort, fortress, citadel, stronghold, keep, hold, prison | General, knight, lord |
| Dungeon | Master, baron, knight |
| Vault | Dragon, knight, magus |
| Lair, den, maze, labyrinth | Beast, dragon, titan |
| Catacombs, crypt, tomb, mausoleum, sepulcher, pyramid | Reaper, priest, king, knight |

Burial sites favor undead or immortal bosses. Unrecognized dungeon types use the full boss vocabulary. The [matching rules](lib/bossThemes.ts) apply to bundled maps and newly generated dungeons.

## Looking around the map

Drag the map with a mouse or one finger to look back over explored rooms. You can drag as far as you like without spending a turn or uncovering hidden rooms. Tap the circle in the lower right to return to your character, or focus it with Tab and press Enter.

The map follows you when you change rooms, including by teleportation. Searching, fighting, trying a locked door and rotating your screen all preserve your view.

## Room interactions

Click or tap a room action, use Tab and Enter to choose one, or press `u` for the first available interaction. The Node game prints the corresponding `use <note ID>` commands. Search still collects loot. Items that people carry or offer for trade require a separate interaction.

- A resting smith can hone a blade for +1 attack or give an unarmed adventurer an iron sword. A captive smith needs rescuing instead.
- Room descriptions tell you where artwork is. Examine a piece to discover what it depicts, which pattern repeats in the tiles, or what destroyed it. The room remembers your discovery when you return.
- Look over someone's shoulder or ask what they're hiding to find out what they're holding. Confronting a figure in the shadows can start a fight.
- Search picks up visible loot, including items on altars. You can see a key's shape or a ring's glow on arrival. Picking up an item reveals its weight, temperature or enchantment. Trade offers still name the item and its price.
- Messages, stories and visions can point to an unexplored room along a passable route. If you've explored every open path, they can warn of danger or direct you to unclaimed treasure.
- Trade costs some gold, or rations if the trader offers gold. Giving requested gear hands it over in return for help on your next attack. Allies help with one swing (+2). Use `i` to check your inventory and pending effects.
- A successful interaction is remembered for that run. You can return with missing supplies or save a healing object until you are hurt. Lockpicks and crowbars are reusable, and rescues leave door keys alone.
- Treasure hints follow open routes. Creatures and magical objects can also warn you of danger, draw in nearby enemies or start a fight. Some effects are purely descriptive.

## Action panel and combat

On touch-first devices, the opening screen shows a short map tip. On desktop, it also explains the keyboard shortcuts. Press `?` on a connected keyboard to see the full guide at any time.

When you enter a room, its description appears at the top of the action panel. The first line describes the space, including its dimensions, columns and water. Objects and people you can interact with appear next. Living opponents get the last line. Empty groups take up no space.

New results fill the space above the controls. If a turn is too long to fit, scroll down for the remaining controls or up to review past turns.

On the latest turn, look for your action in italics and the result in bold. For example, *You attack the blood-sucking sphinx* and **hit**! **The blood-sucking sphinx is dead.** Earlier turns return to plain text.

Enemies with the same name share an attack button. **Attack a cultist (6 here)** strikes one cultist per tap and keeps targeting that cultist until it falls. Tap the group's attack summary to read the individual hits and misses without taking a turn.

Watch the attack button for **Wounded**, **Badly wounded** or **Near defeat**. These cues follow the opponent you’re fighting, even if you leave and come back. A heavy blow can still leave a dangerous foe on its feet.

When you flee to another room, each enemy you leave behind gets one attack at normal strength. Tap the retreat summary to see who hit or missed.

The action panel shows your health after you take damage or heal. When you automatically quaff a potion of healing, it also tells you how many healing potions you have left.

### Boss difficulty and loot

Every boss starts with 5 health. Search defeated enemies for up to four pieces of equipment moved from the boss to an earlier body. The guard gets no combat bonus from this loot. A named trophy or quest artifact stays in its original location.

When the boss needs extra attack, the dungeon seed picks one of the magical items, glowing items or named prizes the boss still carries. The boss gets 1–3 extra attack from that item. Search the fallen boss to claim it along with its bonus. Look for a label such as **an eldritch katana (+3 attack)** in the loot and your inventory. Ordinary gear can bring you to 5 attack and 6 defense. The special bonus stacks on top of that limit while you carry the item. Allies and temporary effects can still modify your next strike.

The planner sets the loot and bonus before play. It aims for **80% average survival** through the final room on well-prepared routes, with a preferred range of 60–95% per dungeon. It aims two percentage points lower on the initial route because moving loot can open up safer routes. These estimates include misses, damage, healing potions and other enemies in the final room. Actual play can differ, especially on other routes.

When survival odds are similar, the planner favors bosses that take at least three successful hits. If the chance of reaching the final room is at least 80%, it also favors a chance of clearing that room below 95% once there. It still discourages long fights beyond 12 swings against the boss or 16 in the room. These preferences guide equipment choices. A powerful attack can still end a fight early.

Run `npm run balance` after changing the bundled maps, encounter generation or combat rules. It updates the small `balance` entry in each JSON file. Review and commit these entries with the changes. The normal build skips this calculation. The offline planner keeps up to 256 unfinished routes per step. On a new seed, the Netlify function runs the same scoring rules with a smaller search (32 routes, or 8 above 50 rooms) and caches the result with the export. If the search finds no route, the export retains the original encounter rules. The compiler applies the plan before the browser receives the dungeon.

## Ending an expedition

After you defeat the boss, **End your expedition** appears whenever the room is safe. You can take the victory immediately or keep exploring. Search the fallen boss for loot before you leave.

The game recognizes both ways [Watabou’s grammar](https://watabou.github.io/one-page-dungeon/assets/grammar.json) names a legendary artifact in the opening story. The boss carries it unless a room already holds it. The summary honors the recovered artifact separately from treasure, magical finds and defeated enemies.

**Finish your expedition** marks a complete conquest. Visit every room, defeat every enemy, discover secret doors and hidden caches, collect the rooms’ treasure and magical rewards, and recover the legendary artifact or the boss’s named trophy. Only a complete conquest reveals the totals. Otherwise, the only hint is “There’s more to discover here.”

Rewards from interacting with people and objects count too. A trade for treasure or a magical item counts when you can pay the asking price. Spare loot on ordinary enemies is optional.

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
- `npm run build && node --test tests/dungeon-links.test.cjs` checks the preview metadata and images for every bundled seed using Netlify’s local redirect handler, then tests navigation in Chromium.
- `npm run build && node --test --test-concurrency=1 tests/*.test.cjs` checks map dragging, action scrolling, combat, room interactions, dungeon selection and replay in Chromium at desktop and phone sizes. On macOS or Windows, set `CHROMIUM_PATH` as described above.
