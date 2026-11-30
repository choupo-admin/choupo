#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""gen_theme: the ONE generator of every colour output (C579 S1).

    bin/curate/gen_theme.py            write the outputs
    bin/curate/gen_theme.py --check    exit 1 when an output differs from a fresh run

INPUT  gui/src/theme/tokens.json (data only: the six dark palettes, the
       derivation steps, the shared semantic / phase / plot / diagram tokens).
DERIVED here, never typed: every light-mode structural value, raised / border /
       textDim steps, each palette's light accent (darkened in hue until it
       holds `accentMinContrast` on the light panel AND bg; the run fails when
       it cannot), accentInk (by contrast), accentSoft, the Mantine tuples.
OUTPUTS (all committed; check_theme_fresh fails when one is stale):
  gui/src/theme/mantine.generated.ts   Mantine accent / dark tuples per palette
  gui/src/theme/tokens.generated.ts    phase schemes, light inks, semantic, plot,
                                       diagram, resolved palettes (palette.ts reads it)
  gui/src/theme/tokens.generated.css   [data-palette][data-mode] CSS variables
  site/theme.css                       the site's existing variables per palette
  docs/colors.generated.tex            \\definecolor, Original Choupo light
  gui/public/manifest.webmanifest, gui/index.html   theme-color values (in place)
