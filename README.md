# BotC Storyteller Companion

An unofficial, single-device web app for the Storyteller (game master) of
**Blood on the Clocktower**. Runs fully offline as a PWA. No accounts, no
networking, no server.

## Features

- **Grimoire** — seat players, drag-and-drop to reorder, assign roles
  (manually or randomized per the correct team composition), track life/death,
  ghost votes, and reminder tokens. A hide/show toggle blanks roles for
  screen-sharing. Once the game runs, a player who gets another character
  keeps their alignment (a good player made the Demon is a good Demon) until
  you change it. A strip under the header says when the game may be over (no
  Demon alive, two players left) or about to be decided (Scarlet Woman, Mayor).
- **Script** — import a custom script JSON or pick a bundled base script
  (Trouble Brewing, Sects & Violets, Bad Moon Rising). Character ids are read
  whatever their case and separators (`fortune_teller`, `pit-hag`). The jinxes between the
  script's characters are listed under them, and in **Tools → Setup**, with
  the pairs that are both in play first.
- **Night** — step-by-step first-night / other-night order built from the
  script and current players, with per-role reminder text and quick-access
  info sheets for roles that need one. The place in the night is kept step by
  step: a character that changes during the night does not move it.
- **Day** — nominations, vote tracking (with ghost votes), and execution
  threshold/resolution.
- **Library** — create custom homebrew roles, edit official role text,
  import community translations, and manage reusable player-info templates.
- **Tools** — player info sheets/statements, demon bluffs, setup composition
  helper, icon source config, and game-state export/import/reset.
- **Log** — chronological event log with manual annotations, exportable as
  plain text.
- **Presentation mode** — fullscreen overlay for showing info to a player.

---

## Quick start

```bash
npm install
npm run dev        # dev server at http://localhost:5173
npm run build      # production build → dist/
npm run preview    # serve the dist build locally
npm test           # run unit tests
```

## Install as PWA

After `npm run build`:

1. Serve the `dist/` folder via any static host (or `npm run preview`).
2. Open the URL in Chrome/Edge on desktop or Safari on iOS/iPadOS.
3. **Desktop Chrome/Edge:** click the install icon in the address bar.
   **iOS Safari:** Share → Add to Home Screen.

The service worker pre-caches all assets. Once installed, the app works with
no network connection.

## Docker

Build the image locally with the bundled `docker-compose.yml` (serves on port `32768`):

```bash
docker compose up -d
# open http://localhost:32768
```

Or build and run manually:

```bash
docker build -t botc-storyteller .
docker run -p 8080:80 botc-storyteller
# open http://localhost:8080
```

---

## Importing a script

1. Go to the **Script** tab.
2. Click **Import JSON…** or drop a `.json` file anywhere on the panel.
3. Alternatively, pick one of the three built-in scripts (Trouble Brewing,
   Sects & Violets, Bad Moon Rising).

Imported scripts are saved automatically and appear in the **Saved** row, ready
to reload in a later session. Re-importing a script whose name you already have
replaces that entry instead of duplicating it; a script with no `_meta` name is
saved under its filename. The **×** on a saved script removes it (with a
confirmation) — it does not unload the script currently in play.

### Scripts folder

