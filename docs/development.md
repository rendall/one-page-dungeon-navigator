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
