# Builds the Mirqah logo SVG.
import sys
INDIGO = "#16213E"
INDIGO2 = "#1D2D50"
GOLD = "#D4A24C"
GOLD_BRIGHT = "#E2B766"

def emblem(scale=1.0, rounded=True, bg=True):
    # Emblem drawn in a 512 box. scale shrinks it toward the centre (for maskable / adaptive icons).
    parts = []
    if bg:
        if rounded:
            parts.append(f'<rect width="512" height="512" rx="112" fill="{INDIGO}"/>')
        else:
            parts.append(f'<rect width="512" height="512" fill="{INDIGO}"/>')
    g = []
    # subtle arch frame
    g.append(f'<path d="M118 414 V236 C118 150 180 92 256 92 C332 92 394 150 394 236 V414" fill="none" stroke="{GOLD}" stroke-opacity="0.55" stroke-width="10" stroke-linecap="round"/>')
    g.append(f'<path d="M146 414 V240 C146 168 194 120 256 120 C318 120 366 168 366 240 V414" fill="none" stroke="{GOLD}" stroke-opacity="0.18" stroke-width="4"/>')
    # three ascending steps forming an upward path and a subtle M
    g.append(f'<path d="M156 416 V372 H224 V330 H288 V288 H356 V416 Z" fill="{GOLD}"/>')
    # open book resting on the steps: two pages meeting in the middle
    g.append(f'<path d="M256 196 C228 174 196 168 166 176 V240 C196 232 228 238 256 258 Z" fill="{GOLD_BRIGHT}"/>')
    g.append(f'<path d="M256 196 C284 174 316 168 346 176 V240 C316 232 284 238 256 258 Z" fill="{GOLD}"/>')
    g.append(f'<path d="M256 198 V256" stroke="{INDIGO}" stroke-width="5" stroke-linecap="round"/>')
    # crescent and star at the summit
    g.append(f'<path d="M250 30 A30 30 0 1 0 250 90 A24 24 0 1 1 250 30 Z" fill="{GOLD_BRIGHT}"/>')
    g.append(f'<path d="M280 40 L284.5 51 L296 52 L287 59.5 L290 71 L280 64.5 L270 71 L273 59.5 L264 52 L275.5 51 Z" fill="{GOLD}"/>')
    inner = "\n    ".join(g)
    if scale != 1.0:
        parts.append(f'<g transform="translate(256 256) scale({scale}) translate(-256 -256)">\n    {inner}\n  </g>')
    else:
        parts.append(inner)
    return "\n  ".join(parts)

def svg(body):
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">\n  {body}\n</svg>\n'

open("icons/mirqah-logo.svg", "w").write(svg(emblem()))
open("/tmp/mirqah-square.svg", "w").write(svg(emblem(rounded=False)))
open("/tmp/mirqah-maskable.svg", "w").write(svg(emblem(scale=0.74, rounded=False)))
open("/tmp/mirqah-foreground.svg", "w").write(svg(emblem(scale=0.62, bg=False)))
print("svg written")
