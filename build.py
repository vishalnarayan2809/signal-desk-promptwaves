from pathlib import Path
p = Path(__file__).resolve().parent
index = (p/'index.html').read_text()
index = index.replace('<link rel="stylesheet" href="style.css">','<style>'+ (p/'style.css').read_text()+'</style>')
for name in ['engine.js','ui.js']:
    index = index.replace('<script src="'+name+'"></script>', '<script>'+ (p/name).read_text()+'</script>')
(p/'SignalDesk.html').write_text(index)
