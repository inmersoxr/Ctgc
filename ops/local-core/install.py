#!/usr/bin/env python3
"""Start the original Entity Core with SQLite and an authenticated outbound connection."""
import argparse
from contextlib import contextmanager
import hashlib
import hmac
import json
import os
from pathlib import Path
import platform
import re
import secrets
import signal
import subprocess
import sys
import time
from urllib.error import HTTPError
from urllib.request import HTTPRedirectHandler, ProxyHandler, Request, build_opener, urlopen

ROOT = Path(__file__).resolve().parent
PINNED_CORE = "f97074598527776fc0ead31255971a29a8f1a193"
BIND = re.compile(r"Uvicorn running on http://127\.0\.0\.1:(\d+)\b")


class RefuseRedirect(HTTPRedirectHandler):
    def redirect_request(self, request, fp, code, msg, headers, newurl):
        return None


def state_dir():
    if os.name == "nt":
        return Path(os.environ["LOCALAPPDATA"]) / "CTGC" / "EntityCore"
    return Path.home() / ".local" / "state" / "ctgc-entity-core"


def write_private(path, content):
    temporary = path.with_name(path.name + "." + secrets.token_hex(4) + ".tmp")
    try:
        with os.fdopen(os.open(temporary, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600),
                       "w", encoding="utf-8") as stream:
            stream.write(content)
        temporary.replace(path)
    finally:
        temporary.unlink(missing_ok=True)


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8"))


def sha256_text(text):
    return hashlib.sha256(text.encode("ascii")).hexdigest()


