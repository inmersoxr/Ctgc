#!/usr/bin/env python3
"""Run the pinned Entity Core and a CTGC-only tunnel using Docker Compose."""
import argparse
import getpass
import hashlib
import json
import os
from pathlib import Path
import re
import secrets
import subprocess
import sys
import time
from urllib.error import HTTPError
from urllib.request import HTTPRedirectHandler, Request, build_opener

ROOT = Path(__file__).resolve().parent
STATE = ROOT / ".ctgc-state"
COMPOSE = STATE / "compose.json"
PINNED_CORE = "f97074598527776fc0ead31255971a29a8f1a193"
TUNNEL_IMAGE = ("cloudflare/cloudflared:2026.12.0"
                "@sha256:cfe98613e211b393c5dd7dfd7adc4d302a16d87d7601b5f193edf343cc1e0254")
SCORPIO_IMAGE = ("scorpiobroker/all-in-one-runner"
                 "@sha256:eade45746bd745f738b951b7f398ba0e4e338c8097dab76111e96c6adb3d1e98")
POSTGIS_IMAGE = ("postgis/postgis"
                "@sha256:94146ac37bc61e2322f88016056c5920729cb8c64c8542ed590af8fc2abdac07")
QUICK_URL = re.compile(r"https://[a-z0-9][a-z0-9-]*\.trycloudflare\.com\b")
HOSTNAME = re.compile(r"(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]+", re.I)


class NoRedirect(HTTPRedirectHandler):
    # Never follow a redirect with a bearer credential.
    def redirect_request(self, request, fp, code, msg, headers, newurl):
        return None


def digest(token):
    return hashlib.sha256(token.encode("ascii")).hexdigest()


