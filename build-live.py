from pathlib import Path
from shutil import copy2
out = Path("live-public")
out.mkdir(exist_ok=True)
for file in ["index.html", "style.css", "engine.js", "evaluation.js", "ui.js", "evaluation-ui.js"]:
    copy2(file, out / file)
