# Sky Wish 2027

An interactive New Year 2027 night-sky web experience featuring floating lanterns, optical SVG water refraction, ambient starfield canvas animations, and time-aware greetings.

## Features
- **Interactive Lantern Canvas (`app.js`)**: Animated sky canvas with floating lanterns, starfield particles, and smooth transitions.
- **Time-Aware Welcome Experience**: Dynamic greeting overlay (`index.html`) with responsive typography and background scenes.
- **Zero-Build Static Hosting**: Runs directly in any modern browser or on GitHub Pages with no bundler required.

## Local Usage
Serve the directory with any static HTTP server:

```bash
python -m http.server 8000
```

Then open `http://localhost:8000` in your browser.

## Integrity & Security
Verify repository file integrity and the Merkle root SHA-256 fingerprint:

```bash
python scripts/verify_fingerprint.py --verify
```

See [SECURITY.md](SECURITY.md) for vulnerability disclosure guidelines.

## License
MIT License — see [LICENSE](LICENSE).
