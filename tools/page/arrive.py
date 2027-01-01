"""Draws web/arrive.html, what a visitor sees while the city loads: a local train on its way from Churchgate to Virar, past what stands along the line.

    python tools/page/arrive.py            (needs fonttools and brotli, only for the letters of the name)

The page gets it whole, in its first answer: no picture, no script and no font has to come first. Everything that moves is moved by style alone, so it goes on while the page is busy with the city.
How far the train is comes from web/src/arrive.ts. All of it is our own drawing. The buildings are simple shapes of what one knows of Mumbai, not true to measure.
"""
import math
import random
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
R = random.Random(29)
H = 460  # the height of the drawing; the ground is at its lower edge
LOW = 74  # and this much of the ground lies below it, behind the train
n = lambda v: f"{v:.1f}".rstrip("0").rstrip(".") if v % 1 else str(int(v))
at = lambda *v: " ".join(n(q) for q in v)


def path(d, fill="b", more=""):
    return f'<path fill="var(--{fill})" d="{d}"{more}/>'


def box(x, y, w, h):
    """A rectangle that stands with its foot at y above the ground."""
    return f"M{at(x, H - y)}v{n(-h)}h{n(w)}v{n(h)}z"


def poly(*p):
    return "M" + "L".join(at(x, H - y) for x, y in p) + "z"


def disc(x, y, r, ry=None):
    q = ry or r
    return f"M{at(x - r, H - y)}a{at(r, q)} 0 1 0 {n(2 * r)} 0a{at(r, q)} 0 1 0 {n(-2 * r)} 0z"


def dome(x, y, r, h):
    return f"M{at(x - r, H - y)}a{at(r, h)} 0 0 1 {n(2 * r)} 0z"


def arch(x, y, w, h):
    """An opening with a round top: x is its middle."""
    r = w / 2
    return f"M{at(x - r, H - y)}v{n(r - h)}a{at(r, r)} 0 0 1 {n(w)} 0v{n(h - r)}z"


def line(p, w, colour="b", more=""):
    return f'<path fill="none" stroke="var(--{colour})" stroke-width="{n(w)}" d="{p}"{more}/>'


def windows(x, y, w, h, win=5, gap=5, tall=7, floor=14, lit="w"):
    """Rows of windows, each row one broken line."""
    d, row = "", y + floor / 2
    while row + tall / 2 < y + h:
        d += f"M{at(x, H - row)}h{n(w)}"
        row += floor
    return line(d, tall, lit, f' stroke-dasharray="{n(win)} {n(gap)}"')


def shade(x, y, w, h):
    return f'<path fill="#000" opacity=".13" d="{box(x, y, w, h)}"/>'


# --- what stands along the line ---
def block(x, w, h, fill="b", top=0, win=(6, 6, 8, 16)):
    """A house of flats: a dark side, windows, and on its roof the black water tanks."""
    s = path(box(x, 0, w, h) + (box(x + w * .3, h, w * .3, top) if top else ""), fill) + shade(x + w * .72, 0, w * .28, h) + windows(x + 6, 12, w * .72 - 9, h - 18, *win)
    return s + path(box(x + w * .62, h, 11, 9) + box(x + w * .62 + 14, h, 11, 9), "e")


def tree(x, r=26, fill="gr"):
    return path(box(x - 2, 0, 5, r) + disc(x, r * 1.35, r, r * .72) + disc(x - r * .7, r * 1.05, r * .62, r * .5) + disc(x + r * .75, r * 1.1, r * .66, r * .52), fill)


def palm(x, h, lean=10, fill="gr"):
    top, s = (x + lean, H - h), f'M{at(x - 2.5, H)}Q{at(x, H - h * .5, x + lean - 1.5, H - h)}h3Q{at(x + 5, H - h * .5, x + 3, H)}z'
    for a, l in ((-160, 34), (-128, 30), (-90, 24), (-52, 30), (-20, 34), (12, 26), (168, 26)):
        c, d = math.cos(math.radians(a)), math.sin(math.radians(a))
        ex, ey = top[0] + c * l, top[1] + d * l * .7 + 13
        s += f"M{at(*top)}Q{at(top[0] + c * l * .55, top[1] + d * l * .9 - 5, ex, ey)}Q{at(top[0] + c * l * .5, top[1] + d * l * .7 + 3, *top)}z"
    return path(s, fill)