def write_json(path, value):
    temporary = path.with_suffix(".tmp")
    descriptor = os.open(temporary, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
    try:
        with os.fdopen(descriptor, "w", encoding="utf-8") as handle:
            json.dump(value, handle, indent=2)
        temporary.replace(path)
    finally:
        temporary.unlink(missing_ok=True)


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8"))


def config():
    state_file = STATE / "local.json"
    if state_file.exists():
        return read_json(state_file)
    STATE.mkdir(mode=0o700, exist_ok=True)
    values = {
        "project": "ctgc-core-" + secrets.token_hex(4),
        "local_probe": secrets.token_urlsafe(32),
        "scorpio_password": secrets.token_urlsafe(32)
    }
    write_json(state_file, values)
    return values


def compose_model(settings, grant, mode, with_context, ca_bundle=None):
    core_build = {"context": str(ROOT / "core" / "services" / "entity-api")}
    core = {
        "build": core_build,
        "environment": {"ENTITY_DATA_DIR": "/data", "ENTITY_AUTH_FILE": "/run/entity/clients.json"},
        "restart": "unless-stopped",
        "ports": ["127.0.0.1::8000"],
        "volumes": [
            "core-data:/data",
            {"type": "bind", "source": str(STATE / "clients.json"),
             "target": "/run/entity/clients.json", "read_only": True, "bind": {"create_host_path": False}}
        ],
        "healthcheck": {
            "test": ["CMD", "python", "-c",
                     "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/ready',timeout=2).close()"],
            "interval": "3s", "timeout": "3s", "retries": 35
        }
    }
    model = {"name": settings["project"], "services": {"core": core}, "volumes": {"core-data": {}}}
    if ca_bundle:
        core_build["secrets"] = ["proxy_ca"]
        model["secrets"] = {"proxy_ca": {"file": str(ca_bundle)}}
    if with_context:
        password = settings["scorpio_password"]
        core["environment"].update({
            "SCORPIO_BASE_URL": "http://scorpio:9090",
            "ENTITY_BROKER_TENANT_PREFIX": "ctgc"+settings["project"].rsplit("-",1)[1]
        })
        core["depends_on"] = {"scorpio": {"condition": "service_started"}}
        model["volumes"]["scorpio-data"] = {}
        model["services"].update({
            "scorpio": {
                "image": SCORPIO_IMAGE, "platform": "linux/amd64", "restart": "unless-stopped",
                "environment": {"DBHOST": "postgres", "SCORPIO_POSTGRES_PASSWORD": password},
                "depends_on": {"postgres": {"condition": "service_healthy"}}
            },
            "postgres": {
                "image": POSTGIS_IMAGE, "platform": "linux/amd64", "restart": "unless-stopped",
                "environment": {"POSTGRES_USER": "ngb", "POSTGRES_DB": "ngb", "POSTGRES_PASSWORD": password},
                "volumes": ["scorpio-data:/var/lib/postgresql/data"],
                "healthcheck": {"test": ["CMD", "pg_isready", "-U", "ngb", "-d", "ngb"],
                                "interval": "3s", "timeout": "3s", "retries": 30}
            }
        })
    if mode != "local":
        command = ["tunnel", "--no-autoupdate", "--protocol", "http2"]
        tunnel = {
            "image": TUNNEL_IMAGE, "depends_on": {"core": {"condition": "service_healthy"}},
            "restart": "unless-stopped"
        }
        if mode == "quick":
            command += ["--url", "http://core:8000"]
        else:
            command += ["run", "--token-file", "/run/secrets/tunnel-token"]
            model.setdefault("secrets", {})["tunnel-token"] = {"file": str(STATE / "tunnel-token")}
            tunnel["secrets"] = ["tunnel-token"]
        model["services"]["tunnel"] = {**tunnel, "command": command}
    clients = {"spaces": ["ctgc"], "clients": [
        {
            "space": "ctgc", "actor": "ctgc-cloud-importer",
            "sha256": grant["cloud_token_sha256"],
            "permissions": ["context:read", "core:read", "entityize:write"]
        },
        {
            "space": "ctgc", "actor": "ctgc-local-probe",
            "sha256": digest(settings["local_probe"]), "permissions": ["context:read"]
        }
    ]}
    return model, clients


def docker(*args, capture=False):
    return subprocess.run(["docker", *args], cwd=ROOT, check=True, text=True,
                          stdout=subprocess.PIPE if capture else None,
                          stderr=subprocess.PIPE if capture else None)


def compose(*args, capture=False):
    return docker("compose", "-f", str(COMPOSE), *args, capture=capture)


def check(url, token=None):
    headers = {"Accept": "application/json"}
    if token:
        headers["Authorization"] = "Bearer " + token
    with build_opener(NoRedirect()).open(Request(url, headers=headers), timeout=8) as response:
        return json.load(response)


def wait_for(label, operation, timeout=120):
    end = time.monotonic() + timeout
    error = None
    while time.monotonic() < end:
        try:
            return operation()
        except (OSError, ValueError, RuntimeError, subprocess.CalledProcessError) as problem:
            error = problem
        time.sleep(3)
    raise RuntimeError(f"{label}: {error}")


def deny_anonymous(url):
    try:
        check(url + "/v1/context/status")
    except HTTPError as error:
        if error.code == 401:
            return
        raise
    raise RuntimeError("El servicio público respondió sin autenticación a una ruta de datos.")


def validate_public(url, settings):
    ready = check(url + "/ready")
    if ready.get("status") != "ready" or ready.get("api_version") != "v1":
        raise RuntimeError("La URL pública aún no está sirviendo Entity Core v1.")
    deny_anonymous(url)
    status = check(url + "/v1/context/status", settings["local_probe"])
    if status.get("space") != "ctgc" or bool(status.get("enabled")) != settings["with_context"]:
        raise RuntimeError("El túnel apunta a un espacio o una configuración de Core diferente.")


def public_endpoint(settings):
    if settings["mode"] == "named":
        url = "https://" + settings["hostname"]
    elif settings["mode"] == "quick":
        output = compose("logs", "--no-color", "--tail", "200", "tunnel", capture=True).stdout
        matches = QUICK_URL.findall(output)
        if not matches:
            raise RuntimeError("Cloudflare aún no ha asignado una URL temporal.")
        url = matches[-1]
    else:
        raise RuntimeError("La instalación se inició en modo local.")
    validate_public(url, settings)
    return url


def local_check(settings):
    address = compose("port", "core", "8000", capture=True).stdout.strip()
    if not re.fullmatch(r"127\.0\.0\.1:[0-9]+", address):
        raise RuntimeError("Puerto local de Core no disponible.")
    url = "http://" + address
    deny_anonymous(url)
    status = check(url + "/v1/context/status", settings["local_probe"])
    if status.get("space") != "ctgc" or bool(status.get("enabled")) != settings["with_context"]:
        raise RuntimeError("El espacio CTGC o la configuración contextual no coinciden.")
    return url


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", nargs="?", choices=["start", "status", "stop"], default="start")
    parser.add_argument("--local-only", action="store_true", help="Inicia Core sin publicar un túnel.")
    parser.add_argument("--core-only", action="store_true", help="Omite Scorpio y PostGIS. Core sigue usando SQLite persistente.")
    parser.add_argument("--hostname", help="Dominio de un túnel administrado, por ejemplo core.example.com.")
    parser.add_argument("--ca-bundle", type=Path, help="CA autorizada de la red local para construir la imagen.")
    args = parser.parse_args()
    if args.hostname and (args.local_only or not HOSTNAME.fullmatch(args.hostname)):
        parser.error("--hostname debe ser un dominio válido y requiere un túnel.")
    docker("compose", "version")
    docker("info", "--format", "{{.ServerVersion}}", capture=True)
    if args.action == "stop":
        if COMPOSE.exists():
            compose("stop")
        print("Servicios detenidos. Los volúmenes y la configuración se conservan.")
        return
    if args.action == "status":
        if not COMPOSE.exists():
            raise RuntimeError("Primero ejecuta el instalador con start.")
        settings = read_json(STATE / "local.json")
        print("Core local:", wait_for("Comprobación de Core local", lambda:local_check(settings),30))
        if settings["mode"] != "local":
            print("Endpoint HTTPS:", public_endpoint(settings))
        return
    if not (ROOT / "core" / "services" / "entity-api" / "Dockerfile").exists():
        raise RuntimeError("Extrae todo el paquete, incluida la carpeta core, antes de ejecutar.")
    grant = read_json(ROOT / "grant.json")
    if grant.get("core_commit") != PINNED_CORE or not re.fullmatch(r"[a-f0-9]{64}", grant.get("cloud_token_sha256","")):
        raise RuntimeError("El manifiesto del paquete CTGC no corresponde al Core fijado.")
    settings = config()
    mode = "local" if args.local_only else "named" if args.hostname else settings.get("mode","quick")
    with_context = not args.core_only if "with_context" not in settings else (
        False if args.core_only else settings["with_context"])
    if mode == "named":
        if args.hostname:
            settings["hostname"] = args.hostname.lower()
        path = STATE / "tunnel-token"
        if not path.exists():
            token = getpass.getpass("Token del túnel de Cloudflare (oculto): ").strip()
            if not re.fullmatch(r"[A-Za-z0-9_+=/.-]{20,8192}", token):
                raise RuntimeError("El token del túnel no tiene el formato esperado.")
            descriptor = os.open(path, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
            with os.fdopen(descriptor, "w", encoding="utf-8") as handle:
                handle.write(token)
            # cloudflared runs as a non-root UID. The host directory is private.
            path.chmod(0o444)
    settings.update(mode=mode, with_context=with_context)
    write_json(STATE / "local.json", settings)
    model, clients = compose_model(settings, grant, mode, with_context, args.ca_bundle)
    write_json(STATE / "clients.json", clients)
    write_json(COMPOSE, model)
    compose("config", "--quiet")
    compose("up", "-d", "--build", "--remove-orphans")
    print("Core local:", wait_for("Comprobación de Core local", lambda:local_check(settings)))
    if mode != "local":
        print("Endpoint HTTPS:", wait_for("Comprobación del túnel HTTPS", lambda:public_endpoint(settings)))
        print("Comparte en el chat únicamente la URL. La credencial de Cloud ya está preparada.")


if __name__ == "__main__":
    try:
        main()
    except FileNotFoundError as error:
        print(f"No se encontró {error.filename}. Comprueba que Docker Desktop o Docker Engine con Compose esté instalado.", file=sys.stderr)
        sys.exit(1)
    except subprocess.CalledProcessError as error:
        print(f"Docker terminó con código {error.returncode}. Comprueba que el motor esté abierto y revisa su salida.", file=sys.stderr)
        sys.exit(1)
    except (RuntimeError, OSError, KeyboardInterrupt, ValueError, KeyError) as error:
        print(f"Instalación detenida: {error}", file=sys.stderr)
        sys.exit(1)
