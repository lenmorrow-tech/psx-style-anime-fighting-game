# psx-style-anime-fighting-game

**Concrete Kings**: a gritty, low-poly, PS1-style 3D anime street fighter with a graffiti and hip-hop look. It builds to one self-contained HTML file using Three.js, procedural low-poly models, nearest-neighbor canvas textures and Web Audio synthesized music and sound effects. There are no image or audio assets.

## Features

- 21 fighters plus three bosses, each with their own fighting style, specials, Super Art, cinematic Ultimate, theme music, home stage and arcade ending
- Bosses: VANTA, the Black Sun, waits at the top of the Arcade ladder. MAGNA, the Architect, is the hidden true final boss: the property tycoon who owns every building the underground fights in. Clear Arcade without a continue and she comes to collect on the 88th floor of her unfinished tower, with concrete pillars, rebar lances, a wrecking ball and the Demolition Order Ultimate. Beat her for the true ending. ZORAKU, the Abyss, is the last secret: a horned demon wreathed in blue-black flame who has lived under Magna Tower since before the tower. Beat Magna without a continue and the floor gives way. He waits at the bottom with his Drowned Fist style, soul lanterns, abyss geysers and The Abyss Calls Ultimate. Beat him for the last ending. All three bosses are playable in Versus and Training
- Arcade endings play out in three acts once the Black Sun falls: the champion over the fallen boss, a scene back on their home stage, and an end card with their closing line
- Parry and red parry, chain combos, throws, projectiles, EX moves, damage states and clothing tears
- Taunts: every fighter has four taunts (hold neutral, forward, back or down while taunting) and their own lines in a speech bubble (HP+HK, `T`, Numpad `.` or the gamepad's Select / View button). A taunting fighter takes counter hits, but a finished taunt builds a little meter. CPU fighters taunt too
- A cinematic, skippable intro cut to its own track: a night descent over Magna Tower, eight fighters each striking on the beat on their home stages, the bosses, Zoraku climbing out of the floor, and the logo smashed into concrete. It also replays as an attract loop on the title screen
- Classic or Modern (one-button specials) controls
- Online play: host a match and share its 4-letter code or an invite link, join one, or quick match. Fights stay in sync with delay-based lockstep netcode
- A 10-level Arcade ladder with a secret level, Survival, Time Attack, Team Battle, Versus (CPU or 2 players on one keyboard), Training, and Create-a-Fighter, which covers body, skin tone, face shape, eyes, brows, mouth, hair, outfit, colorways, moves and combo routes
- 27 procedural stages, from a rail yard and a rooftop to a moonlit shrine festival, a Seoul karaoke strip, a monsoon night market on a Jakarta canal, the fishing nets of Fort Kochi at sunset and the drowned shrine under Magna Tower, each with its own music

## Build

Requires Node.js (for npm) and Python 3.

```bash
npm install
```

```bash
npm run build
```

This writes `dist/index.html`. Open it in a browser to play.

```bash
npm run package
```

This also writes `dist/concrete-kings-web.zip`, with `index.html` at its root, for game sites (see below).

## Play online in any browser

Online play works in any up-to-date browser (Chrome, Edge, Firefox, Safari). Players' browsers connect straight to each other (WebRTC). Public WebTorrent trackers only introduce them, so there is no game server to run. Each player can see the other's IP address, as in most peer-to-peer games. Some school, work or firewalled networks block the trackers or direct connections.

The `Web version` workflow builds the game and puts it on GitHub Pages at https://lenmorrow-tech.github.io/psx-style-anime-fighting-game/. It needs Pages turned on once: go to **Settings > Pages** and set **Source** to **GitHub Actions**, then run the workflow again (Actions tab). Until then it only builds.

You can also send someone the built `dist/index.html`. It plays online from the file too, but invite links need the web address.

### Put it on itch.io or another game site

The game is one HTML file, so any site that hosts HTML games can run it, online play included. Every run of the `Web version` workflow keeps a **concrete-kings-web** download at the bottom of the run page (Actions tab): a zip with `index.html` at its root. `npm run package` makes the same zip locally.

On itch.io:

1. Create a new project and set **Kind of project** to **HTML**.
2. Upload the zip and tick **This file will be played in the browser**.
3. Under **Embed options**, set the viewport to 960 × 540 (any 16:9 size works) and tick **Fullscreen button**.
4. Save, and set the project's visibility to public when you're ready.

Newgrounds, Game Jolt and Netlify Drop take the same zip. Players on the game page find each other in the online lobby. An invite link copied there opens the game on its own (on itch.io, at an `itch.zone` address) and still joins the match. If the site blocks the clipboard, the game shows the link in a box to copy by hand.

Inside the game's claude.ai page, online play goes through the page's shared room instead. It only reaches people who are signed in and can open that page, and they can't see players on the web version.

## Layout

| Path | What it is |
| --- | --- |
| `src/*.js` | Game source, concatenated in filename order |
| `src/template.html` | Page shell the build fills in |
| `tools/build.py` | Build script. Pass a harness file to write `dist/debug.html` instead |
| `tools/package.py` | Zips `dist/index.html` for game sites (`npm run package`) |
| `.github/workflows/pages.yml` | Builds the game, keeps the game-site zip as a download, and deploys to GitHub Pages |
| `tools/*.js` | Debug harnesses and Playwright screenshot or scripted-play tools used for testing |

## Third-party

[three.js](https://threejs.org/) r159 (MIT license) is installed from npm and inlined into the built file.
