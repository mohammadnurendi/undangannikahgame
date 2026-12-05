"""Phase 6.1 — photo-face layer for the couple (non-destructive).

Reads the original sprite sheets in dist/img and the owner's stickers in assets/expressions, and writes:
  dist/img/badan/*-walk.webp   body-only copies of the walk sheets (rows above the chin cleared per frame)
  dist/img/wajah/<who>/*.webp  stickers resized for the game (raw sheets are never shipped)
  dist/js/data/wajah.js        chin anchors and old-head widths per frame (sheet pixels)
Originals are never modified. Usage (repo root):  python sites/rifqi-nadzhifah-game/tools/wajah.py [preview.png]
"""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[3]
DIST = ROOT / 'sites/rifqi-nadzhifah-game/dist'
EXPR = ROOT / 'assets/expressions'
FACE_PX = 224  # sticker size shipped to the game (source 320)

# Walk sheets: 4x2 frames. chin: 'neck' = narrowest row between head and torso; otherwise head top + offset
# (hijab/siger make the narrowest row fall on the shoulders). Offsets picked visually on frame 0.
WALK = {
    'groom': ('groom-walk.webp', 'neck', None),
    'bride': ('bride-walk.webp', 'top', 144),
    'male': ('guest-male-walk.webp', 'neck', None),
    'female': ('guest-female-walk.webp', 'top', 131),
}


def alpha(img):
    return np.array(img)[:, :, 3] > 40


def walk_anchors(img, mode, offset):
    a = alpha(img)
    fw, fh = a.shape[1] // 4, a.shape[0] // 2
    out = []
    for f in range(8):
        x0, y0 = (f % 4) * fw, (f // 4) * fh
        fr = a[y0:y0 + fh, x0:x0 + fw]
        top = int(np.argmax(fr.any(1)))
        if mode == 'neck':
            widths = fr.sum(1)
            chin = min(range(int(fh * 0.25), int(fh * 0.62)), key=lambda y: widths[y] if widths[y] else 9999)
        else:
            chin = top + offset
        head = fr[top:chin]
        cols = np.where(head.any(0))[0]
        rows = np.where(fr[chin - 6])[0]
        cx = int(rows.mean()) if len(rows) else fw // 2
        out.append({'x': cx, 'y': chin, 'w': int(cols.max() - cols.min()) if len(cols) else 0})
    return out


def body_only(img, anchors):
    arr = np.array(img)
    fw, fh = arr.shape[1] // 4, arr.shape[0] // 2
    for f, an in enumerate(anchors):
        x0, y0 = (f % 4) * fw, (f // 4) * fh
        arr[y0:y0 + an['y'] - 2, x0:x0 + fw, 3] = 0
    return Image.fromarray(arr)


def sticker_width(path):
    """Face silhouette width at cheek level (ignores emotion symbols at the sides) as a share of the canvas."""
    a = alpha(Image.open(path).convert('RGBA'))
    row = np.where(a[int(a.shape[0] * 0.55)])[0]
    return (row.max() - row.min()) / a.shape[1]


def main():
    data = {'faceSize': FACE_PX, 'anchor': [0.5, 260 / 320], 'sheets': {}, 'faceShare': {}, 'expressions': {}}
    (DIST / 'img/badan').mkdir(parents=True, exist_ok=True)
    for key, (name, mode, offset) in WALK.items():
        img = Image.open(DIST / 'img' / name).convert('RGBA')
        anchors = walk_anchors(img, mode, offset)
        body_only(img, anchors).save(DIST / 'img/badan' / name, 'WEBP', quality=88, method=6)
        data['sheets'][key] = {'image': 'img/badan/' + name, 'frame': [img.width // 4, img.height // 2], 'chin': anchors}
    # Seated couple: heads are covered (not erased) because the sofa and arch sit behind them.
    data['sheets']['couple'] = {'frame': [576, 384], 'chin': [{'x': 224, 'y': 184, 'w': 122}, {'x': 338, 'y': 192, 'w': 116}]}
    for who in ('yadul', 'rahma'):
        (DIST / 'img/wajah' / who).mkdir(parents=True, exist_ok=True)
        shares = []
        for path in sorted((EXPR / who).glob('*.webp')):
            Image.open(path).convert('RGBA').resize((FACE_PX, FACE_PX), Image.LANCZOS).save(DIST / 'img/wajah' / who / path.name, 'WEBP', quality=84, method=6)
            data['expressions'].setdefault(who, []).append(path.stem)
            shares.append(sticker_width(path))
        data['faceShare'][who] = round(float(np.median(shares)), 3)
    js = ('// Dibuat oleh tools/wajah.py — jangan diedit manual. Anchor dagu & lebar kepala lama per frame (px sheet).\n'
          'window.WEDDING_FACES = ' + json.dumps(data, separators=(',', ':')) + ';\n')
    (DIST / 'js/data/wajah.js').write_text(js, encoding='utf-8', newline='\n')
    print(json.dumps({k: [(a['x'], a['y'], a['w']) for a in v['chin']] for k, v in data['sheets'].items()}), data['faceShare'])
    if len(sys.argv) > 1:
        preview(data, sys.argv[1])


def preview(data, out):
    sheet = Image.new('RGBA', (960, 5 * 330), (90, 140, 90, 255))
    face = {'groom': 'yadul', 'male': 'yadul', 'bride': 'rahma', 'female': 'rahma'}
    for r, key in enumerate(['groom', 'bride', 'male', 'female']):
        s = data['sheets'][key]
        body = Image.open(DIST / s['image']).convert('RGBA')
        who = face[key]
        st = Image.open(DIST / f'img/wajah/{who}/smile.webp').convert('RGBA')
        for f, an in enumerate(s['chin'][:4]):
            fr = body.crop((f * 240, 0, f * 240 + 240, 320))
            size = int(an['w'] / data['faceShare'][who] * 1.12)
            fr.alpha_composite(st.resize((size, size)), (an['x'] - size // 2, an['y'] - int(size * 260 / 320)))
            sheet.alpha_composite(fr, (f * 240, r * 330))
    couple = Image.open(DIST / 'img/couple-idle.webp').convert('RGBA').crop((0, 0, 576, 384))
    for an, who in zip(data['sheets']['couple']['chin'], ('yadul', 'rahma')):
        st = Image.open(DIST / f'img/wajah/{who}/smile.webp').convert('RGBA')
        size = int(an['w'] / data['faceShare'][who] * 1.12)
        couple.alpha_composite(st.resize((size, size)), (an['x'] - size // 2, an['y'] - int(size * 260 / 320)))
    sheet.alpha_composite(couple.resize((480, 320)), (0, 4 * 330))
    sheet.resize((720, 1238)).save(out)


if __name__ == '__main__':
    main()
