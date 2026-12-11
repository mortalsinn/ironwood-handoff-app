#!/usr/bin/env python3
"""Before/after images side by side. python3 ui_compare.py <before_dir> <after_dir> <out_dir> name[,name...]
Each name is a ui_shots.js file name without .png, e.g. 1000x650-dark-2-done."""
import sys, os
from PIL import Image, ImageDraw, ImageFont

def font(size):
    for p in ['/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', '/usr/share/fonts/TTF/DejaVuSans-Bold.ttf']:
        if os.path.exists(p):
            return ImageFont.truetype(p, size)
    return ImageFont.load_default()

def pair(before, after, out, title):
    a, b = Image.open(before).convert('RGB'), Image.open(after).convert('RGB')
    gap, head = 24, 92
    w = a.width + b.width + gap * 3
    h = max(a.height, b.height) + head + gap
    img = Image.new('RGB', (w, h), (232, 234, 238))
    d = ImageDraw.Draw(img)
    f, f2 = font(22), font(18)
    d.text((gap, 14), title, fill=(60, 64, 72), font=f)
    d.text((gap, 54), 'Before (' + os.environ.get('BEFORE', 'v15.81') + ')', fill=(60, 64, 72), font=f2)
    d.text((a.width + gap * 2, 54), 'After (' + os.environ.get('AFTER', 'v15.82') + ')', fill=(20, 90, 200), font=f2)
    img.paste(a, (gap, head))
    img.paste(b, (a.width + gap * 2, head))
    img.save(out, optimize=True)

if __name__ == '__main__':
    bd, ad, od, names = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4].split(',')
    os.makedirs(od, exist_ok=True)
    for n in names:
        bp, ap = os.path.join(bd, n + '.png'), os.path.join(ad, n + '.png')
        if os.path.exists(bp) and os.path.exists(ap):
            pair(bp, ap, os.path.join(od, n + '.png'), n)
            print('wrote', n)
        else:
            print('missing', n)
