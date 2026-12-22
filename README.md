# psx-style-anime-fighting-game

**Concrete Kings**: a gritty, low-poly, PS1-style 3D anime street fighter with a graffiti and hip-hop look. It builds to one self-contained HTML file using Three.js, procedural low-poly models, nearest-neighbor canvas textures and Web Audio synthesized music and sound effects. There are no image or audio assets.

## Features

- 15 fighters plus a boss, each with their own fighting style, specials, Super Art, cinematic Ultimate, theme music, home stage and arcade ending
- Arcade endings play out in three acts once the Black Sun falls: the champion over the fallen boss, a scene back on their home stage, and an end card with their closing line
- Parry and red parry, chain combos, throws, projectiles, EX moves, damage states and clothing tears
- An animated, skippable intro (name cards and logo slam with its own track) that also replays as an attract loop on the title screen
- Classic or Modern (one-button specials) controls
- Online play: host a match and share its 4-letter code or an invite link, join one, or quick match. Fights stay in sync with delay-based lockstep netcode
- A 10-level Arcade ladder with a secret level, Survival, Time Attack, Team Battle, Versus (CPU or 2 players on one keyboard), Training, and Create-a-Fighter, which covers body, skin tone, face shape, eyes, brows, mouth, hair, outfit, colorways, moves and combo routes
- 19 procedural stages, from a rail yard and a rooftop to a moonlit shrine festival, a Seoul karaoke strip, a dirt sumo ring under Tokyo's train tracks and an Accra block party, each with its own music

## Build

Requires Node.js (for npm) and Python 3.

```bash
npm install
```

```bash
npm run build
```

This writes `dist/index.html`. Open it in a browser to play.

## Play online in any browser

Online play works in any up-to-date browser (Chrome, Edge, Firefox, Safari). Players' browsers connect straight to each other (WebRTC). Public WebTorrent trackers only introduce them, so there is no game server to run. Each player can see the other's IP address, as in most peer-to-peer games. Some school, work or firewalled networks block the trackers or direct connections.

The `Web version` workflow builds the game and puts it on GitHub Pages at https://lenmorrow-tech.github.io/psx-style-anime-fighting-game/. It needs Pages turned on once: go to **Settings > Pages** and set **Source** to **GitHub Actions**, then run the workflow again (Actions tab). Until then it only builds.

You can also send someone the built `dist/index.html`. It plays online from the file too, but invite links need the web address.

Inside the game's claude.ai page, online play goes through the page's shared room instead. It only reaches people who are signed in and can open that page, and they can't see players on the web version.

## Layout

| Path | What it is |
| --- | --- |
| `src/*.js` | Game source, concatenated in filename order |
| `src/template.html` | Page shell the build fills in |
| `tools/build.py` | Build script. Pass a harness file to write `dist/debug.html` instead |
| `.github/workflows/pages.yml` | Builds the game and deploys it to GitHub Pages |
| `tools/*.js` | Debug harnesses and Playwright screenshot or scripted-play tools used for testing |

## Third-party

[three.js](https://threejs.org/) r159 (MIT license) is installed from npm and inlined into the built file.
