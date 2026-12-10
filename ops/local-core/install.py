#!/usr/bin/env python3
"""Start the pinned Entity Core API with SQLite and a temporary HTTPS tunnel."""
import argparse
from contextlib import contextmanager
import getpass
import hashlib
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
CLOUDFLARED_RELEASE = "2026.12.0"
CLOUDFLARED = {
    "cloudflared-windows-amd64.exe": "d0e5ea55d46d0d28e5b55029f5a960b08751594634eb75e43652aeeb0082bcba",
    "cloudflared-linux-amd64": "55a73f40dfac9bee4a3bde83d8e8ff9364ba35816c4921adca949dc4fb9ba3ef",
    "cloudflared-linux-arm64": "113022beb797eb4bb1fa4a32f451aac7ea013dbfad1a55ee22b59c424bf2d373",
}
QUICK_URL = re.compile(r"https://[a-z0-9][a-z0-9-]*\.trycloudflare\.com\b")
HOSTNAME = re.compile(r"(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]+", re.I)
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


def configure_auth(state, grant, probe):
    fingerprint = grant.get("cloud_token_sha256", "")
    nucleo_fingerprint = grant.get("nucleo_token_sha256", "")
    if grant.get("core_commit") != PINNED_CORE or not all(
        re.fullmatch(r"[a-f0-9]{64}", value) for value in (fingerprint, nucleo_fingerprint)
    ):
        raise RuntimeError("El manifiesto no corresponde al paquete de Core preparado.")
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


def cloudflared_runtime(state):
    family = platform.machine().lower()
    arch = "amd64" if family in {"amd64", "x86_64"} else "arm64" if family in {"arm64", "aarch64"} else family
    if os.name == "nt" and arch == "arm64":
        # The pinned release distributes x64 for Windows. Windows 11 ARM runs it via emulation.
        arch = "amd64"
    system = "windows" if os.name == "nt" else platform.system().lower()
    asset = f"cloudflared-{system}-{arch}" + (".exe" if os.name == "nt" else "")
    expected = CLOUDFLARED.get(asset)
    if not expected:
        raise RuntimeError(f"El paquete de cloudflared no contempla esta plataforma ({system}/{arch}).")
    target = state / f"{CLOUDFLARED_RELEASE}-{asset}"
    if target.exists() and sha256_file(target) == expected:
        return target
    print("Descargando cloudflared y comprobando SHA-256…", flush=True)
    temporary = target.with_suffix(target.suffix + ".download")
    try:
        url = f"https://github.com/cloudflare/cloudflared/releases/download/{CLOUDFLARED_RELEASE}/{asset}"
        with urlopen(url, timeout=40) as source, temporary.open("wb") as output:
            while chunk := source.read(1024 * 1024):
                output.write(chunk)
        if sha256_file(temporary) != expected:
            raise RuntimeError("El hash del ejecutable de cloudflared no coincide con el publicado.")
        temporary.chmod(0o700)
        temporary.replace(target)
    finally:
        temporary.unlink(missing_ok=True)
    return target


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


def await_origin(log, matcher, process, probe, origin=None, timeout=120):
    deadline = time.monotonic() + timeout
    detail = "esperando el endpoint"
    while time.monotonic() < deadline:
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


def cloudflared_command(binary, state, local, hostname):
    command = [str(binary), "tunnel", "--no-autoupdate", "--protocol", "http2"]
    if not hostname:
        return command + ["--url", local]
    path = state / "tunnel-token"
    if not path.exists():
        token = getpass.getpass("Token del túnel administrado (entrada oculta): ").strip()
        if not re.fullmatch(r"[A-Za-z0-9_+=/.-]{20,8192}", token):
            raise RuntimeError("Introduce el token puro del túnel.")
        write_private(path, token)
    return command + ["run", "--token-file", str(path)]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--local-only", action="store_true", help="Verifica Core en loopback sin iniciar Cloudflare.")
    parser.add_argument("--hostname", help="Dominio de un túnel administrado con origen en http://127.0.0.1:8011.")
    parser.add_argument("--state-dir", type=Path, help="Directorio de datos privado.")
    args = parser.parse_args()
    if sys.version_info[:2] != (3, 12):
        raise RuntimeError("Se requiere Python 3.12, la versión usada por Entity Core.")
    if args.hostname and (args.local_only or not HOSTNAME.fullmatch(args.hostname)):
        parser.error("--hostname requiere un dominio válido y un túnel.")
    source = ROOT / "core" / "services" / "entity-api"
    if not (source / "app" / "main.py").is_file():
        raise RuntimeError("Extrae todas las carpetas del paquete antes de ejecutar.")
    state = (args.state_dir or state_dir()).expanduser().resolve()
    state.mkdir(parents=True, mode=0o700, exist_ok=True)
    with session_lock(state):
        probe = local_probe(state)
        auth = configure_auth(state, read_json(ROOT / "grant.json"), probe)
        executable = python_runtime(state, source)
        cloudflared = cloudflared_runtime(state) if not args.local_only else None
        core = tunnel = None
        try:
            core_log = state / "core.log"
            # Named routes need a stable port. Uvicorn can allocate a free port for Quick Tunnel.
            port = "8011" if args.hostname else "0"
            core = start_process([str(executable), "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1",
                                  "--port", port], source, core_log, core_environment(state, auth))

            def find_core(log):
                match = BIND.search(log)
                return "http://127.0.0.1:" + match.group(1) if match else None

            local = await_origin(core_log, find_core, core, probe)
            print("Core local:", local, flush=True)
            if cloudflared:
                tunnel_log = state / "tunnel.log"
                command = cloudflared_command(cloudflared, state, local, args.hostname)
                env = {k:v for k,v in os.environ.items() if not k.upper().startswith("TUNNEL_")}
                tunnel = start_process(command, state, tunnel_log, env)

                def find_tunnel(log):
                    matches = QUICK_URL.findall(log)
                    return matches[-1] if matches else None

                endpoint = await_origin(tunnel_log, find_tunnel, tunnel, probe,
                                        origin="https://" + args.hostname.lower() if args.hostname else None)
                print("Endpoint HTTPS:", endpoint, flush=True)
                print("Comparte solo esa URL y deja esta ventana abierta.", flush=True)
            print("Ctrl+C detiene los servicios y conserva SQLite.", flush=True)
            while core.poll() is None and (tunnel is None or tunnel.poll() is None):
                time.sleep(1)
            raise RuntimeError(f"Un proceso se detuvo. Revisa los registros locales en {state}.")
        finally:
            stop(tunnel)
            stop(core)


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        print("\nServicios detenidos. Los datos se conservan.", file=sys.stderr)
    except (RuntimeError, OSError, ValueError, KeyError, subprocess.CalledProcessError) as error:
        print(f"Instalación detenida: {error}", file=sys.stderr)
        sys.exit(1)
