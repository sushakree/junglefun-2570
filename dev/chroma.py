"""ตัดพื้นฟ้า (chroma blue) ของภาพประกอบเกียรติบัตรให้เป็น PNG/WebP โปร่งใส

ใช้:  python -I dev/chroma.py <input> <output.webp> [--max 1400] [--trim]
- alpha จากความ "ฟ้า" = B - max(R, G) (ใบไม้เขียว/ทองมีค่านี้ต่ำ พื้นฟ้ามีค่าสูง)
- ลดสีฟ้าที่ลามขอบ (despill) โดยจำกัด B ไม่ให้เกิน max(R, G)
"""
import sys
import numpy as np
from PIL import Image, ImageFilter


def key(src, dst, max_side=1400, trim=False, lo=40, hi=110):
    im = Image.open(src).convert('RGB')
    a = np.asarray(im).astype(np.float32)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    blueness = b - np.maximum(r, g)
    alpha = 1.0 - np.clip((blueness - lo) / (hi - lo), 0, 1)
    # despill เฉพาะบริเวณที่ยังติดฟ้า
    spill = np.maximum(r, g)
    b2 = np.where(b > spill, spill + (b - spill) * 0.15, b)
    out = np.dstack([r, g, b2, alpha * 255]).clip(0, 255).astype(np.uint8)
    img = Image.fromarray(out, 'RGBA')
    # ลบจุดรบกวนเล็ก ๆ ในพื้นหลัง และทำขอบนุ่มขึ้นเล็กน้อย
    al = img.getchannel('A').filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.6))
    img.putalpha(al)
    if trim:
        bbox = img.getchannel('A').point(lambda v: 255 if v > 8 else 0).getbbox()
        if bbox:
            img = img.crop(bbox)
    img.thumbnail((max_side, max_side), Image.LANCZOS)
    img.save(dst, quality=88, method=6) if dst.endswith('.webp') else img.save(dst, optimize=True)
    return img.size


if __name__ == '__main__':
    args = sys.argv[1:]
    mx = int(args[args.index('--max') + 1]) if '--max' in args else 1400
    print(key(args[0], args[1], mx, '--trim' in args))