def clock_tower(x):
    """The clock tower at the Oval, with the hall beside it."""
    s = path(box(x + 40, 0, 150, 92) + poly((x + 34, 92), (x + 58, 132), (x + 172, 132), (x + 196, 92)) + poly((x + 100, 100), (x + 115, 168), (x + 130, 100)), "c")
    s += path("".join(arch(x + 62 + i * 25, 14, 13, 46) for i in range(5)), "w") + path(disc(x + 115, 118, 8), "w")
    s += path(box(x, 0, 48, 176) + box(x + 5, 176, 38, 84) + poly((x + 1, 260), (x + 5, 268), (x + 43, 268), (x + 47, 260)) + box(x + 10, 268, 28, 42)
              + "".join(poly((x + a, b), (x + a + 3, b + 26), (x + a + 6, b)) for a, b in ((-3, 176), (45, 176), (3, 268), (39, 268))) + poly((x + 8, 310), (x + 24, 366), (x + 40, 310)))
    s += shade(x + 32, 0, 16, 176) + shade(x + 32, 176, 11, 84) + path(disc(x + 24, 238, 13), "w") + line(f"M{at(x + 24, H - 247)}v9l6 4", 2.4, "e")
    return s + path(arch(x + 24, 184, 12, 32) + "".join(arch(x + 17 + i * 14, 276, 8, 26) for i in range(2)) + arch(x + 24, 96, 14, 52) + arch(x + 24, 18, 18, 50), "w")


def sea_front(x):
    """Marine Drive: round corners, long balconies, a fin over the door, and the lamps along the bay."""
    s = ""
    for i, (w, h, f) in enumerate(((104, 118, "c"), (118, 132, "b"), (100, 112, "c"), (112, 126, "b"))):
        r = 26
        s += path(f"M{at(x, H)}v{n(r - h)}q0 {-r} {r} {-r}h{n(w - 2 * r)}q{r} 0 {r} {r}v{n(h - r)}z" + box(x + w / 2 - 9, h, 18, 22) + box(x + w / 2 - 4, h + 22, 8, 12), f)
        s += windows(x + 9, 14, w - 18, h - 24, 13, 7, 8, 20) + line("".join(f"M{at(x - 2, H - 27 - k * 20)}h{w + 4}" for k in range(int((h - 30) / 20))), 2.6, "l")
        x += w + 10
    return s


def lamps(x, w, step=46):
    s = "".join(f"M{at(x + i * step, H)}v-50q0 -8 8 -8h5" for i in range(int(w / step)))
    return line(s, 2.4, "e") + path("".join(disc(x + i * step + 14, 56, 4.4) for i in range(int(w / step))), "w") + f'<path class="halo" fill="var(--w)" d="{"".join(disc(x + i * step + 14, 56, 13) for i in range(int(w / step)))}"/>'


CLOTH = ("#fffaf0", "#2f7f7a", "#e6a32e", "#d9604a", "#7fb2c4", "#a93f2e", "#fffaf0", "#8a5aa6")


def laundry(x, y, w, seed=0):
    """A line with washing on it."""
    s, i, a = line(f"M{at(x, H - y)}q{n(w / 2)} 7 {n(w)} 0", 1.3, "e"), seed, x + 5
    while a < x + w - 10:
        b, h = R.choice((7, 9, 12)), R.choice((11, 14, 18))
        s += f'<path fill="{CLOTH[i % 8]}" d="{box(a, y - 3 - h, b, h)}"/>'
        a, i = a + b + R.choice((2, 3, 5)), i + 1
    return s


def wash_place(x):
    """The open-air laundry at Mahalaxmi."""
    s = path("".join(poly((x + i * 58, 0), (x + i * 58, 34), (x + i * 58 + 26, 46), (x + i * 58 + 52, 34), (x + i * 58 + 52, 0)) for i in range(5)), "c")
    s += line("".join(f"M{at(x + 8 + i * 68, H)}v-112" for i in range(5)), 3, "e")
    for k, y in enumerate((108, 84, 60)):
        s += "".join(laundry(x + 8 + i * 68, y, 68, i * 3 + k * 2) for i in range(4))
    return s


