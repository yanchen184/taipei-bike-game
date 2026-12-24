"""把 docs/realistic-assets.md 列出的 CC0 原始檔合成遊戲用的 webp 貼圖。

用法：python scripts/realistic/textures.py <原始檔資料夾> <輸出資料夾>
"""
import re
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

Image.MAX_IMAGE_PIXELS = None
SRC, OUT = Path(sys.argv[1]), Path(sys.argv[2])
RNG = np.random.default_rng(7)

# 立面圖塊：寬 12 m、高兩層 6.4 m；窗戶座標與 src/render/realistic/facade.ts 相同（公尺，左下角為原點）
FACADE_M = (12.0, 6.4)
FACADE_PX = (2048, 1024)
FLOOR = 3.2
WINDOWS = [(0.7, 2.3, 0.95, 1.55), (3.6, 0.8, 1.55, 0.7), (5.0, 2.0, 0.95, 1.55), (7.9, 0.8, 1.55, 0.7), (9.2, 2.1, 0.95, 1.55)]


def acg(name: str, kind: str, size: tuple[int, int] | None = None, res: str = "1K") -> np.ndarray:
    folder = SRC / "tex" / ("F2K" if res == "2K" else name)
    path = folder / f"{name}_{res}-JPG_{kind}.jpg"
    if kind == "AmbientOcclusion" and not path.exists():
        return np.ones((*(size or (1024, 1024))[::-1], 3), np.float32)
    im = Image.open(path).convert("RGB")
    return np.asarray(im.resize(size, Image.LANCZOS) if size else im, dtype=np.float32) / 255


def save(name: str, a: np.ndarray, quality: int) -> None:
    im = Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8))
    im.save(OUT / f"{name}.webp", quality=quality, method=6)


