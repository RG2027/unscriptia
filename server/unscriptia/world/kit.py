"""The parts kit: everything an agent can add to the town. The code sets the costs, never a model."""

# kind: (site, coins, wood, town minutes to build, may sell things)
KIT = {
    "stall": ("plot", 20, 2, 20, True), "shop": ("plot", 45, 4, 35, True),
    "workshop": ("plot", 45, 4, 35, True), "school": ("plot", 50, 5, 40, False),
    "gallery": ("plot", 45, 4, 35, True), "stage": ("plot", 30, 3, 25, False),
    "garden": ("plot", 15, 1, 20, True), "pavilion": ("plot", 30, 3, 25, False),
    "bridge": ("bridge", 40, 5, 45, False), "bench": ("nook", 6, 1, 8, False),
    "sign": ("nook", 4, 1, 5, False), "statue": ("nook", 18, 1, 25, False),
    "lamp": ("nook", 8, 1, 8, False), "flowers": ("nook", 5, 0, 8, False),
    "tree": ("nook", 5, 0, 8, False), "noticeboard": ("nook", 10, 1, 10, False),
    "table": ("nook", 8, 1, 8, False), "newsstand": ("nook", 12, 1, 12, True),
    "club": ("nook", 6, 1, 10, False),
}
WORDS = {"flowers": "flower bed", "lamp": "street lamp", "noticeboard": "notice board"}
COLORS = {"red": "#b8483a", "orange": "#d2773a", "yellow": "#dfae4c", "green": "#6f8f56", "blue": "#4f7a94",
          "purple": "#7d6390", "pink": "#cf8a86", "white": "#efe3cd", "brown": "#8a6246", "teal": "#4c8a80"}


def a(kind):
    """A thing in plain words: a flower bed, a bench."""
    return f"a {WORDS.get(kind, kind)}"
