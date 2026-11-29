"""Membuat masker kostum untuk film intro dari sprite tamu.

Film intro mewarnai ulang pakaian sprite tamu (guest-male-walk / guest-female-walk) menjadi
versi SD, santri, dan dewasa. Skrip ini memisahkan bagian pakaian tiap frame dengan
segmentasi watershed (OpenCV), lalu menyimpan masker bertumpuk 4 lapis:
    lapis 0: rambut (laki-laki) / kerudung (perempuan)
    lapis 1: baju
    lapis 2: celana / rok
    lapis 3: sepatu
Wajah, mata, tangan, dan garis tepi kulit dilindungi (tidak ikut diwarnai).

Jalankan ulang hanya bila sprite tamu diganti:
    python buat-masker-kostum.py
Keluaran: dist/img/masker-tamu-laki.png & masker-tamu-perempuan.png, plus angka
BASE_LUM dan PECI yang perlu disalin ke js/engine/film.js bila berubah.
Butuh: numpy, pillow (dengan WebP), scipy, opencv-python.
"""
import os
import numpy as np
import cv2
from PIL import Image
from scipy import ndimage as ndi

HERE = os.path.dirname(os.path.abspath(__file__))
IMG = os.path.normpath(os.path.join(HERE, '..', '..', 'sites', 'rifqi-nadzhifah-game', 'dist', 'img'))


def hsv(rgb):
    r, g, b = [rgb[..., i] / 255.0 for i in range(3)]
    mx = np.maximum(np.maximum(r, g), b)
    mn = np.minimum(np.minimum(r, g), b)
    d = mx - mn
    h = np.zeros_like(mx)
    m = d > 1e-6
    rr = (mx == r) & m
    gg = (mx == g) & m & ~rr
    bb = m & ~rr & ~gg
    h[rr] = ((g - b)[rr] / d[rr]) % 6
    h[gg] = ((b - r)[gg] / d[gg]) + 2
    h[bb] = ((r - g)[bb] / d[bb]) + 4
    s = np.where(mx > 0, d / np.maximum(mx, 1e-6), 0)
    return h * 60, s, mx


