# Dragon Ascent

A fast vertical climber for the phone browser. Zeryn, a proud young dragon who talks
back, climbs the Sky Stair while the Ember rises below: speed turns into higher jumps,
walls bounce you back, and every region of the tower was built by a different lost
people, from a morning valley to the edge of space and beyond.

Collect Elder Scales to evolve Zeryn from hatchling to legend and to strengthen the
lodestone. Pass floor 200 and the Wardens wait in a flying boss mode.

The game plays in Turkish and English. It is built with plain JavaScript and Canvas
2D, with no engine and no build step. All sound effects and the music are synthesised
live with Web Audio.

## Play locally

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
| `?bekci=meander`, `sailwing`, `thunderanvil` | Start a Warden fight |
| `?bolge=N` | Start in region N |
| `?debug=1` | Debug panel; on death, download the last seconds as JSON |

## Controls

| Action | Phone | Keyboard |
|---|---|---|
| Steer | Hold the left or right half of the screen | ← → or A / D |
| Select item slot | Tap a numbered slot | 1 / 2 (number row or numpad) |
| Use selected item | Flick up | Space, ↑ or W |
| Dash (dash selected) | Swipe left or right | Space, ↑ or W |
| Pause | Pause button | Esc or P |

Boss mode:

| Action | Phone | Keyboard |
|---|---|---|
| Fly | Drag anywhere (the dragon moves with your finger) | ← → ↑ ↓ or W A S D |
| Dash | Swipe sideways fast | Shift |
| Fire | Automatic | Automatic |

## Sound tools

- `sound-lab.html` plays every sound effect and its candidates, lets you choose which
  candidate the game uses, and previews the music for each region and Warden.
- `tools/audio-levels.html` measures the loudness of every sound and music arrangement.

## Tests

```bash
npm test
```

## License

MIT
