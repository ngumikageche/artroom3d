# Kizazi: virtual art studio

A 3D studio people walk around in the browser. Each painting on the walls opens
its collection, and the Colour Journal holds short reads on mixing and choosing
colour.

This first version is the clickable preview: the room, the paintings and the
journal are built in. The RegEx integration (artworks, collections and journal
from the shop's catalogue, sign-in, cart and checkout) follows in its own pull
request.

```bash
npm install
npm run dev        # http://localhost:5190
npm run build
```

- Drag to look around, tap the floor to walk, tap a painting to open it.
- `src/Room.jsx` builds the room, `src/art.js` places the paintings,
  `src/posts.js` holds the journal, `src/App.jsx` the camera and the pages.
- The paintings, window and rug in `public/art/` are stand-ins drawn by
  `scripts/make-placeholders.py`; the shop's own artworks replace them.

Built with React, Three.js, React Three Fiber and drei.