def mill(x):
    """Lower Parel: an old cotton mill with its chimney, and the glass towers that came after it."""
    s = f'<path fill="var(--c)" d="M{at(x + 150, H)}v-268q0 -34 34 -38h16v306z"/>' + windows(x + 156, 14, 40, 268, 40, 9, 3, 9) + path(box(x + 214, 0, 44, 238) + poly((x + 214, 238), (x + 258, 238), (x + 258, 276)), "c") + windows(x + 219, 10, 34, 224, 7, 6, 4, 10)
    s += path(box(x, 0, 300, 58) + "".join(poly((x + i * 50, 58), (x + i * 50, 86), (x + i * 50 + 50, 58)) for i in range(6))) + path("".join(arch(x + 18 + i * 29, 10, 15, 32) for i in range(10)), "w")
    s += path(poly((x + 96, 58), (x + 102, 236), (x + 122, 236), (x + 128, 58)) + box(x + 99, 232, 26, 8), "e") + line(f"M{at(x + 102, H - 214)}h20M{at(x + 101, H - 196)}h22", 4, "l")
    return s + f'<path fill="var(--s2)" opacity=".5" d="{disc(x + 122, 262, 12, 9)}{disc(x + 144, 280, 19, 13)}{disc(x + 178, 302, 27, 17)}"/>'


def sea_link(x, w=1080):
    """The bridge over the bay: two pylons, each with its fan of cables."""
    deck, s = 92, f'<path fill="var(--sea)" d="{box(x, 0, w, 40)}"/>'
    s += line("".join(f"M{at(x + 20 + R.random() * (w - 90), H - 6 - R.random() * 28)}h{n(16 + R.random() * 38)}" for _ in range(26)), 2, "w", ' opacity=".5" stroke-linecap="round"')
    s += path("".join(box(x + 34 + i * 62, 8, 9, deck - 8) for i in range(int((w - 40) / 62))) + poly((x - 30, deck - 6), (x + 60, deck + 2), (x + w - 60, deck + 2), (x + w + 30, deck - 6), (x + w + 30, deck - 18), (x + w - 60, deck - 9), (x + 60, deck - 9), (x - 30, deck - 18)))
    for m, top, half in ((x + 330, 372, 214), (x + 772, 372, 214)):
        fan = "".join(f"M{at(m, H - top + 10 + i * 9)}L{at(m + side * (half - i * 19), H - deck - 2)}" for side in (-1, 1) for i in range(11))
        s += line(fan, 1.5, "l") + path(poly((m - 21, 0), (m - 15, 92), (m - 5, top), (m + 5, top), (m + 15, 92), (m + 21, 0), (m + 12, 0), (m + 7, 92), (m, top - 70), (m - 7, 92), (m - 12, 0)))
    s += "".join(f'<path fill="{c}" d="{box(x + a, deck + 2, 15, 6)}{box(x + a + 3, deck + 7, 8, 5)}"/>' for a, c in ((130, "#d9604a"), (246, "#fffaf0"), (418, "#e6a32e"), (560, "#2f7f7a"), (640, "#fffaf0"), (866, "#d9604a"), (930, "#e6a32e")))
    for a, c in ((180, "#d9604a"), (566, "#2f7f7a"), (952, "#e6a32e")):  # fishing boats with their flags
        s += f'<path fill="{c}" d="M{at(x + a, H - 22)}h62q-6 14 -16 14h-32q-10 0 -14 -14z"/>' + line(f"M{at(x + a + 26, H - 22)}v-34M{at(x + a + 44, H - 22)}v-20", 2, "e") + f'<path fill="#fffaf0" d="{poly((x + a + 27, 56), (x + a + 40, 51), (x + a + 27, 46))}"/>'
    return s


def church(x):
    """The church on its hill at Bandra: two spires and a round window."""
    s = path(f"M{at(x - 60, H)}Q{at(x + 40, H - 46, x + 70, H - 44)}T{at(x + 230, H)}z", "gr")
    s += path(box(x + 40, 40, 66, 76) + poly((x + 40, 116), (x + 73, 150), (x + 106, 116)), "c")
    for a in (22, 100):
        s += path(box(x + a, 38, 25, 118) + poly((x + a - 3, 156), (x + a + 12.5, 218), (x + a + 28, 156))) + path(arch(x + a + 12.5, 118, 9, 26) + arch(x + a + 12.5, 66, 9, 26), "w") + line(f"M{at(x + a + 12.5, H - 216)}v-14m-4 5h8", 2.2, "b")
    return s + path(disc(x + 73, 108, 9) + arch(x + 73, 42, 17, 36), "w")


