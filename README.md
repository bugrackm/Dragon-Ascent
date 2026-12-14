# Dragon Ascent

A fast vertical climber for the phone browser. Steer a small dragon up an endless
tower: speed turns into higher jumps, walls bounce you back, and a rising fire
line keeps you moving. The sky changes as you climb, from a morning valley to the
edge of space.

Built with plain JavaScript and Canvas 2D, no engine and no build step. Sounds are
synthesised live with Web Audio.

## Play locally

```bash
python3 tools/serve.py
```

Then open `http://localhost:8642/` (or your computer's LAN address on a phone).
Use `?dil=tr` for Turkish or `?dil=en` for English. By default, the game uses
Turkish when the browser's first preferred language starts with `tr`, and English otherwise.

## Controls

| Action | Phone | Keyboard |
|---|---|---|
| Steer | Hold the left or right half of the screen | ← → or A / D |
| Select item slot | Tap a numbered slot | 1 / 2 (number row or numpad) |
| Use selected item | Flick up | Space, ↑ or W |
| Dash (dash selected) | Swipe left or right | Space, ↑ or W |

## Tests

```bash
npm test
```

## License

MIT