def sha256_file(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


@contextmanager
def session_lock(state):
    with (state / "run.lock").open("a+b") as lock:
        if os.name == "nt":
            import msvcrt
            if not lock.tell():
                lock.write(b"0")
                lock.flush()
            lock.seek(0)
            try:
                msvcrt.locking(lock.fileno(), msvcrt.LK_NBLCK, 1)
            except OSError as error:
                raise RuntimeError("Ya hay una sesión de Core abierta en esta carpeta.") from error
        else:
            import fcntl
            try:
                fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
            except BlockingIOError as error:
                raise RuntimeError("Ya hay una sesión de Core abierta en esta carpeta.") from error
        yield


def local_probe(state):
    path = state / "probe-token"
    if not path.exists():
        write_private(path, secrets.token_urlsafe(32))
    return path.read_text(encoding="ascii").strip()


def pair_token(pairing_key, nonce):
    if not re.fullmatch(r"[a-f0-9]{64}", pairing_key):
        raise RuntimeError("El manifiesto de vinculación de CTGC es inválido.")
    return hmac.digest(bytes.fromhex(pairing_key), f"ctgc-core-data/v1\n{nonce}".encode("ascii"), "sha256").hex()


def configure_auth(state, grant, probe, linked_token=None):
    fingerprint = grant.get("cloud_token_sha256", "")
    nucleo_fingerprint = grant.get("nucleo_token_sha256", "")
    if grant.get("core_commit") != PINNED_CORE or not all(
        re.fullmatch(r"[a-f0-9]{64}", value) for value in (fingerprint, nucleo_fingerprint)
    ):
        raise RuntimeError("El manifiesto no corresponde al paquete de Core preparado.")
    if linked_token:
        fingerprint = sha256_text(linked_token)
    path = state / "clients.json"
    clients = {"spaces": ["ctgc"], "clients": [
        {"space": "ctgc", "actor": "ctgc-cloud-importer", "sha256": fingerprint,
         "permissions": ["context:read", "core:read", "entityize:write"]},
        {"space": "ctgc", "actor": "ctgc-cloud-nucleo", "sha256": nucleo_fingerprint,
         "permissions": ["core:read", "core:write", "observe:read", "observe:write",
                         "registry:read", "registry:write", "capability:invoke", "simulate:write"],
         "sources": ["ctgc-demo/ctgc-temporary-observer"]},
        {"space": "ctgc", "actor": "ctgc-local-probe", "sha256": sha256_text(probe),
         "permissions": ["context:read"]}
    ]}
    write_private(path, json.dumps(clients, indent=2))
    return path


def python_runtime(state, source):
    bundled = ROOT / "runtime" / "python.exe"
    if os.name == "nt" and bundled.is_file():
        return bundled
    lock = source / "requirements.lock"
    folder = state / "venv"
    executable = folder / ("Scripts/python.exe" if os.name == "nt" else "bin/python")
    lock_marker = folder / ".requirements-sha256"
    fingerprint = sha256_file(lock)
    if not executable.is_file():
        subprocess.run([sys.executable, "-m", "venv", str(folder)], check=True)
    if not lock_marker.exists() or lock_marker.read_text(encoding="ascii").strip() != fingerprint:
        print("Instalando las dependencias fijadas de Core en su entorno aislado…", flush=True)
        subprocess.run([str(executable), "-m", "pip", "install", "--disable-pip-version-check",
                        "-r", str(lock)], check=True)
        subprocess.run([str(executable), "-m", "pip", "check"], check=True)
        write_private(lock_marker, fingerprint)
    return executable


def core_environment(state, auth):
    # Keep network and OS settings. Isolate Core from other deployments on this machine.
    env = {k: v for k, v in os.environ.items()
           if not k.upper().startswith(("ENTITY_", "SCORPIO_"))}
    env.update(ENTITY_DATA_DIR=str(state / "data"), ENTITY_AUTH_FILE=str(auth))
    return env


def start_process(arguments, cwd, log, env=None):
    group = {"creationflags": subprocess.CREATE_NEW_PROCESS_GROUP} if os.name == "nt" else {"start_new_session": True}
    with log.open("wb") as output:
        return subprocess.Popen(arguments, cwd=cwd, env=env, stdout=output, stderr=subprocess.STDOUT, **group)


def stop(process):
    if not process or process.poll() is not None:
        return
    try:
        if os.name == "nt":
            process.send_signal(signal.CTRL_BREAK_EVENT)
        else:
            process.terminate()
        process.wait(timeout=8)
    except (OSError, subprocess.TimeoutExpired):
        if process.poll() is None:
            process.kill()
            process.wait(timeout=8)


def status(origin, path, probe=None):
    headers = {"Authorization": "Bearer " + probe} if probe else {}
    handlers = [RefuseRedirect()]
    if origin.startswith("http://127.0.0.1:"):
        handlers.append(ProxyHandler({}))
    with build_opener(*handlers).open(Request(origin + path, headers=headers), timeout=8) as response:
        return json.load(response)


def verify(origin, probe):
    ready = status(origin, "/ready")
    if ready.get("status") != "ready" or ready.get("api_version") != "v1":
        raise RuntimeError("La ruta no responde como Entity Core v1.")
    try:
        status(origin, "/v1/context/status")
    except HTTPError as error:
        if error.code != 401:
            raise
    else:
        raise RuntimeError("La ruta de datos respondió sin autenticación.")
    auth = status(origin, "/v1/context/status", probe)
    if auth.get("space") != "ctgc" or auth.get("enabled") is not False:
        raise RuntimeError("El servidor no está usando el espacio ctgc en modo independiente.")
    return origin


def await_origin(log, matcher, process, probe, origin=None, timeout=120, host=None):
    deadline = time.monotonic() + timeout
    detail = "esperando el endpoint"
    while time.monotonic() < deadline:
        if host is not None and host.poll() is not None:
            raise RuntimeError("Core dejó de responder durante la conexión del túnel.")
        if process.poll() is not None:
            raise RuntimeError(f"El proceso se detuvo. Revisa {log}.")
        match = matcher(log.read_text(encoding="utf-8", errors="replace")) if matcher else None
        candidate = origin or match
        if candidate:
            try:
                return verify(candidate, probe)
            except (OSError, ValueError, RuntimeError) as error:
                detail = str(error)
        time.sleep(2)
    raise RuntimeError(f"El endpoint no quedó listo ({detail}). Revisa {log}.")


def bridge_exchange(results, pairing_key):
    token = hmac.digest(bytes.fromhex(pairing_key), b"ctgc-core-outbound/v1", "sha256").hex()
    request = Request("https://ctgc-demo-api.drbrownlabs.workers.dev/api/demo/core/bridge",
                      data=json.dumps({"space": "ctgc", "results": results}).encode("utf-8"),
                      headers={"Authorization": "Bearer " + token, "Content-Type": "application/json"})
    with build_opener(RefuseRedirect()).open(request, timeout=15) as response:
        return json.load(response)


def prepare_topology(local, token):
    opener = build_opener(RefuseRedirect(), ProxyHandler({}))
    for batch in read_json(ROOT / "bootstrap.json"):
        request = Request(local + "/v1/entityization", data=json.dumps(batch).encode("utf-8"),
                          headers={"Authorization": "Bearer " + token, "Content-Type": "application/json"})
        with opener.open(request, timeout=12) as response:
            ack = json.load(response)
        if any(len(ack.get(field, [])) != len(batch[field]) for field in ("entities", "relations")):
            raise RuntimeError("Core no confirmó la topología de CTGC.")


def process_core_task(local, token, task):
    path, method = task.get("path", ""), task.get("method")
    allowed = method == "POST" and path == "/v1/entityization" or (
        method == "GET" and re.fullmatch(r"/v1/entities/[a-zA-Z0-9:-]+(?:/graph\?depth=1)?", path))
    if not allowed:
        raise RuntimeError("El trabajo recibido no corresponde a una operación permitida de Core.")
    body = json.dumps(task["body"]).encode("utf-8") if method == "POST" else None
    request = Request(local + path, data=body, method=method,
                      headers={"Authorization": "Bearer " + token, "Content-Type": "application/json"})
    opener = build_opener(RefuseRedirect(), ProxyHandler({}))
    try:
        with opener.open(request, timeout=12) as response:
            return {"id": task["id"], "status": response.status, "body": json.load(response)}
    except HTTPError as error:
        return {"id": task["id"], "status": error.code, "body": {"error": "Core rechazó la operación."}}


def supervise_bridge(core, local, token, pairing_key, probe):
    pending = []
    connected = False
    delay = 1
    while core.poll() is None:
        try:
            verify(local, probe)
            response = bridge_exchange(pending, pairing_key)
            if not connected:
                print("Conectado con CTGC mediante conexión saliente autenticada.", flush=True)
            connected = True
            accepted = set(response["accepted"])
            pending = [result for result in pending if result["id"] not in accepted]
            for task in response["tasks"]:
                pending.append(process_core_task(local, token, task))
            delay = 1
        except (OSError, ValueError, RuntimeError, KeyError):
            if connected:
                print("Reconectando con CTGC. Core y SQLite siguen activos.", flush=True)
            connected = False
            delay = min(delay * 2, 30)
        try:
            core.wait(timeout=delay)
        except subprocess.TimeoutExpired:
            pass


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--local-only", action="store_true", help="Verifica Core en loopback sin iniciar la conexión saliente.")
    parser.add_argument("--state-dir", type=Path, help="Directorio de datos privado.")
    args = parser.parse_args()
    if sys.version_info[:2] != (3, 12):
        raise RuntimeError("Se requiere Python 3.12, la versión usada por Entity Core.")
    source = ROOT / "core" / "services" / "entity-api"
    if not (source / "app" / "main.py").is_file():
        raise RuntimeError("Extrae todas las carpetas del paquete antes de ejecutar.")
    state = (args.state_dir or state_dir()).expanduser().resolve()
    state.mkdir(parents=True, mode=0o700, exist_ok=True)
    with session_lock(state):
        probe = local_probe(state)
        grant = read_json(ROOT / "grant.json")
        pairing_key = None if args.local_only else grant.get("pairing_key")
        nonce = secrets.token_hex(16)
        linked_token = pair_token(pairing_key, nonce) if pairing_key else None
        auth = configure_auth(state, grant, probe, linked_token)
        executable = python_runtime(state, source)
        core = None
        try:
            core_log = state / "core.log"
            port = "0"
            core = start_process([str(executable), "-E", "-s", "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1",
                                  "--port", port], source, core_log, core_environment(state, auth))

            def find_core(log):
                match = BIND.search(log)
                return "http://127.0.0.1:" + match.group(1) if match else None

            local = await_origin(core_log, find_core, core, probe)
            print("Core local:", local, flush=True)
            if linked_token:
                try:
                    prepare_topology(local, linked_token)
                except HTTPError as error:
                    print(f"Importación inicial pendiente (HTTP {error.code}). Las operaciones se sincronizarán con CTGC.", flush=True)
                except (OSError, ValueError, RuntimeError):
                    print("Importación inicial pendiente. Las operaciones se sincronizarán con CTGC.", flush=True)
            print("Ctrl+C detiene los servicios y conserva SQLite.", flush=True)
            if args.local_only:
                core.wait()
            else:
                supervise_bridge(core, local, linked_token, pairing_key, probe)
            raise RuntimeError(f"Entity Core se detuvo. Registro local: {core_log}.")
        finally:
            stop(core)


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        print("\nServicios detenidos. Los datos se conservan.", file=sys.stderr)
    except (RuntimeError, OSError, ValueError, KeyError, subprocess.CalledProcessError) as error:
        print(f"Instalación detenida: {error}", file=sys.stderr)
        sys.exit(1)
