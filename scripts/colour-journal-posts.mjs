// The Colour Journal's first six posts, written for Kizazi. A body entry is a paragraph, a '## ' heading, or a
// row of [hex, label] swatches. They live in RegEx as blog posts: scripts/seed-colour-journal.mjs loads them
// once, and the stub API (scripts/stub-api.mjs) serves them for previews on a laptop.
export const POSTS = [
  {
    slug: 'colour-wheel-basics',
    title: 'The colour wheel in five minutes',
    summary: 'Three primaries, three secondaries, six in-betweens, and why your phone uses different ones.',
    minutes: 3,
    palette: ['#d7263d', '#f08a24', '#f5c518', '#3a9d4f', '#1f4e9c', '#6b3fa0'],
    body: [
      'Every colour you will ever mix sits somewhere on one circle. Painters have used it for three hundred years because it answers the two questions you ask most at the easel: what do I mix to get this colour, and what should go next to it?',
      '## The three primaries',
      'Red, yellow and blue. You cannot mix them from other paints, but between them they make almost every other colour.',
      [['#d7263d', 'Red'], ['#f5c518', 'Yellow'], ['#1f4e9c', 'Blue']],
      '## The three secondaries',
      'Mix two primaries and you get a secondary: red and yellow make orange, yellow and blue make green, blue and red make violet.',
      [['#f08a24', 'Orange'], ['#3a9d4f', 'Green'], ['#6b3fa0', 'Violet']],
      '## The six in-betweens',
      'Mix a primary with the secondary beside it and you get the tertiaries: red-orange, yellow-orange, yellow-green, blue-green, blue-violet and red-violet. Twelve colours in all, and that is the whole wheel.',
      [['#e4572e', 'Red-orange'], ['#f4a524', 'Yellow-orange'], ['#9bbf30', 'Yellow-green'], ['#2a9d8f', 'Blue-green'], ['#3d3d9e', 'Blue-violet'], ['#a23b72', 'Red-violet']],
      '## Why your phone disagrees',
      'Screens make colour from light, not pigment, so their primaries are red, green and blue. Printers use cyan, magenta and yellow. The painter’s wheel is the one to trust with a brush in your hand; the others explain why a painting never looks quite the same in a photo.',
      'Next time you see a painting you like, find its colours on the wheel. Most good paintings lean on just one part of it.',
    ],
  },
  {
    slug: 'warm-and-cool',
    title: 'Warm and cool: why some colours come forward',
    summary: 'Every colour has a temperature, and temperature is how a flat canvas gets depth.',
    minutes: 3,
    palette: ['#e4572e', '#f08a24', '#f5c518', '#2a9d8f', '#1f4e9c', '#6b3fa0'],
    body: [
      'Split the wheel in half. Reds, oranges and yellows are warm: fire, sunlight, earth. Greens, blues and violets are cool: water, shade, distance.',
      [['#e4572e', 'Warm'], ['#f08a24', 'Warm'], ['#f5c518', 'Warm'], ['#2a9d8f', 'Cool'], ['#1f4e9c', 'Cool'], ['#6b3fa0', 'Cool']],
      '## Warm comes forward, cool steps back',
      'Look out over the Rift Valley: the far hills are bluer and paler than the ground at your feet. Painters copy that. Put warm, strong colour where you want the eye to land and cooler, softer colour in the distance, and the canvas starts to feel deep.',
      '## Every colour has a warm and a cool side',
      'Temperature is relative. Cadmium red leans towards orange and feels warm; alizarin crimson leans towards blue and feels cool, yet both are red. Yellows and blues work the same way: lemon yellow is cool and cadmium yellow warm, ultramarine is warm and phthalo blue cool.',
      [['#d7301f', 'Warm red'], ['#a4133c', 'Cool red'], ['#f5b700', 'Warm yellow'], ['#f4e04d', 'Cool yellow'], ['#2a3d9c', 'Warm blue'], ['#0f3b6f', 'Cool blue']],
      '## Try this',
      'Paint a simple bowl of fruit twice: once with warm light and cool shadows, once the other way round. The first will look like afternoon sun, the second like moonlight. Same shapes, different temperature, a different story.',
    ],
  },
  {
    slug: 'complementary-colours',
    title: 'Complementary colours: the fastest way to make a painting sing',
    summary: 'Opposites on the wheel make each other brighter side by side, and make beautiful greys when mixed.',
    minutes: 4,
    palette: ['#d7263d', '#3a9d4f', '#1f4e9c', '#f08a24', '#f5c518', '#6b3fa0'],
    body: [
      'Colours that sit directly across the wheel from each other are complements. On a painter’s wheel there are three main pairs.',
      [['#d7263d', 'Red'], ['#3a9d4f', 'Green']],
      [['#1f4e9c', 'Blue'], ['#f08a24', 'Orange']],
      [['#f5c518', 'Yellow'], ['#6b3fa0', 'Violet']],
      '## Side by side, they shout',
      'Put a colour next to its complement and both look stronger. A small touch of orange in a blue sky, or a red kanga against green leaves, pulls the eye straight there. Save it for the one place you most want people to look, not everywhere.',
      '## Mixed together, they whisper',
      'Add a little of a colour’s complement and it calms down. Mix the two evenly and you get a rich grey or brown, far livelier than anything from a tube of black. The shadow on an orange is best made with a touch of blue, not black.',
      [['#f08a24', 'Orange'], ['#b77a45', 'A little blue'], ['#7d6a5c', 'More blue'], ['#5d5f6e', 'Even mix'], ['#1f4e9c', 'Blue']],
      '## Try this',
      'Mix a row of five greys from ultramarine and burnt sienna, from nearly blue to nearly brown. Keep the strip: it will be more useful to you than black.',
    ],
  },
  {
    slug: 'value-beats-colour',
    title: 'Value beats colour: the squint test',
    summary: 'How light or dark a colour is matters more than which colour it is. Here is how to check.',
    minutes: 3,
    palette: ['#f7f7f7', '#cfcfcf', '#a3a3a3', '#777777', '#4d4d4d', '#222222'],
    body: [
      'Value means how light or dark a colour is, from white to black. A painting can have odd colours and still look right if the values are right. Get the values wrong and no colour will save it.',
      [['#f7f7f7', 'Lightest'], ['#cfcfcf', ''], ['#a3a3a3', ''], ['#777777', 'Middle'], ['#4d4d4d', ''], ['#222222', 'Darkest']],
      '## Colours have values too',
      'Yellow is naturally light, violet naturally dark, and a pure red sits in the middle. That is why a yellow flower glows on a dark ground but almost disappears on white.',
      [['#f5c518', 'Yellow: light'], ['#d7263d', 'Red: middle'], ['#4b2a7b', 'Violet: dark']],
      '## The squint test',
      'Step back and half-close your eyes. Colour fades and only the light and dark shapes stay. If the painting still reads, so you can tell what is in front and where the light comes from, the values work.',
      '## The phone test',
      'Photograph your painting and turn the photo black and white. If two areas that should stand apart become the same grey, darken one or lighten the other before you touch the colour.',
    ],
  },
  {
    slug: 'limited-palette',
    title: 'Five tubes, every colour: the limited palette',
    summary: 'You do not need thirty tubes. Two small palettes that mix almost everything.',
    minutes: 4,
    palette: ['#f4e04d', '#f5b700', '#d7301f', '#a4133c', '#2a3d9c', '#0f3b6f'],
    body: [
      'More tubes do not make better colour. A small palette makes you mix, and mixed colours sit well together because they share the same parents.',
      '## The split-primary palette',
      'A warm and a cool version of each primary, plus white. Mix colours that lean towards each other for clean results: lemon yellow and phthalo blue for fresh greens, alizarin crimson and ultramarine for clear violets. Mix ones that lean away from each other for softer, earthier versions.',
      [['#f4e04d', 'Lemon yellow'], ['#f5b700', 'Cadmium yellow'], ['#d7301f', 'Cadmium red'], ['#a4133c', 'Alizarin crimson'], ['#2a3d9c', 'Ultramarine'], ['#0f3b6f', 'Phthalo blue']],
      '## The four-colour Zorn palette',
      'Named after the Swedish painter Anders Zorn: yellow ochre, cadmium red, ivory black and titanium white. Black stands in for blue, and next to the warm colours it reads as a cool blue-grey. It is made for portraits and skin.',
      [['#c9952b', 'Yellow ochre'], ['#d7301f', 'Cadmium red'], ['#2a2a2a', 'Ivory black'], ['#f7f5f0', 'Titanium white']],
      '## Try this',
      'Paint one small study with only the Zorn palette. You will be surprised how much colour four tubes can hold.',
    ],
  },
  {
    slug: 'mixing-skin-tones',
    title: 'Mixing skin tones without mud',
    summary: 'Every skin tone from a few tubes, and why black is the wrong way to go darker.',
    minutes: 4,
    palette: ['#f3d1b5', '#d9a77c', '#b07a4f', '#8a5534', '#5c3620', '#3b2416'],
    body: [
      'There is no tube labelled skin. Every skin tone, from the palest to the deepest, comes from the same few colours in different amounts.',
      [['#f3d1b5', 'Light'], ['#d9a77c', 'Medium light'], ['#b07a4f', 'Medium'], ['#8a5534', 'Medium deep'], ['#5c3620', 'Deep'], ['#3b2416', 'Very deep']],
      '## A starting set',
      'Yellow ochre, burnt sienna, cadmium red, burnt umber, ultramarine blue and white. Begin with burnt sienna and yellow ochre, then adjust from there.',
      [['#c9952b', 'Yellow ochre'], ['#a0522d', 'Burnt sienna'], ['#d7301f', 'Cadmium red'], ['#6b4226', 'Burnt umber'], ['#2a3d9c', 'Ultramarine'], ['#f7f5f0', 'White']],
      '## Lighter and deeper',
      'To lighten, add white a little at a time with a touch of yellow ochre so it does not turn chalky. To deepen, use burnt umber and a little ultramarine, not black: black flattens skin to grey, while umber and blue keep it alive.',
      '## Skin is not one colour',
      'Faces change temperature as you move across them. The forehead is often a little yellower, the cheeks, nose and ears warmer and redder, and the jaw and chin cooler. Push those small shifts and a face starts to breathe.',
      '## Mix on the palette, not the canvas',
      'Stirring paint over and over on the canvas is what makes mud. Mix a colour, put it down and leave it. If it is wrong, mix it again and paint over it.',
    ],
  },
]

/**
 * A post as RegEx stores it: a title, a description and content_blocks. A swatch row becomes a
 * bulleted list of colour codes ("#d7263d Red"), which the article page draws as swatches
 * (src/shared/catalog.mjs swatchesOf), so the owner can write more in the dashboard the same way.
 */
export function regexPost(post) {
  return {
    title: post.title,
    description: post.summary,
    content_blocks: post.body.map((entry) =>
      Array.isArray(entry)
        ? { type: "list", style: "bulleted", items: entry.map(([hex, label]) => `${hex} ${label}`.trim()) }
        : entry.startsWith("## ")
          ? { type: "heading", level: 2, text: entry.slice(3) }
          : { type: "paragraph", text: entry },
    ),
  };
}
