"""Draws the metal of the aluminium theme, and the coat of paint on the rugged one. Needs numpy and Pillow.

    /private/tmp/claude-501/s/090660392922/scratchpad/venv/bin/python scripts/surfaces.py <folder>

metal-*.png  seamless aluminium: blasted (what the theme uses), brushed, spun-fine
"""
import sys
from pathlib import Path
import numpy as np
from PIL import Image

out = Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
N = 512

def noise(sx, sy, seed):
    """Gaussian noise blurred by sx, sy pixels. Blurred in frequency space, so its edges meet."""
    fy, fx = np.meshgrid(np.fft.fftfreq(N), np.fft.fftfreq(N), indexing="ij")
    f = np.fft.fft2(np.random.default_rng(seed).normal(size=(N, N)))
    n = np.fft.ifft2(f * np.exp(-2 * np.pi**2 * ((fx * sx) ** 2 + (fy * sy) ** 2))).real
    return (n - n.mean()) / n.std()

def metal(name, grain, base=(214, 216, 215)):
    px = np.clip(np.array(base)[None, None] + grain[..., None], 0, 255).round().astype("uint8")
    Image.fromarray(px).quantize(32, dither=Image.Dither.NONE).save(out / f"metal-{name}.png", optimize=True)

# Blasted with glass beads, then anodised: tiny pits, lit from above, so each has a bright and a dark lip.
pits = noise(.8, .8, 1)
metal("blasted", (np.roll(pits, 1, 0) - pits) * 3.4 + noise(2.2, 2.2, 2) * 1.5)
metal("brushed", noise(70, .45, 3) * 3.6 + noise(18, .4, 4) * 2.2 + noise(.5, .5, 5) * .8)
metal("fine", noise(26, .5, 6) * 1.7 + noise(.7, .7, 7) * 1.7)

# Powder coat: no grain, but a soft orange-peel skin with fine speckles, over cast metal.
peel = noise(2.6, 2.6, 8)
metal("coat", (np.roll(peel, 2, 0) - peel) * 3 + noise(.7, .7, 9) * 1.9, (60, 70, 48))
