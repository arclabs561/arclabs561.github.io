# Writes metal.webp next to this file: an original, tileable 256x256 brushed-steel
# texture for the port chrome. No inputs besides the seed (1977).
# Run: python3 -I make-metal.py   (needs numpy and Pillow)
import pathlib
import numpy as np
from PIL import Image

rng = np.random.default_rng(1977)
W = H = 256

def tile_noise(cell_x, cell_y):
    # Periodic value noise with smoothstep-bilinear interpolation, so it tiles.
    gy, gx = H // cell_y, W // cell_x
    g = rng.standard_normal((gy, gx))
    y = np.arange(H) / cell_y; x = np.arange(W) / cell_x
    y0 = np.floor(y).astype(int); x0 = np.floor(x).astype(int)
    fy = (y - y0)[:, None]; fx = (x - x0)[None, :]
    fy = fy * fy * (3 - 2 * fy); fx = fx * fx * (3 - 2 * fx)
    a = g[y0 % gy][:, x0 % gx]; b = g[y0 % gy][:, (x0 + 1) % gx]
    c = g[(y0 + 1) % gy][:, x0 % gx]; d = g[(y0 + 1) % gy][:, (x0 + 1) % gx]
    return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy

streak = 0.5 * tile_noise(64, 2) + 0.3 * tile_noise(128, 1) + 0.2 * tile_noise(16, 1)  # brushing
fine = rng.standard_normal((H, W))                                                     # grain
grunge = np.clip(tile_noise(32, 32) * 0.6 + tile_noise(64, 64) * 0.4, -0.4, 3.0)       # stains
L = 82 + 19 * streak + 3 * fine - 7 * np.clip(grunge, 0, None) + 3 * np.clip(-grunge, 0, None)
L[rng.random((H, W)) < 0.0025] -= 28                                                   # pits
L = np.clip(L, 0, 255); g = np.clip(grunge, 0, None)
rgb = np.stack([L + 1.0 * g, L + 0.5 * g, L - 2.5 * g], -1)                            # warm grime
out = pathlib.Path(__file__).with_name('metal.webp')
Image.fromarray(np.clip(rgb, 0, 255).astype('uint8')).save(out, quality=82, method=6)
