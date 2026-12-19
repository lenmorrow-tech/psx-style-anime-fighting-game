# psx-style-anime-fighting-game

**Concrete Kings**: a gritty, low-poly, PS1-style 3D anime street fighter with a graffiti and hip-hop look. It builds to one self-contained HTML file using Three.js, procedural low-poly models, nearest-neighbor canvas textures and Web Audio synthesized music and sound effects. There are no image or audio assets.

## Features

- 15 fighters plus a boss, each with their own fighting style, specials, Super Art, cinematic Ultimate, theme music, home stage and arcade ending
- Arcade endings play out in three acts once the Black Sun falls: the champion over the fallen boss, a scene back on their home stage, and an end card with their closing line
- Parry and red parry, chain combos, throws, projectiles, EX moves, damage states and clothing tears
- An animated, skippable intro (name cards and logo slam with its own track) that also replays as an attract loop on the title screen
- Classic or Modern (one-button specials) controls
- Arcade, Versus (CPU or 2 players on one keyboard), Training, and Create-a-Fighter, which covers body, skin tone, face shape, eyes, brows, mouth, hair, outfit, colorways, moves and combo routes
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

## Layout

| Path | What it is |
| --- | --- |
| `src/*.js` | Game source, concatenated in filename order |
| `src/template.html` | Page shell the build fills in |
| `tools/build.py` | Build script. Pass a harness file to write `dist/debug.html` instead |
| `tools/*.js` | Debug harnesses and Playwright screenshot or scripted-play tools used for testing |

## Third-party

[three.js](https://threejs.org/) r159 (MIT license) is installed from npm and inlined into the built file.
