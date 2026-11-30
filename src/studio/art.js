// Where the works hang: slots placed where each painting hung in the reference photo of the studio.
// A slot is the most room a work may take; the work keeps its own proportions inside it.
export const S = 0.0085 // metres per photo pixel on the back wall
export const WALL_Z = -3.5

// [x0, y0, x1, y1] in the 736 x 1104 reference photo, largest first so the first works get the best walls.
const RAW = [
  [104, 331, 234, 458],
  [518, 456, 632, 578],
  [438, 226, 559, 326],
  [312, 139, 428, 238],
  [540, 338, 642, 443],
  [312, 244, 414, 328],
  [216, 228, 299, 322],
  [178, 481, 235, 563],
  [106, 486, 167, 562],
  [137, 267, 194, 322],
]

export const SLOTS = RAW.map(([x0, y0, x1, y1], index) => ({
  index,
  w: (x1 - x0) * S,
  h: (y1 - y0) * S,
  pos: [((x0 + x1) / 2 - 375) * S, 0.85 + (600 - (y0 + y1) / 2) * S, WALL_Z + 0.06],
}))

// The Colour Journal board on the left wall above the long desk: opens the journal, not a work.
export const JOURNAL_SLOT = { w: 0.9, h: 1.09, pos: [-2.94, 1.85, -1.4], rot: [0, Math.PI / 2, 0] }
export const JOURNAL_BOARD = { id: 'journal', name: 'Colour Journal', label: 'tap to read', texture: '/art/colour-wheel.jpg' }