def chawl(x, w=236, floors=4):
    """A chawl: one long balcony on every floor, washing, a tiled roof."""
    h = floors * 34
    s = path(box(x, 0, w, h)) + path(poly((x - 10, h), (x + 12, h + 28), (x + w - 12, h + 28), (x + w + 10, h)), "r") + line("".join(f"M{at(x - 6, H - h - 7 - k * 7)}h{w + 12}" for k in range(3)), 1.2, "e", ' opacity=".5"')
    for f in range(floors):
        y = f * 34
        s += path("".join(arch(x + 18 + i * 25, y + 4, 11, 21) for i in range(int(w / 25))), "w") + line(f"M{at(x - 5, H - y - 2)}h{w + 10}", 3, "l") + line(f"M{at(x - 3, H - y - 9)}h{w + 6}", 12, "l", ' stroke-dasharray="1.6 5"')
    return s + laundry(x + 20, 101, 74, 1) + laundry(x + 128, 67, 82, 4) + laundry(x + 34, 33 + 34 * 3, 60, 6)


def kites(x):
    s = ""
    for a, y, c, q in ((0, 300, "#d9604a", 1), (74, 352, "#2f7f7a", -1), (150, 276, "#e6a32e", 1)):
        s += f'<path fill="{c}" d="{poly((x + a, y + 15), (x + a + 12, y), (x + a, y - 17), (x + a - 12, y))}"/>' + line(f"M{at(x + a, H - y + 17)}q{n(-26 * q)} 60 {n(18 * q)} 150", .9, "e", ' opacity=".55"')
    return s


def airport(x):
    """The tower of the airport, and the metro on its viaduct."""
    s = path(poly((x + 60, 0), (x + 66, 170), (x + 86, 170), (x + 92, 0)) + poly((x + 52, 170), (x + 42, 204), (x + 110, 204), (x + 100, 170)) + box(x + 50, 204, 52, 7) + box(x + 74, 211, 4, 34)) + line(f"M{at(x + 48, H - 188)}h56", 13, "w", ' stroke-dasharray="9 2.5"')
    s += path(f"M{at(x + 150, H)}v-60q90 -46 190 -6v66z", "c") + windows(x + 160, 12, 170, 44, 14, 5, 22, 34)
    y, a = 104, x + 130
    s += path("".join(box(a + i * 96, 0, 13, y) + poly((a + i * 96 - 14, y), (a + i * 96, y - 18), (a + i * 96 + 13, y - 18), (a + i * 96 + 27, y)) for i in range(5)) + box(a - 40, y, 520, 13), "e")
    s += f'<path fill="#fffaf0" d="M{at(a + 20, H - y - 15)}v-31q0 -4 4 -4h318q22 2 30 35z"/><path fill="#2f7f7a" d="{box(a + 20, y + 18, 350, 6)}"/>' + line(f"M{at(a + 28, H - y - 38)}h316", 12, "e", ' stroke-dasharray="19 5"')
    return s


def glass(x):
    """Towers of Goregaon and Malad, one of them still growing under its crane."""
    s = path(f"M{at(x, H)}v-262q32 -28 64 0v262z", "c") + windows(x + 7, 12, 50, 246, 50, 9, 4, 11) + block(x + 76, 60, 210, "b", 16) + path(box(x + 150, 0, 66, 246) + poly((x + 150, 246), (x + 183, 284), (x + 216, 246)), "c") + windows(x + 157, 12, 52, 228, 9, 5, 5, 11)
    s += path(box(x + 236, 0, 62, 150), "b") + line("".join(f"M{at(x + 232, H - 14 - k * 17)}h70" for k in range(12)) + f"M{at(x + 240, H)}v-216m18 0v216m18 0v-216m18 0v216", 3, "b")
    return s + line(f"M{at(x + 320, H)}v-296M{at(x + 268, H - 276)}h136M{at(x + 320, H - 306)}L{at(x + 270, H - 276)}M{at(x + 320, H - 306)}L{at(x + 398, H - 276)}M{at(x + 286, H - 276)}v40", 3, "r") + path(box(x + 390, 262, 16, 14) + box(x + 279, 226, 14, 10), "e")


def pagoda(x):
    """The hills of the national park, and the golden pagoda at Gorai."""
    s = path(f"M{at(x - 90, H)}Q{at(x + 40, H - 150, x + 150, H - 118)}Q{at(x + 260, H - 214, x + 372, H - 132)}Q{at(x + 470, H - 120, x + 560, H)}z", "gr")
    c, g = x + 610, "#e6a32e"
    s += f'<path fill="{g}" d="{box(c - 74, 0, 148, 16)}{box(c - 58, 16, 116, 13)}M{at(c - 52, H - 29)}q2 -58 34 -76q12 -8 14 -52q2 -30 4 -42q2 12 4 42q2 44 14 52q32 18 34 76z"/><path fill="#000" opacity=".12" d="M{at(c + 6, H - 199)}q0 12 -2 0q2 74 14 94q26 18 28 76h6q-2 -58 -34 -76q-12 -8 -14 -52z"/>'
    return s + line(f"M{at(c - 44, H - 58)}h88M{at(c - 33, H - 86)}h66M{at(c - 13, H - 118)}h26", 3, "s2", ' opacity=".6"') + "".join(tree(x + a, r) for a, r in ((-40, 22), (470, 24), (720, 20)))


