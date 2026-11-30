#!/usr/bin/env python3
"""
Image helper for the portfolio.

  Export PSD, TIF, PNG or JPG files to web-ready WebP:
    python tools/images.py web  path/to/folder_or_file  [--out projects/my-project] [--max 4000] [--quality 82]

  Make a book cover (portrait crop) for the front-page shelf:
    python tools/images.py cover projects/my-project/01.webp  [--focus 0.5 0.5] [--zoom 1.0] [--ratio 0.74]

  Make the light copies the project pages show (the full file opens on a click):
    python tools/images.py copies  [--check]
    Every image in projects/<folder>/ gets projects/<folder>/w/<name>.webp, 2000 px
    wide at most, listed in content/web-copies.json. The site upkeep workflow runs
    this after every push, so an image uploaded by hand gets its copy a minute later.

  List the logos for the timeline circles:
    python tools/images.py logos  [--check]
    Every file in logos/ named after a timeline item or a work (logos/kybele.svg)
    goes into content/logos.json, which the site reads. SVG wins over PNG, WebP or
    JPG of the same name. The upkeep workflow runs this after every push too.

Needs:  pip install pillow psd-tools
(psd-tools is only used for .psd files; Pillow alone handles the rest.)
"""
import argparse
import json
import re
import sys
from pathlib import Path

from PIL import Image

EXTS = {".psd", ".psb", ".tif", ".tiff", ".png", ".jpg", ".jpeg", ".webp", ".bmp"}


def open_any(path: Path) -> Image.Image:
    if path.suffix.lower() in (".psd", ".psb"):
        try:
            from psd_tools import PSDImage
            return PSDImage.open(path).composite()
        except ImportError:
            # Pillow can read the flattened preview that Photoshop saves
            # when "Maximize PSD compatibility" is on.
            return Image.open(path)
    return Image.open(path)


def slug(name: str) -> str:
    s = re.sub(r"[^a-zA-Z0-9]+", "-", name).strip("-").lower()
    return s or "image"


def to_rgb(im: Image.Image) -> Image.Image:
    if im.mode in ("RGBA", "LA", "P"):
        im = im.convert("RGBA")
        bg = Image.new("RGB", im.size, "white")
        bg.paste(im, mask=im.split()[-1])
        return bg
    return im.convert("RGB")


def cmd_web(a):
    src = Path(a.src)
    files = [src] if src.is_file() else sorted(p for p in src.iterdir() if p.suffix.lower() in EXTS)
    out = Path(a.out) if a.out else (src.parent if src.is_file() else src)
    out.mkdir(parents=True, exist_ok=True)
    for f in files:
        im = to_rgb(open_any(f))
        im.thumbnail((a.max, a.max), Image.LANCZOS)
        dest = out / (slug(f.stem) + ".webp")
        if dest.resolve() == f.resolve():
            dest = out / (slug(f.stem) + "-web.webp")
        im.save(dest, "WEBP", quality=a.quality, method=6)
        print(f"{f.name}  ->  {dest}  ({im.width}x{im.height}, {dest.stat().st_size // 1024} KB)")


def cmd_cover(a):
    src = Path(a.src)
    im = to_rgb(open_any(src))
    W, H = im.size
    # largest crop of the requested ratio, shrunk by zoom, centred on focus
    ch = min(H, W / a.ratio) / a.zoom
    cw = ch * a.ratio
    cx, cy = a.focus[0] * W, a.focus[1] * H
    x0 = min(max(cx - cw / 2, 0), W - cw)
    y0 = min(max(cy - ch / 2, 0), H - ch)
    crop = im.crop((round(x0), round(y0), round(x0 + cw), round(y0 + ch)))
    crop = crop.resize((a.width, round(a.width / a.ratio)), Image.LANCZOS)
    dest = Path(a.out) if a.out else src.parent / "cover.webp"
    crop.save(dest, "WEBP", quality=84, method=6)
    print(f"cover -> {dest}  ({crop.width}x{crop.height}, {dest.stat().st_size // 1024} KB)")


ROOT = Path(__file__).resolve().parent.parent
COPY_W = 2000          # widest side of a light copy, px
COPY_Q = 80
COPY_EXTS = {".webp", ".jpg", ".jpeg", ".png"}   # gifs keep their animation, so they get no copy