Stdlib only.  The same data feeds the Mantine tuples and the CSS in one run, so
the two mechanisms cannot drift (review 2026-11-30).
"""
import colorsys, json, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
TOKENS = ROOT / "gui/src/theme/tokens.json"
MODES = ("dark", "light")
KINDS = ("empty", "liquid", "vapour", "twoPhase", "twoLiquid", "threePhase", "slurry", "solid")


# ---- colour arithmetic -----------------------------------------------------
def rgb(h):
    h = h.lstrip("#")
    return tuple(int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))


def hexs(c):
    return "#" + "".join("%02x" % max(0, min(255, round(v * 255))) for v in c)


def hls(h):
    r, g, b = rgb(h)
    return colorsys.rgb_to_hls(r, g, b)


def from_hls(h, l, s):
    return hexs(colorsys.hls_to_rgb(h % 1.0, max(0, min(1, l)), max(0, min(1, s))))


def mix(a, b, t):
    """t of b into a."""
    ra, rb = rgb(a), rgb(b)
    return hexs(tuple(x + (y - x) * t for x, y in zip(ra, rb)))


def lum(h):
    def f(v):
        return v / 12.92 if v <= 0.03928 else ((v + 0.055) / 1.055) ** 2.4
    r, g, b = (f(v) for v in rgb(h))
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def contrast(a, b):
    la, lb = lum(a), lum(b)
    if la < lb:
        la, lb = lb, la
    return (la + 0.05) / (lb + 0.05)


def lab(h):
    def f(v):
        return v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4
    r, g, b = (f(v) for v in rgb(h))
    x = (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047
    y = 0.2126 * r + 0.7152 * g + 0.0722 * b
    z = (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883
    t = lambda v: v ** (1 / 3) if v > 0.008856 else 7.787 * v + 16 / 116
    fx, fy, fz = t(x), t(y), t(z)
    return 116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)


def delta_e(a, b):
    return sum((p - q) ** 2 for p, q in zip(lab(a), lab(b))) ** 0.5


def hue_deg(h):
    return hls(h)[0] * 360


def hue_dist(a, b):
    d = abs(hue_deg(a) - hue_deg(b)) % 360
    return min(d, 360 - d)


# ---- resolution ------------------------------------------------------------
def load():
    return json.loads(TOKENS.read_text(encoding="utf-8"))


def resolve(t):
    dl, dd = t["derive"]["light"], t["derive"]["dark"]
    out = []
    for p in t["palettes"]:
        d = p["dark"]
        bh, bl, bs = hls(d["bg"])
        ph, pl, ps = hls(d["panel"])
        ah, al, as_ = hls(d["accent"])
        dark = dict(d)
        dark["raised"] = from_hls(ph, pl + dd["raisedStep"], ps)
        dark["border"] = from_hls(ph, pl + dd["borderStep"], ps)
        dark["textDim"] = mix(d["text"], d["bg"], dd["textDimMix"])
        light = {
            "bg": from_hls(bh, dl["bgL"], dl["bgS"]),
            "panel": from_hls(bh, dl["panelL"], dl["panelS"]),
            "raised": from_hls(bh, dl["raisedL"], dl["panelS"]),
            "border": from_hls(bh, dl["borderL"], dl["borderS"]),
            "text": from_hls(bh, dl["textL"], dl["textS"]),
            "textDim": from_hls(bh, dl["textDimL"], dl["textDimS"]),
        }
        # light accent: same hue and saturation, darkened until it holds on panel AND bg
        l = al
        acc = d["accent"]
        while min(contrast(acc, light["panel"]), contrast(acc, light["bg"])) < dl["accentMinContrast"]:
            l -= 0.005
            if l < 0.05:
                raise SystemExit("gen_theme: no light accent for palette %s reaches %.1f:1" % (p["id"], dl["accentMinContrast"]))
            acc = from_hls(ah, l, as_)
        light["accent"] = acc
        for m, s in (("dark", dark), ("light", light)):
            s["accentInk"] = max(("#0b0f0e", "#ffffff"), key=lambda c: contrast(c, s["accent"]))
            s["accentSoft"] = mix(s["bg"], s["accent"], 0.16)
        out.append({"id": p["id"], "name": p["name"], "dark": dark, "light": light,
                    "mantine": p.get("mantine") or mantine_tuples(dark, light)})
    return out


def mantine_tuples(dark, light):
    da, la = dark["accent"], light["accent"]
    tints = [mix("#ffffff", da, x) for x in (0.12, 0.30, 0.52, 0.76)]
    ah, al, as_ = hls(la)
    shades = [from_hls(ah, al * k, as_) for k in (0.88, 0.76, 0.62)]
    accent = tints + [da, mix(da, la, 0.5), la] + shades
    darkt = [dark["text"], mix(dark["text"], dark["textDim"], 0.5), mix(dark["text"], dark["textDim"], 1.0),
             mix(dark["textDim"], dark["border"], 0.5), dark["border"],
             mix(dark["border"], dark["raised"], 0.5), dark["raised"], dark["panel"], dark["bg"],
             mix(dark["bg"], "#000000", 0.25)]
    return {"accent": [c.lower() for c in accent], "dark": [c.lower() for c in darkt]}


# ---- emitters --------------------------------------------------------------
HDR = "GENERATED by bin/curate/gen_theme.py from gui/src/theme/tokens.json -- DO NOT EDIT; run the generator."


def ts_header(what):
    return ("// Copyright (C) 2026 Vítor Geraldes\n// SPDX-License-Identifier: GPL-3.0-or-later\n"
            "// %s\n// %s\n" % (HDR, what))


def js(o):
    return json.dumps(o, indent=2, ensure_ascii=False)


def emit_mantine(t, P):
    body = {p["id"]: p["mantine"] for p in P}
    return (ts_header("Mantine accent / dark tuples per palette (Original Choupo = the tuples theme.ts carried before C579).")
            + "\nexport const PALETTE_IDS = %s as const;\nexport type PaletteId = (typeof PALETTE_IDS)[number];\n"
            % json.dumps([p["id"] for p in P])
            + "export const DEFAULT_PALETTE: PaletteId = %s;\n" % json.dumps(t["defaultPalette"])
            + "export const MANTINE_TUPLES: Record<PaletteId, { accent: string[]; dark: string[] }> = %s;\n" % js(body))


def emit_tokens_ts(t, P):
    s = ts_header("Shared tokens: phase schemes and inks (palette.ts), semantic, plot, diagram, resolved palettes.")
    s += "\nexport const PHASE_SCHEMES = %s as const;\n" % js(t["phase"])
    s += "\nexport const LIGHT_INK: Record<string, string> = %s;\n" % js(t["lightInk"])
    s += "\nexport const SEMANTIC = %s as const;\n" % js(t["semantic"])
    s += "\nexport const SEMANTIC_GLYPH = %s as const;\n" % js(t["semanticGlyph"])
    s += "\nexport const PLOT_CATEGORICAL = %s as const;\n" % js(t["plot"]["categorical"])
    s += "\nexport const DIAGRAM_INK = %s as const;\n" % js(t["diagram"])
    s += "\nexport const PALETTES = %s as const;\n" % js([{k: p[k] for k in ("id", "name", "dark", "light")} for p in P])
    return s


def css_vars(d):
    names = {"bg": "bg", "panel": "panel", "raised": "raised", "border": "border", "text": "text",
             "textDim": "text-dim", "accent": "accent", "accentInk": "accent-ink", "accentSoft": "accent-soft"}
    return "".join("  --choupo-%s: %s;\n" % (v, d[k]) for k, v in names.items())


def emit_css(t, P):
    s = "/* %s */\n" % HDR
    for p in P:
        for m in MODES:
            s += '[data-palette="%s"][data-mode="%s"] {\n%s}\n' % (p["id"], m, css_vars(p[m]))
    for m in MODES:
        s += '[data-mode="%s"] {\n' % m
        s += "".join("  --choupo-%s: %s;\n" % (k, v) for k, v in t["semantic"][m].items())
        s += "".join("  --choupo-phase-%s: %s;\n" % (k, t["phase"]["default"][m][k]) for k in KINDS)
        s += "".join("  --choupo-plot-%d: %s;\n" % (i, c) for i, c in enumerate(t["plot"]["categorical"][m]))
        s += "".join("  --choupo-diagram-%s: %s;\n" % (k, v) for k, v in t["diagram"][m].items())
        s += "}\n"
        s += '[data-mode="%s"][data-phase-scheme="cvd-safe"] {\n%s}\n' % (
            m, "".join("  --choupo-phase-%s: %s;\n" % (k, t["phase"]["cvd-safe"][m][k]) for k in KINDS))
    return s


def site_dark(t, pal):
    """The dark-band surfaces of one palette, derived from its own night and dark ink (C579 S4b)."""
    night, ink = pal["dark"]["bg"], pal["dark"]["text"]
    cd = t["site"]["coral"]["dark"]
    w = 0.55  # coral as TEXT on the dark band: 4.5:1 on night, raised toward white until it holds
    coral = mix(cd, "#ffffff", w)
    while contrast(coral, night) < 4.5 and w < 1.0:
        w += 0.05
        coral = mix(cd, "#ffffff", w)
    return {"white": mix(night, "#ffffff", 0.10), "line": mix(night, ink, 0.22),
            "muted": mix(night, ink, 0.70), "coralBright": coral}


def site_theme_color(pal, m):
    """Browser chrome colour: the dark band in dark mode, the palette's light accent ink in light mode."""
    return pal["dark"]["bg"] if m == "dark" else pal["light"]["accent"]


