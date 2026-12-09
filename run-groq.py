"""Run the optional local Groq lane without putting your key in a project file."""
import getpass, os, subprocess, pathlib
os.chdir(pathlib.Path(__file__).resolve().parent)
env = os.environ.copy()
key = env.get("GROQ_API_KEY") or getpass.getpass("Groq API key (hidden): ").strip()
if not key:
    raise SystemExit("No key provided. Run node server.cjs for rules-only mode.")
env["GROQ_API_KEY"] = key
env["SIGNAL_MODEL_PROVIDER"] = "groq"
try:
    raise SystemExit(subprocess.call(["node", "server.cjs"], env=env))
except KeyboardInterrupt:
    pass
