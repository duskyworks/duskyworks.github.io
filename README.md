# duskyworks.github.io

A pixel-art side-scroller portfolio for GitHub Pages. Walk with **A/D** or the arrow keys and inspect nearby stations with **E** or **Space**. Touch controls appear on small screens and touch devices.

## Preview locally

```sh
python -m http.server 8000
```

Open [the alley](http://localhost:8000/) or [the white-screen entrance](http://localhost:8000/#light). GitHub Pages can serve the repository root directly.

## Regenerate the sprites

```sh
python -m pip install Pillow
python scripts/slice_sprites.py
```

The slicer reads `refs/sprites_ref.png` and writes eleven transparent PNGs to `sprites/`, including the boy's idle pose and four animated walk poses.