Drop script `.json` files into the scripts folder on the machine running the app.
`docker-compose.yml` mounts it read-only into the container (and `npm run dev`
serves the project's `scripts/` folder too). Every script in it appears as a
one-click button in the Script Manager (**Bundled** row) on every device, the
next time the app is loaded — no rebuild or restart needed. A script without a
`_meta` name is shown under its filename; files that aren't valid scripts are
skipped.

The host folder is set by the `SCRIPTS_DIR` environment variable, defaulting to
`./scripts` next to `docker-compose.yml`:

- **docker compose**: put `SCRIPTS_DIR=/srv/botc/scripts` in a `.env` file next to
  `docker-compose.yml`, or export it before `docker compose up -d`.
- **Portainer** (stack): add `SCRIPTS_DIR` under *Environment variables* in the
  stack editor. Use an absolute path — a relative one is resolved inside
  Portainer's own data folder, not your project.

The folder must exist on the host; Docker creates an empty one (owned by root)
if it doesn't. With a plain `docker run`, mount it yourself:
`-v /srv/botc/scripts:/data/scripts:ro`.

Scripts can also be baked into the build: put them in `public/scripts/` and list
them in `public/scripts/index.json` (`["my_script.json"]`).

Script JSON must follow the [BotC Script Tool schema][schema]:

- An array where the first element may be a `_meta` object.
- Official characters as bare strings (`"washerwoman"`) or `{ "id": "..." }`.
- Homebrew characters as full objects matching the `roles.json` shape. Their
  `jinxes` may follow the schema (`[{ "id": "...", "reason": "..." }]`).

A saved script, and the game in progress, keep a copy of their characters.
Copies of official characters follow `roles.json` when the app is updated;
homebrew characters and entries that rewrite an official one are left as
imported.

A field of the wrong type (`"reminders": "a"`) is left out, with a warning; of
several images, the first one is shown. If a screen still cannot open, it says so
and offers to take the script out: players and their characters stay.

[schema]: https://github.com/ThePandemoniumInstitute/botc-release/blob/main/script-schema.json

## Importing a translation

1. Go to the **Library** tab.
2. Click **Import translation…** and select a `.json` file.
3. The language switcher (row of buttons) will show the new locale.
4. Click it to apply — all role text in the Grimoire, night runner, and
   pickers updates immediately.

### Translation file format

```jsonc
{
  "locale": "fr",
  "name": "Français",
  "roles": {
    "washerwoman": {
      "name": "Lavandière",
      "ability": "Tu sais qu'une personne parmi deux est un Villageois précis.",
      "reminders": ["Villageois", "Faux"],
      "firstNightReminder": "...",
      "otherNightReminder": ""
    }
    // add more role ids...
  }
}
```

Partial translations are fine — any missing field falls back to English per-field.
The importer also accepts the alternative flat-array shape
`[ { "id": "...", "name": "...", ... }, ... ]`.

A text you correct with **Edit** is kept apart from the translation it corrects, so
the app can update its own translations without undoing yours; **Reset to original**
drops the correction. Importing a file for a language already there works the same
way: what differs counts as a correction. **Export** writes both into one file.

## Creating custom roles

1. Go to the **Library** tab and click **+ New custom role**.
2. Fill in the form. The **ID** must be unique lowercase slug (letters, digits,
   underscores).
3. Save. The role appears in the library and in the character picker.
4. Click **Export custom roles** to get a JSON file importable into other BotC
   tools (standard custom-script character shape).

## Character icons

Icons are loaded at runtime and cached by the service worker, so every icon
seen once stays available offline. **Tools → Config** offers three sources:

- **Official** (default) — the art The Pandemonium Institute hosts for
  community tools at [release.botc.app/resources](https://release.botc.app/resources/),
  resolved as `<edition>/<role_id>_g.webp` / `_e.webp` (good / evil variant,
  following the player's current alignment) or `<edition>/<role_id>.webp` for
  unaligned characters.
- **Alternate art** — the playtest art collection from
  [tomozbot/botc-icons](https://github.com/tomozbot/botc-icons).
- **Custom URL** — your own folder, resolved as `<base_url><role_id>.png`,
  e.g. `http://localhost:8080/icons/` → `http://localhost:8080/icons/imp.png`.

If an icon fails to load, the other sources are tried, then a team-coloured
badge with the character's initials is shown instead.

## Game state & log export

**Tools → Config** also has:

- **Export/Import game** — save the full game state (players, roles,
  nominations, log, etc.) as JSON, or load it back in.
- **New game (keep players & script)** — resets roles, tokens, and notes but
  keeps the current seating and script.
- **New game (full reset)** — clears everything.

The **Log** tab lets you export the event log as a plain-text file.

---

## Data & licensing

`roles.json` started as a copy of [bra1n/townsquare](https://github.com/bra1n/townsquare)
(MIT licence; night-reminder text by Ben Finney). It lists the 181 characters of
the official data in
[botc-release](https://github.com/ThePandemoniumInstitute/botc-release/tree/main/resources/data),
last compared on 2026-12-21:

- names, teams, editions, abilities, setup flags and reminder tokens are those
  of the official [roles.json](https://release.botc.app/resources/data/roles.json)
  (a token the box holds several times is listed once);
- `jinxes` are those of the official `jinxes.json`, each pair on one of its two
  characters;
- `firstNight` / `otherNight` are each character's position in the official
  `nightsheet.json` (Dusk is 0; Minion info, Demon info and Dawn keep their own
  slots);
- the night-reminder text is townsquare's, except where townsquare lacks the
  character (the 27 newer Carousel ones: Steward, Knight, Kazali, Lord of
  Typhon…) or describes an older ability (Acrobat, Alchemist, Balloonist, King,
  Lil' Monsta, Lunatic, Lycanthrope, Magician, Marionette, Riot): those use the
  official text, without the official app's `:reminder:` placeholders.

The official French translation (`fr-off`) takes its names and abilities from the
[French wiki](https://bambipotato.github.io/botc-fr-bambi/); the French reminder
and night text of both bundled translations is a house translation.

*Blood on the Clocktower*, its characters, and artwork are © Steven Medway /
The Pandemonium Institute. This is an unofficial personal tool; no artwork is
bundled — icons are loaded from the sources above under the
[Community Created Content Policy](https://bloodontheclocktower.com/pages/community-created-content-policy).
