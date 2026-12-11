"""Exercise the pinned upstream Core against disposable SQLite and real HTTP."""
import hashlib
import json
import os
from pathlib import Path
import re
import secrets
import subprocess
import sys
import tempfile
import time
from urllib.request import urlopen

REPO = Path(__file__).resolve().parents[1]


def run(source, state):
    tokens = {role: secrets.token_urlsafe(32) for role in ("operator", "reader", "other", "nucleo")}
    permissions = {
        "operator": ["core:read", "core:write", "context:read", "entityize:write", "registry:write",
                     "observe:write", "capability:invoke", "simulate:write"],
        "reader": ["core:read", "context:read"],
        "other": ["core:read"],
        "nucleo": ["core:read", "core:write", "registry:read", "registry:write",
                   "observe:read", "observe:write", "capability:invoke", "simulate:write"]
    }
    clients = {"spaces": ["ctgc", "other"], "clients": [
        {"space": "other" if role == "other" else "ctgc", "actor": role,
         "sha256": hashlib.sha256(token.encode()).hexdigest(), "permissions": permissions[role],
         "sources": {"operator": ["*"], "nucleo": ["ctgc-demo/ctgc-temporary-observer"]}.get(role, [])}
        for role, token in tokens.items()
    ]}
    auth = state / "auth.json"
    auth.write_text(json.dumps(clients), encoding="utf-8")
    os.chmod(auth, 0o600)
    env = {key: value for key, value in os.environ.items()
           if not key.upper().startswith(("ENTITY_", "SCORPIO_"))}
    env.update(ENTITY_AUTH_FILE=str(auth), ENTITY_DATA_DIR=str(state / "data"))
    for role, token in tokens.items():
        env["CTGC_TEST_" + role.upper()] = token
    log = state / "core.log"

    for args in ([], ["--after-restart"]):
        with log.open("wb") as output:
            process = subprocess.Popen(
                [sys.executable, "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", "0"],
                cwd=source, env=env, stdout=output, stderr=subprocess.STDOUT
            )
        try:
            origin = None
            for _ in range(80):
                match = re.search(r"Uvicorn running on (http://127\.0\.0\.1:\d+)", log.read_text(encoding="utf-8"))
                if match:
                    origin = match.group(1)
                    with urlopen(origin + "/ready", timeout=3) as response:
                        assert response.status == 200
                    break
                if process.poll() is not None:
                    break
                time.sleep(0.25)
            if origin is None:
                raise RuntimeError("La instancia de prueba de Core no llegó a estar lista.")
            subprocess.run(["node", "tests/core-live.mjs", *args], cwd=REPO,
                           env={**env, "CTGC_TEST_ORIGIN": origin}, check=True)
        finally:
            if process.poll() is None:
                process.terminate()
                try:
                    process.wait(timeout=8)
                except subprocess.TimeoutExpired:
                    process.kill()
                    process.wait()


if __name__ == "__main__":
    with tempfile.TemporaryDirectory(prefix="ctgc-core-ci-") as tmp:
        run(Path(sys.argv[1]).resolve(), Path(tmp))