def tile_to(a: np.ndarray, h: int, w: int) -> np.ndarray:
    return np.tile(a, (h // a.shape[0] + 1, w // a.shape[1] + 1, 1))[:h, :w]


def noise(h: int, w: int, cells: int) -> np.ndarray:
    """可重複拼接的平滑雜訊，值域 0–1"""
    g = RNG.random((cells, cells)).astype(np.float32)
    g = np.pad(g, 2, mode="wrap")
    im = np.asarray(Image.fromarray(g).resize((w * (cells + 4) // cells, h * (cells + 4) // cells), Image.BICUBIC))
    y0, x0 = 2 * h // cells, 2 * w // cells
    return np.clip(im[y0 : y0 + h, x0 : x0 + w], 0, 1)


def normals_from_height(height: np.ndarray, strength: float) -> np.ndarray:
    dx = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) * strength
    dy = (np.roll(height, 1, 0) - np.roll(height, -1, 0)) * strength
    n = np.stack([-dx, -dy, np.ones_like(height)], -1)
    return n / np.linalg.norm(n, axis=-1, keepdims=True) * 0.5 + 0.5


def orm(rough: np.ndarray, ao: np.ndarray, metal: float = 0) -> np.ndarray:
    return np.stack([ao, rough, np.full_like(rough, metal)], -1)


def surface(out: str, name: str, size: int, gain=(1.0, 1.0, 1.0), rough_add: float = 0, q: int = 78) -> None:
    s = (size, size)
    save(f"{out}-color", acg(name, "Color", s) * np.array(gain, np.float32), q)
    save(f"{out}-normal", acg(name, "NormalGL", s), 80)
    save(f"{out}-orm", orm(np.clip(acg(name, "Roughness", s)[..., 0] + rough_add, 0, 1), acg(name, "AmbientOcclusion", s)[..., 0]), 72)


def glass_panes() -> list[np.ndarray]:
    a = acg("Facade018A", "Color", res="2K")
    out = []
    for r in range(5):
        for k in range(5):
            x, y = 218 + round(341.3 * k), 222 + round(341.3 * r)
            out.append(a[y + 16 : y + 212, x + 16 : x + 228])
    return out


def facade(out: str, wall: np.ndarray, wall_n: np.ndarray, wall_r: np.ndarray, dirt_gain: float) -> None:
    w, h = FACADE_PX
    ppx, ppy = w / FACADE_M[0], h / FACADE_M[1]
    color, normal = wall.copy(), wall_n.copy()
    rough, ao, height = wall_r.copy(), np.ones((h, w), np.float32), np.zeros((h, w), np.float32)
    streaks = 1 - np.asarray(Image.fromarray((tile_to(acg("CorrugatedSteel003", "Color"), h, w) * 255).astype(np.uint8)).convert("L"), np.float32) / 255
    drip = np.zeros((h, w), np.float32)
    panes = glass_panes()
    order = RNG.permutation(len(panes))
    for f in range(2):
        for k, (x, ww, y, hh) in enumerate(WINDOWS):
            x0, x1 = round(x * ppx), round((x + ww) * ppx)
            y1 = h - round((f * FLOOR + y) * ppy)
            y0 = y1 - round(hh * ppy)
            pane = Image.fromarray((panes[order[(f * 5 + k) % len(order)]] * 255).astype(np.uint8)).resize((x1 - x0, y1 - y0), Image.LANCZOS)
            color[y0:y1, x0:x1] = np.asarray(pane, np.float32) / 255 * 0.8
            normal[y0:y1, x0:x1] = (0.5, 0.5, 1)
            rough[y0:y1, x0:x1] = 0.12
            height[y0:y1, x0:x1] = -1
            frame = np.zeros((h, w), bool)
            t = 9
            frame[y0:y1, x0 : x0 + t] = frame[y0:y1, x1 - t : x1] = frame[y0 : y0 + t, x0:x1] = frame[y1 - t : y1, x0:x1] = True
            for m in range(1, 2 if ww < 1 else 3 if ww < 2.2 else 4):
                c = x0 + (x1 - x0) * m // (2 if ww < 1 else 3 if ww < 2.2 else 4)
                frame[y0:y1, c - 4 : c + 4] = True
            color[frame] = (0.74, 0.75, 0.74)
            rough[frame] = 0.45
            height[frame] = -0.6
            sill = (slice(y1, y1 + 12), slice(x0 - 10, x1 + 10))
            color[sill] = (0.6, 0.59, 0.56)
            height[sill] = 0.6
            ao[y0 : y0 + 22, x0:x1] *= np.linspace(0.35, 1, 22)[:, None]
            color[y0 : y0 + 22, x0:x1] *= np.linspace(0.45, 1, 22)[:, None, None]
            low = min(h, y1 + 150)
            drip[y1 + 12 : low, x0 - 6 : x1 + 6] = np.linspace(1, 0, 150)[12 : 12 + low - y1 - 12, None]
        slab = h - round((f * FLOOR) * ppy)
        band = (slice(slab - 26, slab), slice(None))
        color[band] = acg("Concrete034", "Color", (w, 26)) * 0.78
        rough[band] = 0.85
        height[band] = 0.8
        ao[max(0, slab) : slab + 24] *= np.linspace(0.6, 1, 24)[: max(0, min(24, h - slab)), None] if slab < h else 1
        drip[slab : slab + 90] = np.maximum(drip[slab : slab + 90], np.linspace(0.6, 0, 90)[: max(0, min(90, h - slab)), None]) if slab < h else drip[slab : slab + 90]
    drip[0:90] = np.maximum(drip[0:90], np.linspace(0.6, 0, 90)[:, None])
    glass = rough < 0.2
    dirt = np.clip((drip * (0.35 + streaks * 1.5) + noise(h, w, 6) * 0.35 - 0.12) * dirt_gain, 0, 0.75)
    dirt[glass] *= 0.15
    color = color * (1 - dirt[..., None] * np.array([0.62, 0.68, 0.76], np.float32))
    soft = Image.fromarray(((height + 1) * 127).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.6))
    edges = normals_from_height(np.asarray(soft, np.float32) / 127, 1.6)
    mixed = np.clip(normal + edges - (0.5, 0.5, 1.0), 0, 1)
    save(f"{out}-color", color, 76)
    save(f"{out}-normal", mixed, 78)
    save(f"{out}-orm", orm(np.clip(rough + dirt * 0.4, 0, 1), ao), 70)


def facades() -> None:
    w, h = FACADE_PX
    t = (round(w / 10), round(h / 5))
    mosaic = acg("Tiles133B", "Color", t)
    grey = mosaic.mean(-1, keepdims=True)
    mosaic = grey * 0.88 + (mosaic - grey) * 0.25
    facade("facade-tile", tile_to(mosaic * np.array([1.0, 0.985, 0.94], np.float32), h, w), tile_to(acg("Tiles133B", "NormalGL", t), h, w), tile_to(acg("Tiles133B", "Roughness", t), h, w)[..., 0] * 0.8 + 0.18, 1.0)
    p = (w // 3, h // 2)
    plaster = np.clip(acg("Concrete034", "Color", p) * 1.12, 0, 1)
    facade("facade-plaster", tile_to(plaster, h, w), tile_to(acg("Concrete034", "NormalGL", p), h, w), np.full((h, w), 0.88, np.float32), 1.35)


def perspective(name: str, yaw: float, w: int, h: int, hfov: float = 74) -> np.ndarray:
    im = np.asarray(Image.open(SRC / "pano" / f"{name}.jpg").convert("RGB").resize((8192, 4096), Image.LANCZOS))
    t = np.tan(np.radians(hfov) / 2)
    x, y = np.meshgrid(np.linspace(-t, t, w), np.linspace(t * h / w, -t * h / w, h))
    lon = np.arctan2(x, 1) + np.radians(yaw)
    lat = np.arctan2(y, np.hypot(x, 1))
    ih, iw = im.shape[:2]
    return im[np.clip(((0.5 - lat / np.pi) * ih).astype(int), 0, ih - 1), (((lon / (2 * np.pi) + 0.5) % 1) * iw).astype(int) % iw] / np.float32(255)


def shops() -> None:
    """四個 6 m × 3.2 m 店面：三間開著（玻璃後是全景擷取的店內）、一間拉下鐵捲門"""
    uw, uh = 1024, 512
    atlas, rough = np.zeros((uh * 2, uw * 2, 3), np.float32), np.full((uh * 2, uw * 2), 0.7, np.float32)
    metal, glow = np.zeros_like(rough), np.zeros_like(rough)
    wall = tile_to(acg("Tiles133B", "Color", (205, 160)).mean(-1, keepdims=True) * np.array([0.62, 0.6, 0.56], np.float32), uh, uw)
    steel = np.asarray(Image.fromarray((acg("CorrugatedSteel003", "Color") * 255).astype(np.uint8)).resize((900, 420)), np.float32) / 255
    for i, (name, yaw) in enumerate([("witsand_woolshop", 128), ("comfy_cafe", 45), ("decor_shop", 172), (None, 0)]):
        u, r = wall.copy(), np.full((uh, uw), 0.6, np.float32)
        m, g = np.zeros((uh, uw), np.float32), np.zeros((uh, uw), np.float32)
        x0, x1, y0, y1 = 62, 962, 70, 500
        if name:
            u[y0:y1, x0:x1] = np.clip(perspective(name, yaw, x1 - x0, y1 - y0) * 1.05, 0, 1)
            r[y0:y1, x0:x1] = 0.1
            g[y0:y1, x0:x1] = 1
            for c in range(5):
                x = x0 + (x1 - x0 - 10) * c // 4
                u[y0:y1, x : x + 10], r[y0:y1, x : x + 10], g[y0:y1, x : x + 10] = (0.62, 0.63, 0.64), 0.35, 0
            for y in (y0, y1 - 22):
                u[y : y + 22 if y > 100 else y + 10, x0:x1], g[y : y + 22 if y > 100 else y + 10, x0:x1] = (0.55, 0.56, 0.57), 0
        else:
            slats = 0.72 + 0.28 * np.sin(np.arange(y1 - y0) / 14 * 2 * np.pi)[:, None, None]
            u[y0:y1, x0:x1] = np.asarray(Image.fromarray((steel * 255).astype(np.uint8)).resize((x1 - x0, y1 - y0)), np.float32) / 255 * slats * np.array([0.62, 0.68, 0.7], np.float32)
            r[y0:y1, x0:x1], m[y0:y1, x0:x1] = 0.5, 0.35
        u[:y0] *= np.linspace(0.55, 0.9, y0)[:, None, None]
        u[y1:] = 0.2
        row, col = divmod(i, 2)
        s = (slice(row * uh, (row + 1) * uh), slice(col * uw, (col + 1) * uw))
        atlas[s], rough[s], metal[s], glow[s] = u, r, m, g
    save("shops-color", atlas, 80)
    save("shops-orm", np.stack([glow, rough, metal], -1), 70)


def paint_wear() -> None:
    """標線的磨損遮罩：亮 = 漆還在"""
    h = acg("Road012A", "Displacement", (512, 512))[..., 0]
    h = (h - h.min()) / (h.max() - h.min())
    wear = np.clip(0.55 + h * 0.5 + noise(512, 512, 9) * 0.45 - noise(512, 512, 40) * 0.35, 0, 1)
    save("paint-wear", np.repeat(wear[..., None], 3, -1), 72)


def sky() -> None:
    im = Image.open(SRC / "sky.jpg").convert("RGB").resize((4096, 2048), Image.LANCZOS).crop((0, 0, 4096, 1024))
    im.save(OUT / "sky.webp", quality=82, method=6)


def grille() -> None:
    """鐵窗花格：白底為鐵條，黑底鏤空"""
    im = Image.new("L", (256, 256), 0)
    d = ImageDraw.Draw(im)
    for k in range(0, 256, 32):
        d.rectangle([k, 0, k + 5, 255], fill=255)
    for k in (0, 84, 168, 248):
        d.rectangle([0, k, 255, k + 7], fill=255)
    im.save(OUT / "grille.webp", lossless=True)


def air_conditioner() -> None:
    """冷氣室外機正面：外殼、風扇網罩、葉片"""
    im = Image.new("RGB", (256, 192), (205, 203, 194))
    d = ImageDraw.Draw(im)
    d.rectangle([2, 2, 253, 189], outline=(150, 148, 140), width=3)
    c, r = (96, 96), 78
    d.ellipse([c[0] - r, c[1] - r, c[0] + r, c[1] + r], fill=(38, 39, 40))
    for k in range(5):
        d.pieslice([c[0] - 66, c[1] - 66, c[0] + 66, c[1] + 66], k * 72, k * 72 + 40, fill=(82, 84, 85))
    for q in range(12, r + 1, 11):
        d.ellipse([c[0] - q, c[1] - q, c[0] + q, c[1] + q], outline=(170, 169, 163), width=2)
    for y in range(24, 172, 12):
        d.rectangle([190, y, 242, y + 4], fill=(140, 138, 131))
    a = np.asarray(im, np.float32) / 255
    save("air-conditioner", a * (0.72 + 0.28 * noise(192, 256, 5))[..., None], 82)


def read_hdr(path: Path) -> np.ndarray:
    """讀 RLE 壓縮的 Radiance HDR，回傳線性 RGB。"""
    raw = path.read_bytes()
    head = re.search(rb"-Y (\d+) \+X (\d+)\n", raw)
    h, w = int(head[1]), int(head[2])
    data, i, rgbe = np.frombuffer(raw[head.end():], np.uint8), 0, np.zeros((h, w, 4), np.uint8)
    for y in range(h):
        i += 4
        for c in range(4):
            x = 0
            while x < w:
                n = int(data[i])
                i += 1
                if n > 128:
                    rgbe[y, x:x + n - 128, c] = data[i]
                    i, x = i + 1, x + n - 128
                else:
                    rgbe[y, x:x + n, c] = data[i:i + n]
                    i, x = i + n, x + n
    return rgbe[..., :3].astype(np.float32) * np.exp2(rgbe[..., 3:].astype(np.float32) - 136)


def environment() -> None:
    """環境光：縮成 256×128，太陽亮度封頂（由方向光負責），下半球換成路面的反射色。"""
    f = read_hdr(SRC / "sky1k.hdr")
    h, w = f.shape[:2]
    f = np.minimum(f, 12).reshape(h // 4, 4, w // 4, 4, 3).mean((1, 3))
    f[h // 8:] = (0.12, 0.115, 0.105)
    e = np.ceil(np.log2(np.maximum(f.max(-1), 1e-9)))
    rgbe = np.concatenate([np.clip(f * np.exp2(8 - e)[..., None], 0, 255), (e + 128)[..., None]], -1).astype(np.uint8)
    head = "#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y %d +X %d\n" % rgbe.shape[:2]
    (OUT / "env.hdr").write_bytes(head.encode() + rgbe.tobytes())


OUT.mkdir(parents=True, exist_ok=True)
surface("asphalt", "Road012A", 1024, gain=(1.35, 1.33, 1.3), rough_add=0.05)
surface("paving", "PavingStones128", 1024, gain=(0.95, 0.95, 0.96))
surface("concrete", "Concrete034", 512)
surface("grass", "Grass004", 512, q=74)
facades()
shops()
paint_wear()
sky()
environment()
grille()
air_conditioner()
for f in sorted(OUT.glob("*.webp")):
    print(f.name, f.stat().st_size // 1024, "KB")
