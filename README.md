# Étoile

Simulation of Europe's biggest roundabout, the one around the Arc de Triomphe. Built on the city's traffic counts.

**https://kjanus03.github.io/etoile/**

Cars coming in have priority over cars on the ring. One switch turns that into a normal roundabout, one slider sets the traffic. Sources, tests and guesses are on [How it works](https://kjanus03.github.io/etoile/method.html).

## Run it

Needs Node 24 or newer.

```
npm install
npm run dev
```

| Command | What it does |
|---|---|
| `npm test` | Tests of the traffic model |
| `npm run validate` | Runs the calibration tests and writes `src/data/validation.json` (about an hour on one core) |
| `npm run sumo` | Cross-check in SUMO, writes `src/data/sumo.json`. Needs `pip install eclipse-sumo` |
| `npm run data:fetch` | Downloads 13 months of sensor data and writes hourly medians to `data/hourly_counts.csv` |
| `npm run data:build` | Turns the counts and the geometry into `src/data/traffic.json` |
| `npm run snapshot` | Saves the traffic the page opens with |
| `npm run build` | Builds the site into `dist/` |

## What is where

- `src/sim/` is the traffic model, `src/worker.ts` runs it in the page.
- `src/view.ts` draws it, `src/panels.ts` holds the panels, `src/method.ts` fills in the method page.
- `art/` has the Aseprite files and the scripts that draw the scene from the map.
- `tools/video/` tracks cars in a video.
- `sumo/` runs the same counts in SUMO.

## Data and credits

The files in `data/` and `src/data/traffic.json` contain data from **Ville de Paris** (permanent road sensors, kerb map) and **© OpenStreetMap contributors**, and are available under the [Open Database Licence](https://opendatacommons.org/licenses/odbl/1-0/).

- Video measured in `tools/video/`: [Insane traffic at place Charles-de-Gaulle](https://commons.wikimedia.org/wiki/File:Insane_traffic_at_place_Charles-de-Gaulle_-_Flickr.webm) by Chris Waits, CC BY 2.0
- Aerial photo used as a check: [IGN, 2018](https://commons.wikimedia.org/wiki/File:Paris_-_Orthophotographie_-_2018_-_Place_Charles-de-Gaulle_02.jpg), Licence Ouverte
- Drawn in Aseprite with [Aseprite AI Artist](https://github.com/with-pebbly/aseprite-ai-artist)
- Fonts: Barlow and Barlow Condensed, SIL Open Font Licence
- Built with Claude
