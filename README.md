# Ameridle

Guess a U.S. state, then find one of its three largest cities. Every valid guess counts. The lowest possible score is two. Everyone gets the same puzzle at midnight Eastern, and practice games have separate progress.

## Publish from an iPhone

1. Open the pull request in GitHub in Safari, review the changes, and merge into `main`. Use **Request Desktop Website** if GitHub hides repository settings.
2. In the repository, open **Settings → Pages → Build and deployment**. Choose **Deploy from a branch**, **main**, **/(root)**, then **Save**. No build or API keys are needed. Free GitHub Pages requires a public repository.
3. Wait for the Pages deployment to succeed in **Actions**. Open the address shown in Pages settings. The intended share URL is https://amerosman03.github.io/ameridle/. The repository is currently named `Ameridle`. If Pages serves only `/Ameridle/`, rename the repository to lowercase `ameridle` before launch or edit the share URL in `game.js` to match the published address. Verify the shared link in a private tab.
4. In Safari choose **Share → Add to Home Screen**, enable **Open as Web App** if offered, and tap **Add**. Open the installed app online first. Allow the map and offline cache to load. Close it, switch to airplane mode, and reopen to check offline play.

Start playing in the installed app to keep a consistent history. Safari and installed apps can have separate storage. Progress stays on the device and can be lost if site data is cleared or evicted. There is no account or server sync.

## Run and test locally

Serve the repository root with `python3 -m http.server 8000` and open `http://localhost:8000/`. ES modules need HTTP. Service workers require localhost or HTTPS. No installation is necessary for gameplay.

- Run `node tests/game.mjs` with Node 24 for the full puzzle cycle, geographic checks, alias matching, score calculations, streaks, thresholds and DST transitions.
- Install the Python package `playwright` and either system Chromium or `python -m playwright install chromium`. Run `python tests/browser.py`. It serves a temporary copy at the project path, plays all 150 puzzles, checks winning pins, and exercises mobile layouts, invalid guesses, sharing, practice isolation, persistence, offline play and an updated worker. The tests change only the temporary site and a disposable browser profile.
- Before release, also exercise the installed app on an iPhone. Test keyboard return and suggestion taps, pinch and drag, native sharing, safe areas, offline launch and an update with a saved score.

## Runtime

- `index.html`, `style.css` and `app.js` provide the two stages, autocomplete, native inputs, appearance settings, history and sharing. Outfit is bundled under the SIL Open Font License in `FONT-LICENSE.txt`.
- `game.js` defines day 1 as January 1, 2026 in America/New_York. A seeded Fisher–Yates shuffle repeats after 150 days with no adjacent state repeats, including the cycle boundary. The device clock supplies time. Answer data is inspectable because the entire game runs offline.
- `map.js` projects polygons and pins with Lambert azimuthal equal-area projections. Alaska and Hawaii have independent centers and scales. Hawaii's inset focuses on the main islands containing all Gazetteer places. The SVG has no effect on distances. City feedback uses great-circle distance and initial bearing rounded to eight compass directions. Very close pins can overlap until you zoom.
- `sw.js` caches all runtime assets under the site's scope. **Increment the cache version in sw.js on every release** and update its asset list when adding files. The worker downloads the new cache before activation, deletes only this scope's obsolete caches and leaves local storage untouched. Reopen or reload after activation to run the new code. For development, bypass the worker in browser developer tools if testing unversioned edits.

## Geography and population

The two runtime files are checked in. No network access is needed for data during play.

| Input | Use |
| --- | --- |
| [2025 Census cartographic boundaries](https://www.census.gov/geographies/mapping-files/time-series/geo/cartographic-boundary.2025.html), [cb_2025_us_state_500k.zip](https://www2.census.gov/geo/tiger/GENZ2025/shp/cb_2025_us_state_500k.zip) | National state polygons at 1:500,000, excluding D.C. and territories. |
| [2025 Gazetteer](https://www.census.gov/geographies/reference-files/time-series/geo/gazetteer-files.2025.html), [2025_Gaz_place_national.zip](https://www2.census.gov/geo/docs/maps-data/data/gazetteer/2025_Gazetteer/2025_Gaz_place_national.zip) | 32,057 Census places with internal point longitude, latitude and GEOID. These representative points can differ from downtown. |
| [Vintage 2025 population estimates](https://www.census.gov/data/tables/time-series/demo/popest/2020s-total-cities-and-towns.html), [sub-est2025.csv](https://www2.census.gov/programs-surveys/popest/datasets/2020-2025/cities/totals/sub-est2025.csv) | July 1, 2025 POPESTIMATE2025, summary level 162, joined by state and place FIPS. Uses incorporated places and consolidated city balances, excluding metro totals and county subdivisions. |
| [2020 Decennial Census P1, Hawaii places](https://data.census.gov/table/DECENNIALPL2020.P1?g=040XX00US15$1600000) | Hawaii has no incorporated places. The three largest CDPs by 2020 census count were Urban Honolulu (350,964), East Honolulu (50,422) and Hilo (44,186). The script records these counts explicitly. |

The game accepts places below 1,000 residents, including suburbs and CDPs. Places outside the Gazetteer may be missing. The search normalizes case, accents, punctuation, abbreviations and common local names including Honolulu. Duplicate names use coordinates for selection. Louisville refers to the consolidated balance, and the older city boundary is labeled separately.

`states.json` stores places, ranked answer IDs, their populations and the symmetric mileage table. The builder uses the full cartographic polygons before display simplification. It checks intersections, indexes densified boundaries on a unit sphere and refines nearest vertex-to-arc distances in both directions (Earth radius 3,958.8 miles). Clipped water boundaries between MI–IL, MI–MN and NY–RI are explicitly counted as shared. These are approximations from cartographic shorelines, not legal offshore boundary surveys. `map.json` contains topology-preserving simplified geometry for rendering.

### Rebuild the data

Direct downloads from www2.census.gov returned HTTP 403 at the cloud proxy. The builder uses archived copies of the three Census files on GitHub. Exact repositories, commit IDs and paths are in `tools/build.py`. SHA-256 values in `tools/sources.sha256` pin the copies used for this release. They are reproducibility checks, not Census-issued signatures.

Run from the repository root on Linux with Python 3.12 and Node 24.

```sh
python3 -m venv /tmp/ameridle-venv
/tmp/ameridle-venv/bin/python -m pip install -r tools/requirements.txt
/tmp/ameridle-venv/bin/python tools/build.py
sh tools/map.sh
node tests/game.mjs
python tests/browser.py
```

The first script caches inputs in `/tmp/ameridle-data` as `st.zip`, `gaz` (extracted text) and `pop` (CSV). It checks their hashes and validates three distinct ranked places per state. The second uses pinned Mapshaper via npx. When updating vintages, review changed place IDs, populations and daily schedule compatibility with existing histories before releasing.
