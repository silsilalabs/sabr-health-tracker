"""Exports Sabr's approved Heart/S icon (from website/public/favicon.svg / @silsilalabs/ui/logos/sabr.svg)
into assets/ and website/public/.

Brand mark colors (from @silsilalabs/ui tokens.json):
- Teal icon background: #073D36
- Cream stroke: #FDF8F0
- Amber accent dot: #F2B843

Run: python3 scripts/make-icons.py (needs rsvg-convert and Pillow).
"""
import io
import re
import subprocess
from pathlib import Path
from PIL import Image

TEAL = '#073D36'
SVG_PATH = Path('website/public/favicon.svg')
RAW_SVG = SVG_PATH.read_text(encoding='utf-8')


def render_svg(svg_text: str, size: int) -> Image.Image:
    png = subprocess.check_output(
        ['rsvg-convert', '-w', str(size), '-h', str(size)],
        input=svg_text.encode('utf-8'),
    )
    return Image.open(io.BytesIO(png)).convert('RGBA')


def foreground_svg(mono: bool = False) -> str:
    # Remove the rounded background tile; keep the approved Heart/S geometry intact.
    svg = re.sub(r'\s*<rect[^>]*/>\s*', '\n', RAW_SVG)
    if mono:
        svg = svg.replace('#FDF8F0', '#FFFFFF').replace('#F2B843', '#FFFFFF')
    return svg


def padded_foreground(size: int, scale: float = 0.72, mono: bool = False) -> Image.Image:
    inner = int(round(size * scale))
    fg = render_svg(foreground_svg(mono=mono), inner)
    canvas = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    offset = (size - inner) // 2
    canvas.alpha_composite(fg, (offset, offset))
    return canvas


def square_icon(size: int) -> Image.Image:
    svg = RAW_SVG.replace('rx="27"', 'rx="0"')
    return render_svg(svg, size).convert('RGB')


if __name__ == '__main__':
    # App icon (Android/iOS mask the corners themselves).
    render_svg(RAW_SVG, 1024).save('assets/icon.png', optimize=True)
    # Adaptive icon: Android launcher shows roughly the middle 66% safe zone.
    padded_foreground(512, scale=0.72).save('assets/android-icon-foreground.png', optimize=True)
    Image.new('RGBA', (512, 512), TEAL).save('assets/android-icon-background.png', optimize=True)
    padded_foreground(432, scale=0.72, mono=True).save('assets/android-icon-monochrome.png', optimize=True)
    render_svg(RAW_SVG, 1024).save('assets/splash-icon.png', optimize=True)
    render_svg(RAW_SVG, 48).save('assets/favicon.png', optimize=True)
    # Website
    square_icon(180).save('website/public/apple-touch-icon.png', optimize=True)
    render_svg(RAW_SVG, 512).save('website/public/icon-512.png', optimize=True)
    print('icons written from approved Sabr Heart/S mark')
