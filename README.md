# Flash Songs

Hum, whistle or sing a tune and get a full song built around your melody. Everything runs in the browser; recordings are never uploaded.

- `listen.js` finds the notes, tempo, key and chords
- `band.js` retunes the voice, plays the band, mixes and masters
- `worker.js` runs the listening step in the background
- `app.js` runs the screens and saves songs in the browser

To publish: Settings > Pages > Deploy from a branch > `main`, `/ (root)`. To run locally: `python3 -m http.server`, then open http://localhost:8000.

## Credits

- [SwiftF0](https://github.com/lars76/swift-f0) pitch detection, MIT (`licenses/swift-f0.txt`)
- [uzu-drumkit](https://github.com/tidalcycles/uzu-drumkit), public domain
- [tonejs-instruments](https://github.com/nbrosowsky/tonejs-instruments), MIT (`licenses/tonejs-instruments.txt`); recordings by VSCO 2, Karoryfer and the University of Iowa
- [lamejs](https://github.com/zhuker/lamejs), LGPL (`licenses/lamejs.txt`)
