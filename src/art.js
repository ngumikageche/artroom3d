// Slots for the paintings, placed where each hung in the reference photo of the studio (kept out of this repo).
// shortcut: titles, categories and the art itself are placeholders until the client's real works arrive.
export const S = 0.0085 // metres per photo pixel on the back wall
export const WALL_Z = -3.5

export const CATEGORIES = ['Portraits', 'Abstract', 'Colour studies', 'Works on paper']

const RAW = [
  ['face', 'Orange Head', 'Portraits', [312, 139, 428, 238]],
  ['portrait', 'The Reader', 'Portraits', [438, 226, 559, 326]],
  ['storm', 'Storm Front', 'Abstract', [216, 228, 299, 322]],
  ['vessel', 'Blue Vessel', 'Abstract', [104, 331, 234, 458]],
  ['bloom', 'Bloom', 'Colour studies', [312, 244, 414, 328]],
  ['moss', 'Moss', 'Colour studies', [137, 267, 194, 322]],
  ['sun', 'Red Sun', 'Colour studies', [518, 456, 632, 578]],
  ['peach', 'Peach Knot', 'Works on paper', [106, 486, 167, 562]],
  ['tide', 'Tide', 'Works on paper', [178, 481, 235, 563]],
  ['mandala', 'Mandala', 'Works on paper', [540, 338, 642, 443]],
]

export const ART = RAW.map(([id, title, category, [x0, y0, x1, y1]]) => ({
  id,
  title,
  category,
  src: `/art/${id}.jpg`,
  w: (x1 - x0) * S,
  h: (y1 - y0) * S,
  pos: [((x0 + x1) / 2 - 375) * S, 0.85 + (600 - (y0 + y1) / 2) * S, WALL_Z + 0.06],
}))

// The Colour Journal board on the left wall above the long desk: opens the journal, not a category.
export const JOURNAL_BOARD = {
  id: 'journal',
  title: 'Colour Journal',
  category: 'tap to read',
  src: '/art/colour-wheel.jpg',
  w: 0.9,
  h: 1.09,
  pos: [-2.94, 1.85, -1.4],
  rot: [0, Math.PI / 2, 0],
}
