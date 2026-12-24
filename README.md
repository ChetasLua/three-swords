# Three Swords

A 29-second fight between three swords, drawn live in three.js. The swords, fire, lightning, rain, lake, trees, sky, moon and soundtrack are all made by the code in this repository when the page opens. There are no model, image, font or audio files.

There are no people in it either, so the swords do the acting. The katana is calm, the blue blade is cocky and then scared, and the greatsword just arrives.

## Play it

Download [`dist/three-swords.html`](dist/three-swords.html) and open it in a desktop browser with WebGL2. Click or press Space for sound, F for full screen. The page lowers its resolution until your GPU keeps up with 24 frames a second.

To build it yourself you need Node 22 or newer:

```bash
npm ci
```

```bash
npm run build
```

## Render the film

This also needs Google Chrome and ffmpeg. Set `CHROME=` or `FFMPEG=` if they live somewhere unusual.

```bash
npm run film
```

That draws all 696 frames at 3840x2160 and writes `render/three-swords.mp4`. An interrupted render continues where it stopped. A quick small one, 1280x720 with 8 exposures:

```bash
sh tools/render.sh 1280x720 8
```

Outside macOS, set `ANGLE` to the backend Chrome should use: `d3d11` on Windows, `gl-egl` on a headless Linux box with an NVIDIA card. If Chrome has no hardware H.264 encoder there, `tools/frames.mjs` saves every frame as a near-lossless JPEG stream that ffmpeg can encode. The 4K film took about 35 minutes that way on one free Colab T4, with two Chromes side by side.

## How it gets a camera look

- **Exposures.** Each frame is 32 to 256 pictures added together, every one at its own instant inside the shutter and its own point on the lens. Motion blur and focus blur both come out of that sum.
- **Steel.** Physically based, lit by one sun or moon with shadows and one line of light per blade. The metal mirrors a small film set of light strips and black flags.
- **Fire.** A fluid simulation runs at start-up and becomes a looping flame. Licks of it sit on the blades. A fast swing leaves one continuous sheet of fire along the path the blade really took.
- **Sky.** Clouds and mountains are ray-marched once at start-up, together with a cratered moon that can be cut into three pieces.
- **Water.** Reflections, 44 travelling waves, rain rings, and sun glints that break up on the ripples.
- **Rain and sparks.** Streaks drawn through the camera as it was at the start and at the end of the shutter.
- **Contact.** `src/acting.js` works out each sword's pose from the point where the blades have to touch, so hits land.

The film is a function of time. Ask for second 16.7 and you get the same picture every time.

## The story

| Second | What happens | Feeling |
|---|---|---|
| 0 | The katana waits under the moon. A petal lands on its edge and falls in two | calm |
| 2 | The blue blade drops in, twirls, points, flicks its tip twice: come on | cocky |
| 4 | Three attacks. The katana leans, turns sideways, parries, then raps it on the head | embarrassed |
| 6 | Both look up. The greatsword falls and the sun goes dark | awe |
| 9 | The blue blade shakes and backs away, then lights up and charges anyway | fear, then courage |
| 12 | One swing breaks it. It tries to stand and cannot | pain |
| 14.5 | The killing blow. The katana takes it, and its steel starts to crack | sacrifice |
| 17 | Two heartbeats, and the blue blade burns again | resolve |
| 18.5 | Three portraits | aura |
| 20.5 | Seven clashes in front of the moon, one last crossing, silence | rivalry |
| 24 | None of them is cut. The moon is | wonder |
| 25.6 | The greatsword bows, the katana nods, the blue blade hops over and leans | respect |

## What is where

| File | What it does |
|---|---|
| `src/film.js` | shots, lenses, light and colour for every second |
| `src/acting.js` | poses, contacts, hits |
| `src/engine.js` | the camera: exposures, lens, shadows, mirror, fog, film grade |
| `src/swords.js` `build.js` `runes.js` | the three swords and the solid-modelling helpers behind them |
| `src/glsl.js` | noise, light and steel |
| `src/fx.js` | fire sheets, flames, sparks, rain, spray, lightning |
| `src/sim.js` | the fluid simulation |
| `src/sky.js` | clouds, mountains, moon |
| `src/world.js` | lake, trees, petals, the graveyard of old swords |
| `src/score.js` | the soundtrack, synthesised sample by sample |
| `src/main.js` | the player, and the `__frameA(t, exposures, width, height)` entry point the renderer calls |
| `tools/every.py` | puts every frame on numbered sheets. Looking at all 696 found the faults that spot checks missed |

## Credits

- The spark was [a turntable katana by @dottermon](https://x.com/dottermon/status/2135845038697435379).
- The swords are modelled point by point from three sword paintings.
- [three.js](https://threejs.org) r180 is included in `vendor/` under its own MIT licence.
- Made by [@chetaslua](https://x.com/chetaslua) with Claude Code.

MIT licence.
