#!/usr/bin/env python3
"""Pack the web app and every sound into one self-contained HTML file.

Usage: python3 tools/build_single_html.py [output.html]
Default output: dist/memnye-knopki.html
"""
import base64
import json
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
WEB = ROOT / "web"


def main():
    out = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "dist" / "memnye-knopki.html"
    html = (WEB / "index.html").read_text("utf-8")
    css = (WEB / "style.css").read_text("utf-8")
    manifest = (WEB / "sounds.js").read_text("utf-8")
    app = (WEB / "app.js").read_text("utf-8")

    sounds = json.loads(manifest.split("=", 1)[1].rstrip().rstrip(";"))
    data = {s["id"]: base64.b64encode((WEB / "sounds" / f"{s['id']}.mp3").read_bytes()).decode()
            for s in sounds}
    data_js = "window.SOUND_DATA = " + json.dumps(data, separators=(",", ":")) + ";"

    def script(code):
        return "<script>\n" + code.replace("</script", "<\\/script") + "\n</script>"

    html = html.replace('<link rel="stylesheet" href="style.css">', "<style>\n" + css + "\n</style>")
    html = re.sub(
        r'<script src="sounds.js"></script>\s*<script src="app.js"></script>',
        lambda _: "\n".join([script(manifest), script(data_js), script(app)]),
        html,
    )
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(html, "utf-8")
    print(f"{out} ({out.stat().st_size / 1e6:.1f} MB, {len(sounds)} sounds)")


if __name__ == "__main__":
    main()
