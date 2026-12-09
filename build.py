"""Generate both static entry points from the canonical source."""
from pathlib import Path
import argparse

ROOT = Path(__file__).resolve().parent
PAGE = ROOT / "index.html"


def render():
    html = PAGE.read_text(encoding="utf-8").replace('data-runtime="server"', 'data-runtime="standalone"')
    css = ROOT / "style.css"
    html = html.replace('<link rel="stylesheet" href="style.css">', "<style>\n"+css.read_text(encoding="utf-8")+"</style>")
    for filename in ("engine.js", "evaluation.js", "ui.js", "evaluation-ui.js"):
        marker = '<script src="' + filename + '"></script>'
        if marker not in html:
            raise ValueError("Missing canonical script: " + filename)
        script = (ROOT / filename).read_text(encoding="utf-8")
        if "</script" in script.lower():
            raise ValueError("Unexpected closing script tag in " + filename)
        html = html.replace(marker, "<script>\n" + script + "</script>")
    return html


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    result = render()
    for path in (ROOT / "SignalDesk.html", ROOT / "public-preview" / "index.html"):
        if args.check:
            if not path.exists() or path.read_text(encoding="utf-8") != result:
                raise SystemExit("Rebuild stale artifact: " + path.name)
        else:
            path.parent.mkdir(exist_ok=True)
            path.write_text(result, encoding="utf-8")