def cmd_copies(a):
    """Light copies for the project pages, and content/web-copies.json listing them.
    A copy is remade when its original changes size; copies of deleted originals go."""
    Image.MAX_IMAGE_PIXELS = None
    man_path = ROOT / "content" / "web-copies.json"
    try:
        old = json.loads(man_path.read_text(encoding="utf-8")).get("files", {})
    except (OSError, ValueError):
        old = {}
    files, todo, gone = {}, [], []
    for folder in sorted((ROOT / "projects").iterdir()):
        if not folder.is_dir() or folder.name.startswith("_"):
            continue
        for f in sorted(folder.iterdir()):
            if not f.is_file() or f.suffix.lower() not in COPY_EXTS or f.name == "cover.webp":
                continue
            rel = f.relative_to(ROOT).as_posix()
            copy = folder / "w" / (f.stem + ".webp")
            size = f.stat().st_size
            prev = old.get(rel)
            if not copy.exists() or not prev or prev.get("bytes") != size:
                todo.append((f, copy, rel, size))
            else:
                files[rel] = prev
        wdir = folder / "w"
        if wdir.is_dir():
            stems = {f.stem for f in folder.iterdir() if f.is_file() and f.suffix.lower() in COPY_EXTS}
            gone += [c for c in wdir.iterdir() if c.is_file() and c.stem not in stems]
    if a.check:
        for f, copy, rel, size in todo:
            print("needs a copy:", rel)
        for c in gone:
            print("orphan copy:", c.relative_to(ROOT).as_posix())
        return 1 if todo or gone else 0
    for f, copy, rel, size in todo:
        im = to_rgb(open_any(f))
        W, H = im.size
        if W > COPY_W:
            im = im.resize((COPY_W, round(H * COPY_W / W)), Image.LANCZOS)
        copy.parent.mkdir(exist_ok=True)
        im.save(copy, "WEBP", quality=COPY_Q, method=6)
        files[rel] = {"bytes": size, "copy": copy.relative_to(ROOT).as_posix(), "w": W, "h": H}
        print(f"{rel}  ->  {copy.relative_to(ROOT).as_posix()}  ({im.width}x{im.height}, {copy.stat().st_size // 1024} KB)")
    for c in gone:
        c.unlink()
        print("removed orphan copy", c.relative_to(ROOT).as_posix())
    note = "Written by tools/images.py copies. Each project image, its size, and its light copy (what the page shows; a click opens the original)."
    rows = [json.dumps(k) + ": " + json.dumps(v) for k, v in sorted(files.items())]
    text = '{\n  "note": ' + json.dumps(note) + ',\n  "files": {\n    ' + ",\n    ".join(rows) + "\n  }\n}\n"
    if not man_path.exists() or man_path.read_text(encoding="utf-8") != text:
        man_path.write_text(text, encoding="utf-8")
        print("wrote content/web-copies.json")
    return 0


LOGO_EXTS = [".svg", ".png", ".webp", ".jpg", ".jpeg"]


def cmd_logos(a):
    """content/logos.json: { "files": { "<id>": "logos/<id>.svg" } } for every logo file."""
    folder, man_path = ROOT / "logos", ROOT / "content" / "logos.json"
    files = {}
    if folder.is_dir():
        for f in sorted(folder.iterdir(), key=lambda f: (f.stem, LOGO_EXTS.index(f.suffix.lower()) if f.suffix.lower() in LOGO_EXTS else 99)):
            if f.is_file() and f.suffix.lower() in LOGO_EXTS and not f.stem.startswith((".", "_")) and f.stem not in files:
                files[f.stem] = f.relative_to(ROOT).as_posix()
    note = "Written by tools/images.py logos. The logo file for each timeline item or work id (logos/<id>.svg); the timeline circles show these."
    rows = [json.dumps(k) + ": " + json.dumps(v) for k, v in sorted(files.items())]
    text = '{\n  "note": ' + json.dumps(note) + ',\n  "files": {\n    ' + ",\n    ".join(rows) + "\n  }\n}\n"
    old = man_path.read_text(encoding="utf-8") if man_path.exists() else None
    if a.check:
        if old != text:
            print("content/logos.json is out of date")
            return 1
        return 0
    if old != text:
        man_path.write_text(text, encoding="utf-8")
        print(f"wrote content/logos.json ({len(files)} logos)")
    return 0


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = p.add_subparsers(dest="cmd", required=True)

    w = sub.add_parser("web", help="export images to WebP")
    w.add_argument("src")
    w.add_argument("--out")
    w.add_argument("--max", type=int, default=4000, help="longest edge in px")
    w.add_argument("--quality", type=int, default=82)
    w.set_defaults(fn=cmd_web)

    c = sub.add_parser("cover", help="make a portrait cover crop")
    c.add_argument("src")
    c.add_argument("--out")
    c.add_argument("--focus", type=float, nargs=2, default=[0.5, 0.5], metavar=("X", "Y"),
                   help="centre of the crop, 0 to 1 across and down")
    c.add_argument("--zoom", type=float, default=1.0, help="1 = largest crop, 2 = twice as close")
    c.add_argument("--ratio", type=float, default=0.74, help="width / height of the cover")
    c.add_argument("--width", type=int, default=900)
    c.set_defaults(fn=cmd_cover)

    k = sub.add_parser("copies", help="light copies of project images for the pages")
    k.add_argument("--check", action="store_true", help="only report what is missing")
    k.set_defaults(fn=cmd_copies)

    g = sub.add_parser("logos", help="list the logos for the timeline circles")
    g.add_argument("--check", action="store_true", help="only report when the list is out of date")
    g.set_defaults(fn=cmd_logos)

    a = p.parse_args()
    return a.fn(a)


if __name__ == "__main__":
    sys.exit(main())
