# Emoji Pong

Pong, but with emojis.

## Run

Just open `index.html` in a browser.

If you prefer a tiny local server (avoids some browser file restrictions):

```bash
cd /Users/home/clawd/emoji-pong
python3 -m http.server 8080
```

Then visit: http://localhost:8080

## Controls

- **W/S** or **↑/↓** — move your paddle
- **Mouse / touch** — drag on the canvas to move your paddle
- **Space** — serve / pause
- **R** — reset match

## Notes

- No network calls.
- Uses Canvas `fillText` to render emoji paddles + ball.
- Simple AI opponent with difficulty settings.