def fort(x):
    """The creek with its railway bridge, and the walls of the sea fort at Vasai."""
    s = f'<path fill="var(--sea)" d="{box(x, 0, 470, 34)}"/>' + line("".join(f"M{at(x + 20 + R.random() * 400, H - 6 - R.random() * 22)}h{n(14 + R.random() * 30)}" for _ in range(11)), 2, "w", ' opacity=".5" stroke-linecap="round"')
    s += path("".join(box(x + 10 + i * 110, 0, 14, 62) for i in range(5))) + line(f"M{at(x, H - 62)}H{n(x + 470)}M{at(x, H - 112)}H{n(x + 470)}" + "".join(f"M{at(x + 14 + i * 55, H - 62)}l27.5 -50l27.5 50" for i in range(8)), 4)
    f = x + 480
    s += path(poly((f, 0), (f + 8, 108), (f + 64, 108), (f + 72, 0)) + "".join(box(f + 6 + i * 16, 108, 10, 9) for i in range(4)) + box(f + 60, 0, 190, 74) + "".join(box(f + 74 + i * 17, 74, 10, 8) for i in range(10)) + poly((f + 236, 0), (f + 242, 126), (f + 262, 118), (f + 268, 132), (f + 286, 124), (f + 292, 0)), "c")
    return s + path(arch(f + 150, 0, 34, 48) + arch(f + 36, 52, 9, 24) + arch(f + 264, 70, 11, 28) + arch(f + 100, 34, 9, 18) + arch(f + 204, 34, 9, 18), "e") + palm(f + 318, 120, 14) + palm(f + 346, 88, -12)


def temple_hill(x):
    """The hill over Virar with its long steps, and the temple on top."""
    s = path(f"M{at(x, H)}Q{at(x + 130, H - 60, x + 210, H - 196)}Q{at(x + 246, H - 236, x + 330, H - 226)}Q{at(x + 430, H - 196, x + 520, H - 90)}T{at(x + 700, H)}z", "gr")
    s += line(f"M{at(x + 178, H)}L{at(x + 230, H - 46)}L{at(x + 196, H - 82)}L{at(x + 262, H - 126)}L{at(x + 228, H - 160)}L{at(x + 282, H - 196)}L{at(x + 300, H - 226)}", 5, "l", ' stroke-dasharray="3 2"')
    c = x + 310
    s += path(box(c - 40, 222, 80, 34) + poly((c - 24, 256), (c - 15, 300), (c - 5, 322), (c + 5, 322), (c + 15, 300), (c + 24, 256)) + poly((c - 42, 256), (c - 34, 276), (c - 26, 256)) + poly((c + 26, 256), (c + 34, 276), (c + 42, 256)), "l")
    return s + path(arch(c, 222, 14, 24) + arch(c - 26, 222, 9, 17) + arch(c + 26, 222, 9, 17), "e") + line(f"M{at(c, H - 320)}v-34", 2.4, "e") + f'<path fill="#e6782e" d="{poly((c, 354), (c + 25, 345), (c, 336))}"/>' + "".join(tree(x + a, r) for a, r in ((70, 20), (560, 26), (610, 20)))


def middle():
    x, s = 540, "".join(tree(40 + i * 96, r) for i, r in enumerate((26, 20, 30, 22, 26))) + block(70, 60, 150) + block(142, 78, 118, "c") + block(262, 66, 176, "b", 12) + block(340, 84, 134, "c") + tree(484, 34)
    s += clock_tower(x) + tree(x + 232, 30) + tree(x + 284, 22); x += 330
    s += sea_front(x) + lamps(x - 6, 480); x += 500
    s += block(x, 58, 172) + block(x + 66, 70, 128, "c"); x += 160
    s += wash_place(x) + tree(x + 318, 24); x += 372
    s += mill(x); x += 330
    s += block(x, 64, 196, "b", 14) + block(x + 72, 54, 146, "c") + tree(x + 150, 26); x += 210
    s += sea_link(x); x += 1130
    s += church(x + 40); x += 300
    s += chawl(x) + palm(x + 268, 128) + palm(x + 296, 98, -14) + kites(x + 200); x += 350
    s += airport(x); x += 640
    s += glass(x); x += 440
    s += pagoda(x); x += 760
    s += fort(x); x += 850
    s += temple_hill(x); x += 690
    return s, x


