"""The parts kit: everything an agent can add to the town. The code sets the costs, never a model."""

# kind: (site, rupees, wood, town minutes to build, may sell things)
KIT = {
    "stall": ("plot", 2000, 2, 20, True), "shop": ("plot", 4500, 4, 35, True),
    "workshop": ("plot", 4500, 4, 35, True), "school": ("plot", 5000, 5, 40, False),
    "gallery": ("plot", 4500, 4, 35, True), "stage": ("plot", 3000, 3, 25, False),
    "garden": ("plot", 1500, 1, 20, True), "pavilion": ("plot", 3000, 3, 25, False),
    "bench": ("nook", 600, 1, 8, False),
    "sign": ("nook", 400, 1, 5, False), "statue": ("nook", 1800, 1, 25, False),
    "lamp": ("nook", 800, 1, 8, False), "flowers": ("nook", 500, 0, 8, False),
    "tree": ("nook", 500, 0, 8, False), "noticeboard": ("nook", 1000, 1, 10, False),
    "table": ("nook", 800, 1, 8, False), "newsstand": ("nook", 1200, 1, 12, True),
    "club": ("nook", 600, 1, 10, False),
}
WORDS = {"flowers": "flower bed", "lamp": "street lamp", "noticeboard": "notice board"}
COLORS = {"red": "#b8483a", "orange": "#d2773a", "yellow": "#dfae4c", "green": "#6f8f56", "blue": "#4f7a94",
          "purple": "#7d6390", "pink": "#cf8a86", "white": "#efe3cd", "brown": "#8a6246", "teal": "#4c8a80"}


def a(kind):
    """A thing in plain words: a flower bed, a bench."""
    return f"a {WORDS.get(kind, kind)}"
