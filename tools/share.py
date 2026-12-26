"""The picture that shows when somebody shares the link, and the app icons. python tools/share.py <a 1200x630 picture of the city>
Needs Pillow; the icons are drawn after web/public/icon.svg. Take the picture with the page itself at sunset, on high quality."""
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageEnhance, ImageFont

WEB = Path(__file__).resolve().parents[1] / "web"
FONTS = WEB / "node_modules"


def font(size, bold=0):
    if not bold:
        return ImageFont.truetype(str(FONTS / "@fontsource/young-serif/files/young-serif-latin-400-normal.woff2"), size)
    f = ImageFont.truetype(str(FONTS / "@fontsource-variable/figtree/files/figtree-latin-wght-normal.woff2"), size)
    f.set_variation_by_axes([bold])
    return f


def share(src):
    im = Image.open(src).convert("RGB").resize((1200, 630), Image.LANCZOS)
    im = ImageEnhance.Color(ImageEnhance.Contrast(ImageEnhance.Brightness(im).enhance(1.16)).enhance(1.08)).enhance(1.1)
    shade = Image.linear_gradient("L").resize((1200, 330)).transpose(Image.FLIP_TOP_BOTTOM).point(lambda v: v * 150 // 255)
    im.paste(Image.new("RGB", (1200, 330), "#2b2036"), (0, 0), shade)
    d = ImageDraw.Draw(im)
    d.text((58, 34), "Unscriptia", font=font(104), fill="#fffaf0")
    d.text((64, 160), "A living Mumbai where AI agents make their own lives.", font=font(34, 650), fill="#fffaf0")
    im.save(WEB / "public" / "share.jpg", quality=86, optimize=True, progressive=True)


def icon(size, full=False):
    """full: the drawing smaller on a square without round corners, for systems that cut icons into their own shape."""
    k = 1024 / 64
    im = Image.new("RGBA", (1024, 1024), "#2b2f45" if full else (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    if not full:
        d.rounded_rectangle((0, 0, 1023, 1023), 14 * k, fill="#2b2f45")
    s = .78 if full else 1
    p = lambda x, y: (512 + (x - 32) * k * s, 512 + (y - 32) * k * s)
    w = lambda n: round(n * k * s)
    dot = lambda x, y, r, c: d.ellipse((*p(x - r, y - r), *p(x + r, y + r)), fill=c)
    d.polygon([p(12, 34), p(32, 15), p(52, 34), p(52, 40), p(12, 40)], fill="#e6a32e")
    d.rounded_rectangle((*p(12, 34), *p(52, 54)), w(3), fill="#e6a32e")
    d.line([p(8, 36), p(32, 13), p(56, 36)], fill="#fbf3e2", width=w(5), joint="curve")
    dot(8, 36, 2.5, "#fbf3e2"), dot(56, 36, 2.5, "#fbf3e2")
    dot(25, 39, 3, "#2b2f45"), dot(39, 39, 3, "#2b2f45")
    smile = [p((1 - t) ** 2 * 25 + 2 * t * (1 - t) * 32 + t * t * 39, (1 - t) ** 2 * 46 + 2 * t * (1 - t) * 51 + t * t * 46) for t in (i / 24 for i in range(25))]
    d.line(smile, fill="#2b2f45", width=w(3), joint="curve")
    dot(25, 46, 1.5, "#2b2f45"), dot(39, 46, 1.5, "#2b2f45")
    return im.resize((size, size), Image.LANCZOS)


if sys.argv[1:]:
    share(sys.argv[1])
for name, size, full in (("icon-192.png", 192, False), ("icon-512.png", 512, False), ("icon-maskable.png", 512, True), ("apple-touch-icon.png", 180, True)):
    icon(size, full).save(WEB / "public" / name, optimize=True)