def far(width):
    """Towers in the haze, and the hills behind them."""
    d, x = f"M0 {H}", 0
    while x < width * .72:
        w, h = R.randint(22, 58), int(90 + 150 * R.random() ** 1.6 * (1.25 - abs(x / width - .33)))
        d += f"V{H - h}h{w // 3}v-{R.choice((0, 0, 8, 16))}h{w // 3}V{H - h}h{w - 2 * (w // 3)}"
        x += w
        if R.random() < .4:
            g = R.randint(8, 30); d += f"V{H - 60}h{g}"; x += g
    d += f"V{H}z"
    return path(f"M{n(width * .42)} {H}Q{n(width * .6)} {H - 260} {n(width * .74)} {H - 150}T{n(width * .9)} {H - 190}T{n(width)} {H - 120}V{H}z", "f2") + path(d, "f")


def near():
    """Right beside the track, and again and again: masts with their wires, bushes, a wall, a signal."""
    w, t = 1200, 190
    y = lambda v: t - v
    s = f'<path fill="var(--n)" d="M0 {t}V{y(22)}q40 -20 82 -4q30 -24 66 -2q44 -16 78 6h214q22 -26 58 -10q34 -22 70 4h206q30 -24 64 -6q40 -26 84 2h278V{t}z"/>'
    s += f'<path fill="none" stroke="var(--n)" stroke-width="4" d="{"".join(f"M{150 + i * 300} {t}V8M{150 + i * 300} 26h-52M{150 + i * 300} 48l-46 -20" for i in range(4))}"/>'
    s += f'<path fill="none" stroke="var(--n)" stroke-width="1.6" d="{"".join(f"M{i * 300 - 198} 27q150 16 300 0M{i * 300 - 198} 40h300M{i * 300 - 198 + 75} 33v7m75 -5v5m75 -7v7" for i in range(5))}"/>'
    s += f'<path fill="none" stroke="var(--n)" stroke-width="5" d="M640 {t}V72"/><path fill="var(--n)" d="M630 78h20v-38q-10 -10 -20 0z"/><circle cx="640" cy="46" r="4.6" fill="#5fd38a"/><circle cx="640" cy="62" r="4" fill="#5b3a3a"/>'
    return w, t, s


