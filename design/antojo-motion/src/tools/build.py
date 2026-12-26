"""Inline src/ into one offline file: python3 design/antojo-motion/src/tools/build.py"""
import base64, mimetypes, pathlib, re

SRC = pathlib.Path(__file__).resolve().parents[1]
OUT = SRC.parent / "01-glaseado.html"


def data_uri(ref):
    mime = {"woff2": "font/woff2", "webp": "image/webp"}.get(ref.rsplit(".", 1)[-1]) or mimetypes.guess_type(ref)[0]
    return f"data:{mime};base64,{base64.b64encode((SRC / ref).read_bytes()).decode()}"


def script(match):
    code = (SRC / match[1]).resolve().read_text()
    code = re.sub(r"\n//# sourceMappingURL=.*", "", code).replace("</script", "<\\/script")
    return f"<script>{code}</script>"


css = re.sub(r"url\((assets/[^)]+)\)", lambda m: f"url({data_uri(m[1])})", (SRC / "style.css").read_text())
html = (SRC / "index.html").read_text()
html = html.replace('<link rel="stylesheet" href="style.css">', f"<style>{css}</style>")
html = re.sub(r'src="(assets/[^"]+)"', lambda m: f'src="{data_uri(m[1])}"', html)
html = re.sub(r'<script src="([^"]+)"></script>', script, html)
OUT.write_text(html)
print(OUT.name, f"{OUT.stat().st_size / 1024:.0f} KB")
