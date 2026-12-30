"""The picture that shows when somebody shares the link, and the app icons. python tools/share.py <a 1200x630 picture of the city>
Needs Pillow; the icons are drawn after web/public/icon.svg. Take the picture with the page itself at dusk, on high quality.
When it changes, count up the ?v= behind share.jpg in web/index.html: chat apps keep a card by its address."""
import sys
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageEnhance, ImageFilter, ImageFont

WEB = Path(__file__).resolve().parents[1] / "web"
FONTS = WEB / "node_modules"


def font(size, bold=0):
    if not bold:
        return ImageFont.truetype(str(FONTS / "@fontsource/young-serif/files/young-serif-latin-400-normal.woff2"), size)
    f = ImageFont.truetype(str(FONTS / "@fontsource-variable/figtree/files/figtree-latin-wght-normal.woff2"), size)
    f.set_variation_by_axes([bold])
    return f


def grade(im):
    """Lifts the faces out of the dusk, keeps the sky deep, and lets the lamps glow."""
    im = im.point([min(255, round(255 * ((v / 255) ** .80) * 1.05)) for v in range(256)] * 3)
    r, g, b = ImageEnhance.Color(ImageEnhance.Contrast(im).enhance(1.10)).enhance(1.34).split()
    im = Image.merge("RGB", (r.point([min(255, round(v * 1.03)) for v in range(256)]), g, b.point([round(v * .98) for v in range(256)])))
    glow = im.point([0 if v < 205 else (v - 205) * 4 if v < 250 else 200 for v in range(256)] * 3).filter(ImageFilter.GaussianBlur(12))
    return ImageChops.screen(im, glow.point([round(v * .55) for v in range(256)] * 3))


def ink(im, color, mask, at=(0, 0)):
    im.paste(Image.new("RGB", im.size, color), at, mask)


def words(im, xy, text, f):
    shadow = Image.new("L", im.size, 0)
    ImageDraw.Draw(shadow).text((xy[0], xy[1] + 3), text, font=f, fill=215)
    ink(im, "#141230", shadow.filter(ImageFilter.GaussianBlur(14)))
    ImageDraw.Draw(im).text(xy, text, font=f, fill="#fffaf0")


def shape(im, draw):
    """A mask with smooth edges: drawn four times as large."""
    m = Image.new("L", (im.width * 4, im.height * 4), 0)
    draw(ImageDraw.Draw(m), lambda *p: [v * 4 for v in p])
    return m.resize(im.size, Image.LANCZOS)


def bubble(im, x, y, text, f, tip):
    d = ImageDraw.Draw(im)
    a, b, c, e = d.textbbox((0, 0), text, font=f)
    w, h = c - a + 48, e - b + 28
    foot = min(max(tip[0], x + 44), x + w - 44)

    def form(q, s):
        q.rounded_rectangle(s(x, y, x + w, y + h), min(h / 2, 30) * 4, fill=255)
        q.polygon([tuple(s(foot - 17, y + h - 4)), tuple(s(foot + 17, y + h - 4)), tuple(s(*tip))], fill=255)
    m = shape(im, form)
    ink(im, "#141230", m.filter(ImageFilter.GaussianBlur(10)).point(lambda v: v * 120 // 255), (0, 6))
    ink(im, "#fffaf0", m)
    d.text((x + 24 - a, y + 14 - b), text, font=f, fill="#26223d")


def live(im, right, y, f):
    d = ImageDraw.Draw(im)
    a, b, c, e = d.textbbox((0, 0), "LIVE", font=f)
    x, h = right - (c - a) - 62, e - b + 22
    ink(im, "#d8362f", shape(im, lambda q, s: q.rounded_rectangle(s(x, y, right, y + h), h * 2, fill=255)))
    ink(im, "#fffaf0", shape(im, lambda q, s: q.ellipse(s(x + 16, y + h / 2 - 8, x + 32, y + h / 2 + 8), fill=255)))
    d.text((x + 42 - a, y + 11 - b), "LIVE", font=f, fill="#fffaf0")


def share(src):
    """Large words that one can still read where a chat shows the card 400 pixels wide."""
    im = grade(Image.open(src).convert("RGB").resize((1200, 630), Image.LANCZOS))
    shade = Image.linear_gradient("L").resize((1200, 300)).transpose(Image.FLIP_TOP_BOTTOM).point(lambda v: v * 165 // 255)
    im.paste(Image.new("RGB", (1200, 300), "#1c1a44"), (0, 0), shade)
    words(im, (46, -4), "Unscriptia", font(134))
    words(im, (54, 150), "AI agents living their own lives in Mumbai", font(40, 750))
    bubble(im, 36, 236, "Chai first. Rent later.", font(41, 750), (527, 322))
    live(im, 1160, 40, font(32, 800))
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
