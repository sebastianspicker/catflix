# Catflix

[![CI](https://github.com/sebastianspicker/catflix/actions/workflows/ci.yml/badge.svg)](https://github.com/sebastianspicker/catflix/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
![Node](https://img.shields.io/badge/node-24.x-5FA04E?logo=node.js&logoColor=white)

**A local-first browser catalogue of six finite, supervised scenes for
cats.** *Local-first* means everything runs and stays in your own browser —
there is no server storing your data.

> _Claude was used to polish and proof-read the code and documentation of this repository._

<details>
<summary>Status and limitations</summary>

Catflix is an independent experimental project exploring finite, supervised
screen encounters for cats and local observation records. Developed
independently alongside my main professional work. The source alpha is a
work in progress and a starting point for study and adaptation, rather than
a finished consumer product. Review the known browser and storage limits
before relying on saved records.

**Disclaimer.** This sensory experiment does not establish enjoyment,
preference or feline welfare. Supervise every encounter, keep the animal
free to leave, and take responsibility for the screen environment and how
you interpret observations.

</details>

[**Open the live demo →**](https://sebastianspicker.github.io/catflix/) ·
[**See the screenshot tour →**](https://sebastianspicker.github.io/catflix/demo)

## In brief

Catflix takes the shape of a streaming service and points it at a small,
hand-built watchlist made for cats. You pick a scene, confirm the room is
safe, and start a short encounter (a single timed viewing session) that
begins muted, ends on its own, and never replays itself. Everything runs in
one browser tab: no account, application server, analytics, or external
service is required for playback or local records. The website and its
bundled assets still need to load.

The project is also a working example of a few things done carefully:

- **deterministic**, frame-accurate simulation: the same inputs, including the
  numeric **seed** that starts a scene, always produce the same scene, run
  after run;
- strict, one-directional internal module boundaries, described in
  [How Catflix is built](docs/ARCHITECTURE.md) (the public repository does not
  include an automated check for them); and
- private, versioned local data with a real upgrade path between data formats.

**Status: source alpha.** No version has been tagged for release yet. If you are deciding
whether to use it: it works on the tested browser setups, but compatibility still needs
checking on your own desktop or tablet. Treat it as an early-stage project rather than a
finished product. Known problems and how to report new ones are listed in
[Known issues](docs/KNOWN_ISSUES.md).

```mermaid
flowchart LR
  Choose[Choose a scene] --> Check[Confirm the room is ready]
  Check --> Start[Start a finite, muted encounter]
  Start --> End[Stop or let it finish]
  End --> Notes[Review and optionally save local notes]
```

## The six scenes

| Scene | Length | Note |
| --- | --- | --- |
| Balcony Birds at Dusk | 1:45 | Hops, pecks and short flights |
| Koi in Slow Motion | 2:00 | Long curves, then still water |
| Paper Moth at Midnight | 1:30 | A flutter, then a still landing |
| Beetle Beneath the Fern | 1:35 | Short runs, sharp stops and a fern to hide under |
| The Red String Incident | 1:40 | Short tugs, then slack |
| The Mouse in the Skirting Board | 1:40 | Quick runs, sharp stops and a hole in the wall |

Each scene is a finite, supervised encounter, not a loop: it plays through
once and stops. For the reasoning behind that design — and why Catflix
avoids claiming cats "enjoy" any particular scene — see [Catflix product
principles](PRODUCT.md).

## A quick look

The same tour is browsable at
[`/demo`](https://sebastianspicker.github.io/catflix/demo) on the live site,
or run it locally with `npm run dev` and open `/demo`.

### 1. Browse the catalogue

![Desktop catalogue](docs/screenshots/catalogue-desktop.png)

Six finite encounters with theme, subject, and rhythm filters, a local
watchlist, and a short description of each scene.

### 2. Set the room

![Safety gate](docs/screenshots/safety-gate.png)

Playback stays locked until you tick one room check: a stable device,
protected cables, nothing sharp or breakable in reach, a clear exit, and
continuous supervision — the safety checklist described in [Catflix product
principles](PRODUCT.md#safety). The dialog also says when to stop. The check
stays ticked for later encounters on the same day, until you reload the page
or untick it.

### 3. Watch together

![Tablet scene](docs/screenshots/tablet-scene.png)

The player starts muted and keeps owner controls outside the scene itself,
with pause, stop, sound, and a low-motion setting. Scenes with a quiet
background sound have a separate switch for it, which starts off.

### 4. Take it anywhere

![Mobile catalogue](docs/screenshots/catalogue-mobile.png)

The same catalogue at a 412 × 915 **viewport** (the visible screen area a
page is laid out for, in pixels) — no separate mobile app.

## Your data stays with you

Every record Catflix keeps — your watchlist, progress, notes, observations,
and comparisons — lives only in your browser, in a local database called
**IndexedDB** (a storage system built into modern browsers). Nothing is
uploaded anywhere.

Specifically:

- Catflix uses one IndexedDB database, `catflix-local`, currently at **data
  format version 2** (also called *schema version 2*: the shape and rules
  the stored records follow). It has seven stores (categories of records):
  settings, queue, progress, notes, observations, comparisons, and
  provenance (asset origin records).
- **Import** accepts a backup file in data format version 1 or 2, after
  showing you a validated preview. Confirming the import atomically (all at
  once, or not at all) replaces every one of the seven stores. **Export**
  always writes data format version 2.
- A backup must fit in **5 MiB** (a mebibyte is about 1.05 million bytes,
  slightly larger than a megabyte) of UTF-8, human-readable JSON. Within that limit,
  each store has its own count limit: **1** settings
  record, **6** queue items, **6** progress records, **10,000 each** of
  notes, observations, and comparisons, and **100** provenance records.
- If IndexedDB can't open on your device or browser, Catflix reports
  **temporary-memory mode** (also called *degraded mode*): it keeps working
  for the current page visit only, using memory instead of durable storage.
  Import and export are disabled in that mode, so temporary data can never
  be mistaken for a saved backup.
- You can keep Catflix open in more than one tab; watchlist additions and
  removals from each tab are kept.
- Safari deletes a site's data after seven days of Safari use without a
  visit. Export a copy regularly, or add Catflix to your Home Screen.
- Damaged records are hidden and counted in **Your records**. You can download
  a recovery export and then delete them.
- Existing records that are larger than the normal limits are never
  truncated or silently dropped. **Recovery export** in **Your records**
  (**Download recovery JSON**) keeps every stored record. Download it before
  you delete anything.
- Exports can contain the free-form household notes you wrote, so treat
  exported files as private data — the same way you would treat a personal
  diary export.

## What the observations mean

Catflix records what a cat does — looking, tracking, approaching, and
pouncing — and calls that **attention**. It never records or implies
**enjoyment**, **preference** (a voluntary choice between options), a
**diagnosis**, or **welfare** (how a cat fares over time, beyond one moment). This distinction is not a
technical footnote: it is a core product rule, explained fully in [Catflix product
principles](PRODUCT.md#the-scientific-boundary).

## Run it yourself

Use the Node.js version listed in [`.nvmrc`](.nvmrc) (Node 24) and npm:

```bash
npm ci --ignore-scripts
npm run dev
```

Vite (the build tool Catflix uses) prints the local URL, usually
`127.0.0.1:4173`. The app needs no API keys or environment variables.
Research citations only reach the network if you click their external links
yourself.

**Stack:** React 19 and TypeScript, built with Vite, with a Canvas renderer
(the browser's 2D drawing surface) that lazily upgrades to **Phaser** (a
JavaScript game-rendering library, loaded only when needed) for richer scene
rendering. IndexedDB handles all local storage. There is no backend server.

## For developers

### Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the Vite dev server. |
| `npm run typecheck` | Type-check the app and the Vite configuration. |
| `npm run build` | Type-check and build the production files into `dist/`. |
| `npm run build:pages` | Build the `/catflix/` GitHub Pages artifact, including direct-link fallback files. |
| `npm run preview:pages` | Preview an existing Pages build at `127.0.0.1:4174`. |

### Project layout

| Path | Responsibility |
| --- | --- |
| `src/domain/` | Stable scene, playback, and encounter vocabulary shared across the app. |
| `src/catalogue/model/` | The six authored scenes, their provenance, validation, and derived data. |
| `src/catalogue/ui/` | Catalogue and local-data presentation. |
| `src/encounter/engine/` | The deterministic, browser-independent encounter simulation. |
| `src/encounter/runtime/` | Browser lifecycle, Canvas rendering, the optional lazy Phaser upgrade, pointer handling, and synthesized Web Audio playback. |
| `src/encounter/ui/` | Safety setup, player controls, curation, and observation forms. |
| `src/local-data/` | Versioned codecs (encode/decode logic), IndexedDB access, temporary-memory fallback, and repository operations. |
| `src/demo/` | The `/demo` screenshot tour. |
| `src/app/`, `src/App.tsx` | Workflow state and application composition. |
| `src/research/`, `src/ui/`, `src/styles/` | The research route, shared UI primitives, and styling. |
| `assets/masters/`, `public/assets/` | Source artwork and provenance records, and browser-delivery assets. |

See [How Catflix is built](docs/ARCHITECTURE.md) for dependency direction,
runtime and data flow, stable contracts, and where new code belongs.

### Continuous integration (CI)

CI builds and preserves the Pages artifact for Dependabot-authored pull
requests or manual dispatches. The `deploy` job publishes that same artifact
only after a manual dispatch on the default branch
([workflow definition](.github/workflows/ci.yml)). Security scanning remains
automatic; pushes and human-authored pull requests do not publish the app.

## Further reading

- [Catflix product principles](PRODUCT.md) — voice, curation limits, and
  safety rules.
- [How Catflix is built](docs/ARCHITECTURE.md) — module boundaries and data
  flow.
- [Contributing](CONTRIBUTING.md) — workflow and review expectations.
- [What the science says about cats and screens](docs/research/feline-perception.md)
  and the [evidence ledger](docs/research/evidence-ledger.csv) — the
  research sources behind Catflix's rules.
- [Design guide](docs/DESIGN.md) — logo, colours, type, and how the scenes
  move and sound.
- [Screenshots](docs/SCREENSHOTS.md) — the checked-in surface gallery.
- [Security policy](SECURITY.md) — how private local records and security
  reports are handled.
- The licence texts of the bundled libraries are published with the site as
  `licenses.md`.
- [Asset notice](NOTICE.md) and [visual asset provenance](assets/masters/PROVENANCE.md)
  — the boundary between the MIT-licensed code and the separately licensed
  visual assets.

## License

Catflix's software and original project documentation are available under
the [MIT License](LICENSE). The license does not grant rights in the
Catflix logo or most of the bundled pictures; [NOTICE.md](NOTICE.md) names the
exceptions.

## Glossary

- **Attention** — a cat looking at, orienting toward, tracking, or
  approaching something; not the same as enjoyment or preference.
- **CI (continuous integration)** — the automated pipeline that builds the
  app for Dependabot pull requests and on manual dispatch.
- **Degraded mode / temporary-memory mode** — a fallback where Catflix runs
  from in-page memory instead of IndexedDB, because IndexedDB could not
  open; import and export are disabled in this mode.
- **Deterministic** — producing the same output from the same input, every
  time; used here for the encounter simulation.
- **IndexedDB** — a database built into modern web browsers, used here to
  store all of Catflix's local records.
- **KiB / MiB (kibibyte / mebibyte)** — binary units of digital size:
  1 KiB = 1,024 bytes; 1 MiB ≈ 1.05 million bytes. Slightly larger than the
  more familiar "kilobyte" and "megabyte."
- **Local-first** — an app design where data is created, stored, and used
  primarily on the user's own device, not on a remote server.
- **Phaser** — a JavaScript library Catflix optionally loads to render
  scenes with richer effects than the base Canvas renderer.
- **Preference** — a voluntary choice between two or more available
  options; distinct from simply watching or attending to one thing.
- **Schema version** — the version number of the data format a stored
  record follows; Catflix's current format is version 2.
- **Seed** — a starting value that makes a deterministic simulation
  reproducible: the same seed always produces the same scene.
- **Vite** — the build tool Catflix uses for local development and
  production builds.
- **Viewport** — the visible area of a page in a browser window or device
  screen, measured in pixels.
- **Welfare** — how a cat fares over time, beyond a single moment of
  attention; positive, neutral, stressful, or physically risky.