def emit_site(t, P):
    d = next(p for p in P if p["id"] == t["defaultPalette"])
    s = "/* %s\n   Maps the site's existing variables (--night --paper --ink --teal-bright --teal-ink --coral --blue);\n" % HDR
    s += "   releases.html's --teal is retired into this file.  --theme-color is read by the no-flash script (site/themeHead.html). */\n"
    s += ":root {\n  --night: %s; --paper: %s; --ink: %s;\n  --teal-bright: %s; --teal-ink: %s;\n  --coral: %s; --blue: %s;\n}\n" % (
        d["dark"]["bg"], d["light"]["bg"], d["light"]["text"], d["dark"]["accent"], d["light"]["accent"],
        t["site"]["coral"]["light"], t["site"]["blue"]["light"])
    for p in P:
        s += '[data-palette="%s"] {\n  --night: %s; --paper: %s;\n  --teal-bright: %s; --teal-ink: %s;\n  --band-ink: %s; --band-line: %s;\n}\n' % (
            p["id"], p["dark"]["bg"], p["light"]["bg"], p["dark"]["accent"], p["light"]["accent"],
            p["dark"]["text"], mix(p["dark"]["bg"], p["dark"]["text"], 0.45))
        for m in MODES:
            s += '[data-palette="%s"][data-mode="%s"] {\n  --ink: %s;\n  --theme-color: %s;\n' % (
                p["id"], m, p[m]["text"], site_theme_color(p, m))
            if m == "dark":
                d2 = site_dark(t, p)
                s += "  --paper: %s; --white: %s; --line: %s; --muted: %s;\n  --teal-ink: %s; --coral-bright: %s; color-scheme: dark;\n" % (
                    p["dark"]["bg"], d2["white"], d2["line"], d2["muted"], p["dark"]["accent"], d2["coralBright"])
            s += "}\n"
    for m in MODES:
        s += '[data-mode="%s"] {\n  --coral: %s; --blue: %s;\n}\n' % (m, t["site"]["coral"][m], t["site"]["blue"][m])
    return s