def train():
    """Three coaches of a local, white and purple, its doors open as always."""
    L, h, s = 520, 112, ""
    dark, white, purple = "#252a44", "#f4efe6", "#6a4a94"
    for c in range(3):
        x, front = c * (L + 6), c == 2
        nose = f"M{x} 98V22q0 -8 8 -8h{L - 46}q22 1 29 26l9 34v18q0 6 -8 6z" if front else f"M{x} 98V22q0 -8 8 -8h{L - 16}q8 0 8 8v76z"
        s += f'<path fill="{dark}" d="M{x + 30} 98h{L - 60}v9h-{L - 60}z"/>' + f'<path fill="{white}" d="{nose}"/>'
        s += f'<path fill="{purple}" d="M{x} 70h{L - 1 if front else L}v18h-{L - 1 if front else L}zM{x + 8} 14h{L - (56 if front else 16)}v6h-{L - (56 if front else 16)}z"/><path fill="#e6a32e" d="M{x} 66h{L - 3 if front else L}v2.6h-{L - 3 if front else L}z"/>'
        s += "".join(f'<path fill="#8b8f9c" d="M{x + 60 + i * 90} 14v-5h34v5z"/>' for i in range(4 if front else 5))
        doors = (70, 214, 358)
        s += f'<path fill="{dark}" d="{"".join(f"M{x + d} 92V28h44v64z" for d in doors)}"/>'
        s += f'<path fill="none" stroke="var(--t)" stroke-width="22" stroke-dasharray="19 5" d="M{x + 14} 46h48M{x + 122} 46h84M{x + 266} 46h84M{x + 410} 46h{28 if front else 96}"/>'
        s += f'<path fill="none" stroke="{white}" stroke-width="1.3" d="{"".join(f"M{x + a} {q}h{b}" for a, b in ((14, 48), (122, 84), (266, 84), (410, 28 if front else 96)) for q in (41, 46, 51))}"/>'
        for k, d in enumerate(doors):  # people in the doors, one of them in the wind
            for j, (p, q) in enumerate(((11, 0), (29, 3)) if (c + k) % 3 else ((9, 2), (22, 0), (35, 4))):
                shirt = ("#e6a32e", "#d9604a", "#7fb2c4", "#fffaf0", "#2f7f7a", "#c98bb0")[(c * 5 + k * 3 + j * 2) % 6]
                X = x + d + p
                s += f'<circle cx="{X}" cy="{45 + q}" r="4.6" fill="#8d5a3c"/><path fill="#1c1c28" d="M{X - 4.8} {44 + q}a4.8 4.8 0 0 1 9.6 0z"/><path fill="{shirt}" d="M{X - 6} {70 + q}v-13q0 -6 6 -6t6 6v13z"/><path fill="#3a4060" d="M{X - 5} {70 + q}h10v{22 - q}h-10z"/>'
            s += f'<path fill="none" stroke="#c9c3b6" stroke-width="2" d="M{x + d + 22} 28v64"/>'
        if front:
            e = x + L
            s += f'<path fill="{dark}" d="M{e - 74} 28h22v60h-22zM{e - 44} 30h16q9 2 13 18l3 12h-32z"/><path fill="#ffd36b" d="M{e - 9} 76h8v7h-8z"/><path fill="{dark}" d="M{e - 12} 94h16v7h-16z"/>'
        for b in (62, L - 104):
            s += f'<path fill="#1c2036" d="M{x + b - 10} 98h64v6h-64z"/>' + "".join(f'<circle cx="{x + b + q}" cy="105" r="8.5" fill="#1c2036"/><circle cx="{x + b + q}" cy="105" r="3.4" fill="#7c8090"/>' for q in (5, 39))
        if c == 1:
            s += f'<path fill="none" stroke="{dark}" stroke-width="3" d="M{x + 138} 14h30M{x + 142} 14l24 -20l-24 -18M{x + 122} -24h40"/>'
    return 3 * L + 12, h, s


def waiting():
    """Those who wait on the platform, seen against the light."""
    head = lambda x, h, r: f'<circle cx="{x}" cy="{r - h}" r="{r}"/><path d="M{x - 3.4} {r - h}h6.8v{r + 7}h-6.8z"/>'

    def man(x, h, more=""):
        top, hip = 21 - h, round(-h * .47)
        return head(x, h, 8.6) + f'<path d="M{x - 13} {hip}V{top + 11}q0 -11 10 -11h6q10 0 10 11V{hip}l-1.5 {-hip}h-9l-1.6 {round(hip * .8)}l-1.8 {-round(hip * .8)}h-9z"/>{more}'

    def sari(x, h):
        top = 21 - h
        return head(x, h, 8.2) + f'<circle cx="{x - 9}" cy="{11 - h}" r="4.8"/><path d="M{x - 11} {top + 9}q1 -9 9 -9h5q8 0 9 9l1 22q1 10 5 {round(h * .3)}l5 {h - 52 - round(h * .3)}h-42l4 {round(h * .3) - h + 52}q3 -14 3 -32z"/><path d="M{x + 8} {top + 2}q14 16 11 52l-9 2z"/>'
    paper = '<path d="M50 -88l38 -11l4 27l-38 11z"/><path d="M68 -101l14 22l-7 5l-14 -20z"/>'
    bag = '<path d="M23 -101l9 44h-6l-8 -34z"/><path d="M20 -58h22v27h-22zM26 -58v-6h10v6h-3v-3h-4v3z"/>'
    child = '<circle cx="158" cy="-73" r="7.6"/><path d="M155.500 -72h5v12h-5zM147 0l1 -50q0 -13 9 -13h3q9 0 9 13l1 50h-9l-2.500 -26l-2.500 26z"/><path d="M144 -60h8v27h-8zM139 -66l8 6l-6 -24l-5 2z"/>'
    return 176, 140, man(14, 130, bag) + man(66, 137, paper) + sari(118, 124) + child


