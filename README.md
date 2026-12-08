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

## Controls

| Action | Phone | Keyboard |
|---|---|---|
| Steer | Hold the left or right half of the screen | ← → or A / D |
| Use item | Flick up, or the item button | Space, ↑ or W |
| Dash (dash item) | Swipe left or right | Space, ↑ or W |

## Tests

```bash
npm test
```

## License

MIT
