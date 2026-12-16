"""The one fixed view: from above the Champs-Élysées, looking towards Grande Armée. Shared by every art script and by src/view.ts."""
import math
W, H, CX, CY = 1280, 800, 640, 420
PX, PY, PZ = 3.0, 2.25, 2.0              # pixels per metre: across, away, up
U = math.radians(154); R = U - math.pi / 2  # world directions of screen up and screen right
SUN = math.radians(10); ALT = math.radians(36)  # June, about 8 am
