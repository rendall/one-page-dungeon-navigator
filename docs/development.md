# Development

Run commands from the repository root with Node.js 24.

## Run locally

```sh
npm ci
npm run serve -- --port 3000 --no-open
```

Open [localhost:3000](http://localhost:3000/). On macOS or Windows, set `CHROMIUM_PATH` to the full path of a local Chrome or Chromium executable before starting the server or running browser tests.

Webpack and Netlify both serve generated maps at `GET /api/v1/dungeon`. A cache miss requires network access to Watabou’s generator. See [Compiling a dungeon](dungeon-compiler.md) for the shared build and generation steps, cache policy and playable format.

For a production build, run `npm run build`. Serving the static `dist` directory alone only supports bundled maps.

## Play in the terminal

```sh
npm run build:node
node scripts/node.js
```

Choose a map by number. The terminal prints the available interactions as `use <note ID>` commands.

## Tests

- `npm test -- --runInBand` runs the offline tests.
- `npm run build && node --test tests/dungeon-links.test.cjs` checks the preview metadata and images for every bundled seed using Netlify’s local redirect handler, then tests navigation in Chromium.
- `npm run build && node --test --test-concurrency=1 tests/*.test.cjs` checks map dragging, action scrolling, combat, room interactions, dungeon selection and replay in Chromium at desktop and phone sizes.

## Bundled maps and link previews

The collection includes 76 dungeons, two for each of the 38 dungeon types in One Page Dungeon 1.2.7. Each was exported with its own seed and tags. When sharing a dungeon, keep the tags in the URL so the generator can reproduce it even if the bundled selection changes.

Each JSON file in `static/dungeons` stores its numeric `seed` and optional comma-separated `tags`. Keep the matching SVG and Markdown notes beside it with the same filename stem. The build reads the JSON metadata to generate the selection menu, checks for duplicate seeds and requires a matching SVG. Only the selected dungeon’s JSON and SVG are fetched during play.

After webpack finishes, `npm run build` generates a playable HTML page and a 1200 × 630 PNG for each bundled seed in `dist/previews`. Netlify uses `dist/_redirects` to serve the right page at the original seeded URL. Link previews work without JavaScript or a call to Watabou. The build uses Netlify’s `DEPLOY_PRIME_URL` or `URL` for absolute links, with `https://one-map.netlify.app` as the local default.

After changing the collection or encounter rules, [update the balance plans](balance.md#updating-the-balance-plans) before building.

## Adventure cards

Run `npm run build` before `npm run serve` to prepare all entrance PNGs and the private `netlify/gallery.json` index. Run `node --test tests/sharing.test.cjs` to exercise sharing, the page, the card renderer and storage failure. The [example card](images/duskstar-victory.png) comes from Duskstar House.

- The browser shares the ordinary seeded URL for a bundled invitation. Other invitations and results use `/share/v1/<seed>/<token>`. The reversible base64url token holds an outcome byte (bit 3 marks a defeated boss), three big-endian unsigned 16-bit counts for enemies, magical finds and secrets, then the original ASCII tags. Secrets appear only for a complete conquest. These are player-reported accomplishments. The token carries no inventory, log or saved game.
- The share function emits metadata before JavaScript runs. The browser immediately replaces the page with a fresh seeded game. The expedition compass is inline, and the entire page is a link to the same game. If the page stays open, **Enter** appears after 1.5 seconds or on keyboard focus.
- A crawler can fetch the matching `/card/v1/<seed>/<token>.png` directly. Sharp and the fonts run on the server. Keep the two dynamic paths and token layout versioned together.
- A successful live compilation attempts to save one cropped PNG with title and boss metadata per seed and tag combination in the site’s `dungeon-entrances-v1` Blobs store. This is separate from the 90-day game cache. Local runs without storage and previously cached exports can use the illustrated fallback. Previews never launch the generator. Missing artwork gets a short cache lifetime so a subsequent generation can restore the preview.
- No automatic pruning is required. Removing an entrance blob leaves shared links playable. The layout and names can change when Watabou or the compiler changes.
