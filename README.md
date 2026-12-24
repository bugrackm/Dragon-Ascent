# Dragon Ascent

**An endless jumper with dragons. I love dragons, so I asked myself: why not make a game about them? And here it is!**

### [▶ Play it in your browser](https://bugrackm.github.io/Dragon-Ascent/)

Free, nothing to install, made for phones first and happy on a keyboard too.

| | | |
|:---:|:---:|:---:|
| ![Main menu with the Sky Stair at sunrise](docs/screenshots/menu.webp) | ![Zeryn climbing through the Valley with a flame trail](docs/screenshots/valley.webp) | ![Pamryn climbing through the Sunset region](docs/screenshots/sunset.webp) |
| The Sky Stair | Zeryn in the Valley | Pamryn at Sunset |
| ![Tufryn climbing under the aurora](docs/screenshots/aurora.webp) | ![Boss fight against Meander, a stone giant](docs/screenshots/warden.webp) | ![Dragon screen with four dragons and their abilities](docs/screenshots/dragons.webp) |
| Tufryn under the Aurora | Meander, the first Warden | Your dragons |

## The story

Deep in the world, the Ember slept for centuries. One night it woke and began to rise, and one by
one the dragons fell. A single egg was left at the foot of the Sky Stair, a tower built towards the
stars by lost peoples. Its hatchling is Zeryn: proud, sarcastic, and never, ever scared. The only
way is up.

## How it plays

- **Speed is height.** Your dragon jumps by itself; run faster and it leaps higher.
- **Use the walls.** Bounce off them to keep your speed.
- **Stay ahead of the Ember.** It rises from below and does not wait.
- **Chain big leaps.** Each landing two or more floors up adds a link to your Elder Chain.
- **Collect Elder Scales** to evolve your dragon and strengthen the lodestone.
- **Climb through eight regions,** from a morning valley to the edge of space and beyond.

## The dragons

Each one grows from Hatchling to Young, Adolescent and Legend. The show grows with them, and the
special power wakes at Legend.

| Dragon | Power as a Legend | How to unlock |
|---|---|---|
| **Zeryn** | Your first companion, with an opinion about everything | From the start |
| **Kayren** | Stone Scale: enemies cannot knock you back, crumbling steps last longer | Defeat Meander |
| **Pamryn** | Glide: weaker gravity while falling | Defeat Sailwing |
| **Tufryn** | Storm Dash: faster acceleration, and a quicker dash against Wardens | Defeat Thunderanvil |

## The Wardens

Pass floor 200 once and a second mode opens: free-flying boss fights against the giants that guard
the tower. Dodge, dash, breathe fire, and beat your best time.

## Items

| Item | Effect |
|---|---|
| Wing Emblem | One strong wing beat, whenever you need it |
| Fire Orb | A ring of fire that burns enemies |
| Wind Arrow | A fast sideways dash |
| Wind Rune | Lifts you upwards at once |
| Lodestone | Pulls nearby Elder Scales to you |

The first three wait in your two item slots until you use them; the last two work on pickup.

## Controls

| Action | Phone | Keyboard |
|---|---|---|
| Steer | Hold the left or right half of the screen | ← → or A / D |
| First jump | Flick up | Space, ↑ or W |
| Select item slot | Tap a numbered slot | 1 / 2 (number row or numpad) |
| Use selected item | Flick up | Space, ↑ or W |
| Dash (dash selected) | Swipe left or right | Space, ↑ or W |
| Pause | Pause button | Esc or P |

Boss mode:

| Action | Phone | Keyboard |
|---|---|---|
| Fly | Joystick under your left thumb, or drag anywhere (choose in Settings) | ← → ↑ ↓ or W A S D |
| Dash | Tap the right side; with drag, swipe sideways fast | Shift |
| Fire | Automatic | Automatic |

## Under the hood

Plain JavaScript and Canvas 2D: no engine, no dependencies, no build step. Every sound effect and all
of the music are synthesised live with Web Audio. The game speaks English and Turkish.

## Run it locally

```bash
python3 tools/serve.py
```

Then open `http://localhost:8642/` (or your computer's LAN address on a phone).
The game uses Turkish when the browser's first preferred language starts with `tr`,
and English otherwise; the language can also be changed in Settings.

Useful URL flags while developing:

| Flag | Effect |
|---|---|
| `?dil=tr`, `?dil=en` | Language |
| `?sifirla=1` | Clear the saved progress (first launch again) |
| `?giris=1` | Play the intro |
| `?egitim=1` | Play the tutorial |
| `?evre=0` … `?evre=3` | Dragon stage: hatchling, young, adolescent, legend |
| `?soy=zeryn`, `orhun`, `sema`, `bora` | Dragon: Zeryn, Kayren, Pamryn, Tufryn |
| `?bekci=meander`, `sailwing`, `thunderanvil` | Start a Warden fight |
| `?bolge=N` | Start in region N |
| `?debug=1` | Debug panel; on death, download the last seconds as JSON |

## Sound tools

- `sound-lab.html` plays every sound effect and its candidates, lets you choose which
  candidate the game uses, and previews the music for each region and Warden.
- `tools/audio-levels.html` measures the loudness of every sound and music arrangement.

## Tests

```bash
npm test
```

## License

[MIT](LICENSE). The fonts are under the SIL Open Font License, see `assets/fonts/`.
