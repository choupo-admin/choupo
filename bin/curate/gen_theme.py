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
                    "mantine": p.get("mantine") or mantine_tuples(dark, light), "site": p.get("site", {})})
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


def hold(fg, bg, need=4.5, toward="#ffffff", step=0.05):
    """fg raised toward `toward` until it holds `need`:1 on bg (text) -- never a typed value."""
    w = 0.0
    c = fg
    while contrast(c, bg) < need and w < 1.0:
        w += step
        c = mix(fg, toward, w)
    return c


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


def site_band(t, pal):
    """Roles of the dark bands (nav, hero, footer), identical in both modes: derived from the palette's night / ink / accent."""
    night, ink, acc = pal["dark"]["bg"], pal["dark"]["text"], pal["dark"]["accent"]
    d = site_dark(t, pal)
    deep = mix(night, "#000000", 0.35)
    r = {
        "band-ink": ink,
        "band-soft": mix(night, ink, 0.88),
        "band-dim": hold(mix(night, ink, 0.72), deep),
        "band-faint": hold(mix(night, ink, 0.55), mix(night, ink, 0.07)),
        "band-bright": "#ffffff",
        "band-line": mix(night, ink, 0.45),
        "night-soft": mix(night, ink, 0.07),
        "deep": deep,
        "nav-bg": "rgba(%d,%d,%d,.96)" % tuple(round(v * 255) for v in rgb(night)),
        "coral-bright": d["coralBright"],
        "blue-bright": hold(t["site"]["blue"]["dark"], night),
        "band-yellow": hold(mix(t["site"]["yellow"]["dark"], "#ffffff", 0.5), night),
        "on-bright": pal["dark"]["accentInk"],
        "bright-hover": mix(acc, "#ffffff", 0.25),
    }
    r.update(pal.get("site", {}).get("band", {}))  # a palette's own site roles (the original look) win
    return r


def site_mode(t, pal, m):
    """Roles of the page surfaces in one mode: paper, raised surface, line, muted text, tint, panel, accent ink and its fill ink."""
    s = pal[m]
    if m == "dark":
        d = site_dark(t, pal)
        white, line, muted = d["white"], d["line"], d["muted"]
        tint = mix(s["bg"], s["accent"], 0.14)
    else:
        white, line, muted = s["raised"], s["border"], s["textDim"]
        tint = mix(s["bg"], s["accent"], 0.06)
    r = {"ink": s["text"], "paper": s["bg"], "white": white, "line": line, "muted": muted, "tint": tint,
            "panel": s["panel"], "teal-ink": s["accent"], "on-teal": s["accentInk"],
            "warn": t["semantic"][m]["warning"], "yellow": t["site"]["yellow"][m],
            "coral": t["site"]["coral"][m], "blue": t["site"]["blue"][m]}
    r.update(pal.get("site", {}).get(m, {}))
    return r


def site_theme_color(pal, m):
    """Browser chrome colour: the dark band in dark mode, the palette's light accent ink in light mode."""
    return pal["dark"]["bg"] if m == "dark" else pal["light"]["accent"]


def decl(d):
    return "".join("  --%s: %s;\n" % (k, v) for k, v in d.items())


def emit_site(t, P):
    d = next(p for p in P if p["id"] == t["defaultPalette"])
    s = "/* %s\n   The site's colour roles per palette x mode: page surfaces (--paper --white --line --muted --tint --panel --teal-ink --on-teal --warn --yellow --coral --blue),\n" % HDR
    s += "   and the dark bands (--night --night-soft --deep --band-*, --teal-bright, --on-bright).  No page holds a hex of its own (check_site_hex).\n"
    s += "   --theme-color is read by the no-flash script (site/themeHead.html). */\n"
    root = {"night": d["dark"]["bg"], "teal-bright": d["dark"]["accent"]}
    root.update(site_band(t, d))
    root.update(site_mode(t, d, "light"))
    s += ":root {\n" + decl(root) + "}\n"
    for p in P:
        pal = {"night": p["dark"]["bg"], "teal-bright": p["dark"]["accent"]}
        pal.update(site_band(t, p))
        s += '[data-palette="%s"] {\n%s}\n' % (p["id"], decl(pal))
        for m in MODES:
            md = site_mode(t, p, m)
            md["theme-color"] = site_theme_color(p, m)
            s += '[data-palette="%s"][data-mode="%s"] {\n%s%s}\n' % (
                p["id"], m, decl(md), "  color-scheme: dark;\n" if m == "dark" else "")
    # The public site honours the system: data-mode="auto" is the light roles, and the dark roles
    # (page surfaces only; the bands are identical in both modes) under prefers-color-scheme: dark.
    lt, dk = site_mode(t, d, "light"), site_mode(t, d, "dark")
    lt["theme-color"], lt["theme-color-dark"] = site_theme_color(d, "light"), site_theme_color(d, "dark")
    dk = dict(dk)
    sel = '[data-palette="%s"][data-mode="auto"]' % d["id"]
    s += "%s {\n%s}\n" % (sel, decl(lt))
    s += "@media (prefers-color-scheme: dark) {\n  %s {\n%s    color-scheme: dark;\n  }\n}\n" % (
        sel, decl(dk).replace("  --", "    --"))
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


CONTRAST_PAIRS = [
    ("#000000", "#ffffff"), ("#ffffff", "#ffffff"), ("#777777", "#ffffff"), ("#767676", "#ffffff"),
    ("#101614", "#D2DDD8"), ("#16C7B5", "#101614"), ("#0d776c", "#f6f8f8"), ("#ff0000", "#00ff00"),
    ("#0000ff", "#000000"), ("#808080", "#7f7f7f"), ("#ff7a7a", "#191C14"), ("#c92a2a", "#fcfdfd"),
    ("#74a7f0", "#303628"), ("#1c5fb0", "#ebefee"), ("#e8590c", "#ffffff"), ("#26c6da", "#121a1c"),
    ("#f0e442", "#ffffff"), ("#fa8c16", "#1B2421"), ("#862e9c", "#f8f8f6"), ("#ffb74d", "#101614"),
]


def emit_contrast_fixture():
    rows = [{"a": a, "b": b, "ratio": round(contrast(a, b), 12)} for a, b in CONTRAST_PAIRS]
    return json.dumps({"_note": "GENERATED by bin/curate/gen_theme.py: WCAG ratios the TypeScript contrast() in themeState.ts must reproduce.",
                       "pairs": rows}, indent=1) + "\n"


def outputs():
    t = load()
    P = resolve(t)
    check_rules(t, P)
    ch = t["chrome"]
    o = {
        "gui/src/theme/mantine.generated.ts": emit_mantine(t, P),
        "gui/src/theme/tokens.generated.ts": emit_tokens_ts(t, P),
        "gui/src/theme/tokens.generated.css": emit_css(t, P),
        "gui/src/theme/contrastFixture.generated.json": emit_contrast_fixture(),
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
