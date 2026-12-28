# Flash Songs

Hum, whistle or sing a tune and get a full song built around your melody. Everything runs in the browser; recordings are never uploaded.

[Try it](https://pablomartinezpancorbo.github.io/flash-songs/) or read [how it was made](https://pablomartinezpancorbo.github.io/flash-songs/making/).

- `listen.js` finds the notes, tempo, key and chords (`worker.js` runs it in the background)
- `melody.js` reshapes a tune with habits that well-loved melodies share
- `voice.js` cleans the recording and sings it again in tune, with steady volume, slides and vibrato
- `styles.js` lists every instrument, drum pattern and genre; add a genre by adding one entry, then run `node check.js`
- `kit.js` says where each recorded note sits in `sounds/`
- `band.js` plays every layer, mixes and masters
- `tour.js` shows people around on their first song
- `app.js` runs the screens and saves songs in the browser

To publish: Settings > Pages > Deploy from a branch > `main`, `/ (root)`. To run locally: `python3 -m http.server`, then open http://localhost:8000.

## Credits

- [SwiftF0](https://github.com/lars76/swift-f0) pitch detection, MIT (`licenses/swift-f0.txt`)
- [uzu-drumkit](https://github.com/tidalcycles/uzu-drumkit), public domain
- [tonejs-instruments](https://github.com/nbrosowsky/tonejs-instruments), MIT (`licenses/tonejs-instruments.txt`); recordings by VSCO 2, Karoryfer and the University of Iowa
- [VCSL](https://github.com/sgossner/VCSL) and [Virtuosity Drums](https://github.com/sfzinstruments/virtuosity_drums), CC0
- FluidR3 GM by Frank Wen, via [midi-js-soundfonts](https://github.com/gleitz/midi-js-soundfonts), [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/): 30 instruments and the taiko, trimmed, levelled and re-encoded
- [lamejs](https://github.com/zhuker/lamejs), LGPL (`licenses/lamejs.txt`)
