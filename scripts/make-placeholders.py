"""Stand-in paintings, window and rug for the studio, drawn from scratch so the
repository holds no picture whose rights are unknown. Real artworks come from
the shop's products in RegEx. Run: python3 scripts/make-placeholders.py"""
import math, random
from PIL import Image, ImageDraw, ImageFilter

OUT = 'public/art/'
SIZES = {  # the wall slots' pixel sizes (x2), so each fills its frame as before
    'face': (232, 198), 'portrait': (242, 200), 'storm': (166, 188), 'vessel': (260, 254), 'bloom': (204, 168),
    'moss': (114, 110), 'sun': (228, 244), 'peach': (122, 152), 'tide': (114, 164), 'mandala': (204, 210)}
PALETTES = [['#e4572e', '#f3a712', '#2a9d8f', '#264653', '#f4e9d8'], ['#d7263d', '#f46036', '#2e294e', '#1b998b', '#e9e2d0'],
            ['#6b3fa0', '#f5c518', '#1f4e9c', '#f08a24', '#efe7da'], ['#3a9d4f', '#c8323c', '#f4d35e', '#0d3b66', '#faf0ca']]

def painting(name, size, seed):
    r = random.Random(seed); pal = PALETTES[seed % len(PALETTES)]
    im = Image.new('RGB', size, pal[4]); d = ImageDraw.Draw(im); w, h = size
    for _ in range(14):  # colour fields
        x, y = r.randint(-w // 3, w), r.randint(-h // 3, h)
        d.rectangle([x, y, x + r.randint(w // 4, w), y + r.randint(h // 6, h // 2)], fill=r.choice(pal[:4]))
    im = im.filter(ImageFilter.GaussianBlur(3)); d = ImageDraw.Draw(im)
    for _ in range(5):  # shapes on top
        x, y, s = r.randint(0, w), r.randint(0, h), r.randint(min(w, h) // 8, min(w, h) // 2)
        d.ellipse([x - s, y - s, x + s, y + s], outline=r.choice(pal[:4]), width=r.randint(3, 9))
    for _ in range(40):  # brush marks
        x, y = r.randint(0, w), r.randint(0, h); a = r.random() * math.pi
        d.line([x, y, x + math.cos(a) * 30, y + math.sin(a) * 30], fill=r.choice(pal), width=r.randint(2, 6))
    im.save(OUT + name + '.jpg', quality=88)

for i, (name, size) in enumerate(SIZES.items()):
    painting(name, size, i)

# window: a soft forest behind glazing bars
w, h = 436, 372; im = Image.new('RGB', (w, h)); d = ImageDraw.Draw(im); r = random.Random(7)
for y in range(h):
    t = y / h; d.line([0, y, w, y], fill=(int(205 - 90 * t), int(228 - 60 * t), int(205 - 110 * t)))
for _ in range(160):
    x, y, s = r.randint(0, w), r.randint(0, h), r.randint(10, 40)
    g = r.randint(110, 190); d.ellipse([x - s, y - s, x + s, y + s], fill=(g // 2, g, g // 3))
im = im.filter(ImageFilter.GaussianBlur(4)); d = ImageDraw.Draw(im)
for x in range(0, w, w // 5): d.rectangle([x - 3, 0, x + 3, h], fill='#5b4a3a')
for y in range(0, h, h // 3): d.rectangle([0, y - 3, w, y + 3], fill='#5b4a3a')
im.save(OUT + 'window.jpg', quality=88)

# rug: borders and diamonds
w, h = 420, 560; im = Image.new('RGB', (w, h), '#b5342a'); d = ImageDraw.Draw(im)
for i, c in enumerate(['#1f3a5f', '#e8d8b0', '#1f3a5f']): d.rectangle([12 + i * 14, 12 + i * 14, w - 12 - i * 14, h - 12 - i * 14], outline=c, width=8)
for cy in range(110, h - 60, 110):
    for cx in (w // 3, 2 * w // 3):
        d.polygon([(cx, cy - 40), (cx + 34, cy), (cx, cy + 40), (cx - 34, cy)], fill='#1f3a5f', outline='#e8d8b0')
        d.rectangle([cx - 8, cy - 8, cx + 8, cy + 8], fill='#e8b04a')
im.filter(ImageFilter.GaussianBlur(0.8)).save(OUT + 'rug.jpg', quality=88)
