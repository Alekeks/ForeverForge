#!/usr/bin/env python3
"""
Builds a self-contained single-file HTML preview of ForeverForge directly from dist/,
embedding CSS, JS, and gzip-compressed items.json, talents.json, and ah_prices.json
via DecompressionStream('gzip') so it runs standalone with zero localhost server.
"""

import base64
import glob
import gzip
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIST = os.path.join(ROOT, "dist")


def gzip_b64(path):
    with open(path, "rb") as f:
        raw = f.read()
    return base64.b64encode(gzip.compress(raw, compresslevel=9)).decode("ascii")


def build_preview(out_path):
    css_files = sorted(glob.glob(os.path.join(DIST, "assets", "*.css")))
    js_files = sorted(glob.glob(os.path.join(DIST, "assets", "*.js")))
    if not css_files or not js_files:
        raise SystemExit("dist/assets/*.css or *.js missing; run `npm run build` first.")

    css = open(css_files[0], encoding="utf-8").read()
    js = open(js_files[0], encoding="utf-8").read()
    # Escape closing script tags safely if any exist inside string literals
    js = js.replace("</script>", "<\\/script>")

    embedded_entries = []
    for name in ("items.json", "talents.json", "sets.json", "ah_prices.json"):
        fp = os.path.join(DIST, "data", name)
        if os.path.exists(fp):
            embedded_entries.append(f'        "/data/{name}": "{gzip_b64(fp)}"')

    embedded_block = ",\n".join(embedded_entries)

    html = f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>ForeverForge — World of Warcraft: Forever Gear Path &amp; Talent Architect</title>
  <link rel="icon" type="image/svg+xml" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' rx='14' fill='%23171b22' stroke='%23d4a64a' stroke-width='4'/%3E%3Ctext x='50%25' y='55%25' dominant-baseline='middle' text-anchor='middle' font-family='Georgia,serif' font-weight='700' font-size='28' fill='%23ecc46e'%3EFF%3C/text%3E%3C/svg%3E" />
  <style>
{css}
  </style>
</head>
<body>
  <div id="app">
    <div class="boot-screen">
      <div class="boot-crest">FF</div>
      <div class="boot-title">ForeverForge</div>
      <div class="boot-sub">Decompressing embedded World of Warcraft: Forever compendium (8,241 items, 27 talent trees &amp; US AH prices)…</div>
    </div>
  </div>
  <script>
    (function () {{
      const EMBEDDED_GZ = {{
{embedded_block}
      }};
      const origFetch = window.fetch.bind(window);
      async function gunzipBase64(b64) {{
        const bin = atob(b64);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        const ds = new DecompressionStream('gzip');
        const stream = new Blob([bytes]).stream().pipeThrough(ds);
        return await new Response(stream).text();
      }}
      window.fetch = function (input, init) {{
        const url = typeof input === 'string' ? input : (input && input.url) || '';
        const matchedKey = Object.keys(EMBEDDED_GZ).find((k) => url === k || url.endsWith(k));
        if (matchedKey) {{
          return gunzipBase64(EMBEDDED_GZ[matchedKey]).then(
            (text) => new Response(text, {{ status: 200, headers: {{ 'Content-Type': 'application/json' }} }})
          );
        }}
        return origFetch(input, init);
      }};
    }})();
  </script>
  <script type="module">
{js}
  </script>
</body>
</html>
"""
    os.makedirs(os.path.dirname(os.path.abspath(out_path)), exist_ok=True)
    with open(out_path, "w", encoding="utf-8") as f:
        f.write(html)
    print(f"Wrote standalone preview to {out_path} ({os.path.getsize(out_path) / 1024:.1f} KB)")


if __name__ == "__main__":
    target = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, "release", "foreverforge_preview.html")
    build_preview(target)