def emit_tex(t, P):
    d = next(p for p in P if p["id"] == t["defaultPalette"])["light"]
    s = "%% %s\n%% Original Choupo, light: the ONE palette the PDFs use (not themed).\n" % HDR
    for k in ("bg", "panel", "text", "textDim", "accent", "border"):
        s += "\\definecolor{theme%s}{HTML}{%s}\n" % (k[0].upper() + k[1:], d[k].lstrip("#").upper())
    for k, v in t["semantic"]["light"].items():
        s += "\\definecolor{theme%s}{HTML}{%s}\n" % (k[0].upper() + k[1:], v.lstrip("#").upper())
    return s


def patched(path, rx, val):
    txt = (ROOT / path).read_text(encoding="utf-8")
    new, n = re.subn(rx, lambda m: m.group(1) + val + m.group(3), txt)
    if n != 1:
        raise SystemExit("gen_theme: %s: expected exactly one match of %s, got %d" % (path, rx, n))
    return new


def check_rules(t, P):
    """Accent must stay apart from error / warning (DeltaE 12 AND 25 degrees)."""
    for p in P:
        for m in MODES:
            for k in ("error", "warning"):
                c, a = t["semantic"][m][k], p[m]["accent"]
                if delta_e(a, c) < 12 and hue_dist(a, c) < 25:
                    raise SystemExit("gen_theme: palette %s %s accent %s collides with %s %s" % (p["id"], m, a, k, c))


def outputs():
    t = load()
    P = resolve(t)
    check_rules(t, P)
    ch = t["chrome"]
    o = {
        "gui/src/theme/mantine.generated.ts": emit_mantine(t, P),
        "gui/src/theme/tokens.generated.ts": emit_tokens_ts(t, P),
        "gui/src/theme/tokens.generated.css": emit_css(t, P),
        "site/theme.css": emit_site(t, P),
        "docs/colors.generated.tex": emit_tex(t, P),
        "gui/public/manifest.webmanifest": patched("gui/public/manifest.webmanifest",
                                                  r'("theme_color": ")([^"]*)(")', ch["themeColor"]),
        "gui/index.html": patched("gui/index.html", r'(<meta name="theme-color" content=")([^"]*)(")', ch["themeColor"]),
    }
    o["gui/public/manifest.webmanifest"] = re.sub(r'("background_color": ")[^"]*(")', lambda m: m.group(1) + ch["backgroundColor"] + m.group(2),
                                                 o["gui/public/manifest.webmanifest"])
    return o


def main():
    o = outputs()
    stale = [p for p, txt in o.items() if not (ROOT / p).exists() or (ROOT / p).read_text(encoding="utf-8") != txt]
    if "--check" in sys.argv:
        if stale:
            print("gen_theme: STALE -- " + ", ".join(stale) + " (run bin/curate/gen_theme.py)")
            return 1
        print("gen_theme: %d outputs equal a fresh run" % len(o))
        return 0
    for p in stale:
        (ROOT / p).write_text(o[p], encoding="utf-8")
    print("gen_theme: wrote %d, %d unchanged" % (len(stale), len(o) - len(stale)))
    return 0


if __name__ == "__main__":
    sys.exit(main())