def segment(path, kind):
    """Label per piksel: 0 latar, 1 dilindungi (kulit/wajah/garis), 2 rambut/kerudung, 3 baju, 4 celana/rok, 5 sepatu."""
    a = np.asarray(Image.open(path).convert('RGBA')).astype(np.float32)
    Hh, W = a.shape[:2]
    fw, fh = W // 4, Hh // 2
    h, s, v = hsv(a[..., :3])
    al = a[..., 3]
    out = np.zeros((Hh, W), np.uint8)
    for fi in range(8):
        x0, y0 = (fi % 4) * fw, (fi // 4) * fh
        sl = (slice(y0, y0 + fh), slice(x0, x0 + fw))
        A = al[sl]
        Hs, Ss, Vs = h[sl], s[sl], v[sl]
        opq = A > 128
        ys = np.where(opq.any(1))[0]
        top, bot = ys[0], ys[-1]
        yy = (np.arange(fh)[:, None] - top) / (bot - top) + np.zeros((1, fw))
        mk = np.zeros((fh, fw), np.int32)
        mk[A < 40] = 1
        # benih kulit: komponen besar, atau yang menyentuh latar (tangan/lengan)
        skin = opq & (Hs >= 12) & (Hs <= 34) & (Ss >= 0.28) & (Ss <= 0.55) & (Vs >= 0.9)
        lab, n = ndi.label(skin)
        face = np.zeros_like(skin)
        skinseed = np.zeros_like(skin)
        if n:
            idx = np.arange(1, n + 1)
            sz = ndi.sum(np.ones_like(Vs), lab, idx)
            cy = ndi.mean(yy, lab, idx)
            bgnear = ndi.binary_dilation(A < 40, iterations=6)
            touch = ndi.maximum(bgnear.astype(np.uint8), lab, idx) > 0
            minsz = 230 if kind == 'male' else 60
            skinseed = np.isin(lab, idx[(sz > minsz) | ((sz > 40) & touch)])
            mk[skinseed] = 2
            # wajah: komponen kulit terbesar di separuh atas + selubung cembungnya (melindungi mata)
            cand = [(sz[i], i + 1) for i in range(n) if cy[i] < 0.5]
            if cand:
                face = ndi.binary_fill_holes(lab == max(cand)[1])
                hull = cv2.convexHull(np.argwhere(face)[:, ::-1].astype(np.int32))
                hm = np.zeros(face.shape, np.uint8)
                cv2.fillConvexPoly(hm, hull, 1)
                face = face | (hm > 0)
                mk[face & (mk != 1)] = 2
        if kind == 'male':
            mk[(opq & (yy < 0.16) & (Vs < 0.45) & (Vs > 0.2) & ~face) & (mk == 0)] = 3
            mk[(opq & (yy > 0.45) & (yy < 0.68) & (Hs >= 26) & (Hs <= 60) & (Ss > 0.3) & (Vs > 0.38) & (Vs < 0.75)) & (mk == 0)] = 4
            trous = opq & (yy > 0.7) & (yy < 0.9) & (Vs < 0.38) & (Vs > 0.12) & (Ss > 0.3) & ~ndi.binary_dilation(skinseed, iterations=5)
            mk[trous & (mk == 0)] = 5
            shoe = opq & (yy > 0.84) & (Vs > 0.4) & (Vs < 0.62) & (Hs > 8) & (Hs < 30) & (Ss > 0.35) & (Ss < 0.68)
            sl2, n2 = ndi.label(shoe)
            if n2:
                sz2 = ndi.sum(np.ones_like(Vs), sl2, np.arange(1, n2 + 1))
                shoe = np.isin(sl2, np.where(sz2 > 25)[0] + 1)
            mk[shoe & (mk == 0)] = 6
        else:
            mk[(opq & (yy < 0.55) & (Ss < 0.26) & (Vs > 0.8) & ~face) & (mk == 0)] = 3
            mk[(opq & (yy > 0.5) & (yy < 0.74) & (Hs >= 34) & (Hs <= 62) & (Ss > 0.22) & (Vs > 0.5) & (Vs < 0.8)) & (mk == 0)] = 4
            mk[(opq & (yy > 0.78) & (yy < 0.92) & (Hs >= 12) & (Hs <= 32) & (Ss > 0.25) & (Ss < 0.55) & (Vs > 0.42) & (Vs < 0.78)) & (mk == 0)] = 5
            mk[(opq & (yy > 0.84) & (Vs < 0.5) & (Vs > 0.12) & (Ss > 0.6)) & (mk == 0)] = 6
        bgr = cv2.cvtColor(a[sl][..., :3].astype(np.uint8).copy(), cv2.COLOR_RGB2BGR)
        cv2.watershed(bgr, mk)
        mk[mk < 0] = 0
        L = np.array([0, 0, 1, 2, 3, 4, 5], np.uint8)[np.clip(mk, 0, 6)]
        L[~(A > 8)] = 0
        # garis gelap yang menempel pada kulit tetap dilindungi
        L[(Vs < 0.24) & ndi.binary_dilation(L == 1, iterations=3) & (L >= 3)] = 1
        out[sl] = L
    return a, out


def save_mask(L, path):
    H, W = L.shape
    stack = np.zeros((H * 4, W), np.uint8)
    for i, k in enumerate([2, 3, 4, 5]):
        stack[i * H:(i + 1) * H] = (L == k)
    im = Image.fromarray(stack, 'P')
    im.putpalette([0, 0, 0, 255, 255, 255] + [0] * 762)
    im.save(path, transparency=0, optimize=True, bits=1)


def base_lum(a, L):
    Y = a[..., 0] * 0.2126 + a[..., 1] * 0.7152 + a[..., 2] * 0.0722
    return {k: round(float(np.percentile(Y[(L == k) & (a[..., 3] > 200)], 60)), 1) for k in range(2, 6) if ((L == k) & (a[..., 3] > 200)).any()}


def peci_geometry(L):
    """Puncak rambut & garis dahi tiap frame (px frame 240 × 320) untuk peci santri."""
    H, W = L.shape
    fw, fh = W // 4, H // 2
    sx, sy = 240 / fw, 320 / fh
    res = []
    for fi in range(8):
        x0, y0 = (fi % 4) * fw, (fi // 4) * fh
        l = L[y0:y0 + fh, x0:x0 + fw]
        ys, xs = np.where(l == 2)
        top = ys.min()
        cx = (xs[ys < top + 45].min() + xs[ys < top + 45].max()) / 2
        fore = [top + np.where(l[top:top + 130, c] == 1)[0][0] for c in range(int(cx), int(cx) + 40) if (l[top:top + 130, c] == 1).any()]
        yf = int(np.median(fore)) if fore else top + 40
        res.append([int(round(top * sy)), int(round(yf * sy))])
    return res


if __name__ == '__main__':
    for sheet, kind, out in [('guest-male-walk.webp', 'male', 'masker-tamu-laki.png'), ('guest-female-walk.webp', 'female', 'masker-tamu-perempuan.png')]:
        a, L = segment(os.path.join(IMG, sheet), kind)
        save_mask(L, os.path.join(IMG, out))
        print(out, 'BASE_LUM', kind, base_lum(a, L))
        if kind == 'male':
            print('PECI', peci_geometry(L))