def name():
    """The letters of the name as shapes, so that they stand there before any font has come."""
    from fontTools.pens.boundsPen import BoundsPen
    from fontTools.pens.svgPathPen import SVGPathPen
    from fontTools.pens.transformPen import TransformPen
    from fontTools.ttLib import TTFont
    f = TTFont(ROOT / "web/node_modules/@fontsource/young-serif/files/young-serif-latin-400-normal.woff2")
    glyphs, cmap, k, x = f.getGlyphSet(), f.getBestCmap(), 400 / f["head"].unitsPerEm, 0
    pen, b = SVGPathPen(glyphs, ntos=lambda v: str(round(v))), BoundsPen(glyphs)
    for c in "Unscriptia":
        g = glyphs[cmap[ord(c)]]
        for p in (pen, b):
            g.draw(TransformPen(p, (k, 0, 0, -k, x, 0)))
        x += g.width * k
    q = [math.floor(v) if i < 2 else math.ceil(v) for i, v in enumerate(b.bounds)]
    return f'<svg class="name" viewBox="{q[0]} {q[1]} {q[2] - q[0]} {q[3] - q[1]}" aria-hidden="true"><path fill="var(--ink)" d="{pen.getCommands()}"/></svg>'


def draw():
    """The whole picture, as it goes into the page."""
    mid, w = middle()
    F = 2600
    nw, nh, ns = near()
    tw, th, ts = train()
    pw, ph, ps = waiting()

    def svg(k, vb, body, high=0):
        """high: how tall it stands on the page, in parts of --h. Its width is said as well, since not every browser finds it by itself."""
        w, h = map(float, vb.split()[2:])
        size = f' style="width:calc(var(--h)*{n(round(high * w / h, 4))})"' if high else ""
        return f'<svg{f' class="{k}"' if k else ""} viewBox="{vb}"{size} aria-hidden="true">{body}</svg>'
    stars = "".join(f"M{x} {y}h.1" for x, y in ((R.randint(0, 1600), R.randint(0, 420)) for _ in range(90)) if not (460 < x < 1140 and 60 < y < 250))  # none behind the name
    html = f"""<!-- Drawn by tools/page/arrive.py. Change it there. -->
<div id="arrive" role="progressbar" aria-label="The city is loading" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">
<style>{Path(__file__).with_name('arrive.css').read_text()}</style>
<div class="sky"><svg class="stars" viewBox="0 0 1600 500" preserveAspectRatio="xMidYMin slice" aria-hidden="true"><path d="{stars}" stroke="#fff6dc" stroke-width="3" stroke-linecap="round"/></svg><i class="sun"></i></div>
<div class="far">{svg('', f'0 0 {F} {H + LOW}', far(F), 1.16)}</div>
<svg class="plane" viewBox="0 0 120 40" aria-hidden="true"><path fill="var(--c)" d="M4 6l10 0l12 13h62q22 1 28 8q-6 6 -28 6h-74q-4 -2 -5 -8z"/><path fill="var(--b)" d="M46 26h26l-26 13h-9z"/><path stroke="var(--w)" stroke-width="3" stroke-dasharray="3 4" d="M34 23h56"/></svg>
<div class="mid">{svg('', f'0 0 {n(w)} {H + LOW}', path(f"M0 {H - 2}H{n(w)}V{H + LOW}H0z", "gr") + mid, 1.16)}</div>
<div class="near">{svg('', f'0 0 {nw} {nh}', ns, .5)}{svg('', f'0 0 {nw} {nh}', '<use href="#nearby"/>', .5)}{svg('', f'0 0 {nw} {nh}', '<use href="#nearby"/>', .5)}{svg('', f'0 0 {nw} {nh}', '<use href="#nearby"/>', .5)}</div>
<div class="train"><div>{svg('', f'0 -28 {tw + 12} {th + 30}', ts, .37)}<i class="beam"></i></div></div>
<div class="edge"><i class="rail"></i>{svg('family', f'0 -140 {pw} 140', ps, .47)}
<div class="board"><p><small id="arrive-what">Next station</small><b id="arrive-where">Churchgate</b></p><p><small id="arrive-time">Mumbai</small><b><span id="arrive-much">0</span>%</b></p></div>
<div class="route"><i class="way"><i></i></i><i class="halts"></i><i class="mark"><i></i></i><span>Churchgate</span><span>Virar</span></div>
<p class="late">This takes longer than it should. <a href="">Load the page again</a></p></div>
<div class="title">{name()}<p>A living Mumbai where nobody writes the script.</p><a class="signature" href="https://rg27.in" target="_blank" rel="noopener">Made by <b>RG27</b></a></div>
</div>
"""
    return html.replace("\n#arrive", "#arrive").replace(ns, f'<g id="nearby">{ns}</g>', 1)


if __name__ == "__main__":
    import brotli
    page = draw()
    (ROOT / "web/arrive.html").write_text(page)
    print(len(page), "letters, packed", len(brotli.compress(page.encode())))
