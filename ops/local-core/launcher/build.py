"""Bundle verified runtime inputs and the unchanged upstream service as a Windows x64 EXE."""
import argparse
from io import BytesIO
import hashlib
import hmac
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import tempfile
import zipfile

SOURCE = Path(__file__).resolve().parents[1]
CORE_COMMIT = "f97074598527776fc0ead31255971a29a8f1a193"
PYTHON_DIGEST = "0eb85c2dfccccf1b17352de4c397f69194035b7d37149eacc16f1147d93de3b8"
TUNNEL_DIGEST = "d0e5ea55d46d0d28e5b55029f5a960b08751594634eb75e43652aeeb0082bcba"


def fingerprint(path):
    with path.open("rb") as handle:
        return hashlib.file_digest(handle, "sha256").hexdigest()


def canonical(name):
    return re.sub(r"[-_.]+", "-", name).lower()


def add_wheels(source, lock, target):
    expected = {canonical(name): ver for name, ver in
                (line.split("==", 1) for line in lock.read_text().splitlines() if line)}
    actual = {}
    target.mkdir(exist_ok=True)
    for wheel in sorted(source.glob("*.whl")):
        name, version, tag_python, tag_abi, tag_platform = wheel.stem.rsplit("-", 4)
        assert tag_platform in ("any","win_amd64"), wheel.name
        project = canonical(name)
        assert expected.get(project) == version and project not in actual, wheel.name
        with zipfile.ZipFile(wheel) as dependency:
            # These pinned wheels consist entirely of site-packages files.
            for filename in dependency.namelist():
                assert ".data/" not in filename, filename
            dependency.extractall(target)
        actual[project] = version
    assert actual == expected, "El conjunto de wheels no coincide con requirements.lock."


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for arg in ["core", "python-runtime", "wheels", "cloudflared", "cloudflared-license", "credential-dir", "go", "output", "topology"]:
        parser.add_argument("--"+arg, type=Path, required=True)
    parser.add_argument("--verify-native", action="store_true")
    args = parser.parse_args()
    assert fingerprint(args.python_runtime) == PYTHON_DIGEST, "SHA-256 de Python inválido."
    assert fingerprint(args.cloudflared) == TUNNEL_DIGEST, "SHA-256 de cloudflared inválido."
    archive = subprocess.check_output(["git","-C",str(args.core),"archive","--format=zip","--prefix=core/",
                                       CORE_COMMIT,"services/entity-api/app","services/entity-api/requirements.lock"])
    secrets = {name:(args.credential_dir / path).read_bytes().strip() for name,path in [
        ("cloud_token_sha256","entity-token"),("nucleo_token_sha256","nucleo-token")
    ]}
    assert all(len(value) >= 32 for value in secrets.values())
    args.output.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="ctgc-exe-") as work:
        build = Path(work)
        tree = build / "tree"
        tree.mkdir()
        # The official Python Software Foundation NuGet distribution includes
        # Authenticode-signed Python executables. Preserve those bytes verbatim.
        with zipfile.ZipFile(args.python_runtime) as distribution:
            distribution.extractall(tree, [name for name in distribution.namelist()
                                           if name.startswith("tools/")])
        runtime = tree / "runtime"
        (tree / "tools").rename(runtime)
        # Preserve the runtime and licenses but omit package installers and launchers.
        for path in (runtime / "Lib" / "site-packages").glob("pip*"):
            if path.is_dir():
                shutil.rmtree(path)
        shutil.rmtree(runtime / "Scripts", ignore_errors=True)
        with zipfile.ZipFile(BytesIO(archive)) as upstream:
            upstream.extractall(tree)
        add_wheels(args.wheels,tree / "core" / "services" / "entity-api" / "requirements.lock",
                   runtime / "Lib" / "site-packages")
        shutil.copyfile(args.cloudflared,runtime / "cloudflared.exe")
        licenses=tree / "licenses"
        licenses.mkdir()
        shutil.copyfile(args.cloudflared_license,licenses / "cloudflared.txt")
        for name in ("LICENSE","PATENTS"):
            shutil.copyfile(args.go.resolve().parent.parent / name,licenses / ("go-"+name+".txt"))
        shutil.copyfile(SOURCE / "install.py",tree / "install.py")
        shutil.copyfile(args.topology,tree / "bootstrap.json")
        (tree / "grant.json").write_text(json.dumps({
            "core_commit": CORE_COMMIT,
            "pairing_key": hmac.digest(secrets["cloud_token_sha256"], b"ctgc-core-pair/v1", "sha256").hex(),
            **{name:hashlib.sha256(value).hexdigest() for name,value in secrets.items()}
        }))
        with zipfile.ZipFile(build / "payload.zip","w",zipfile.ZIP_DEFLATED,compresslevel=6) as bundled:
            for path in sorted(tree.rglob("*")):
                if path.is_file():
                    for value in secrets.values():
                        assert value not in path.read_bytes(), "Se detectó material privado en el paquete."
                    bundled.write(path,path.relative_to(tree).as_posix())
        with zipfile.ZipFile(build / "payload.zip") as bundled:
            assert bundled.testzip() is None
            assert {"runtime/python.exe","runtime/vcruntime140.dll","runtime/cloudflared.exe","install.py"} <= set(bundled.namelist())
        shutil.copyfile(SOURCE / "launcher" / "main.go",build / "main.go")
        env = dict(os.environ,CGO_ENABLED="0", GOCACHE=str(build / "go-cache"),GOTOOLCHAIN="local")
        command = [str(args.go.resolve()),"build","-trimpath","-ldflags=-s -w -buildid="]
        subprocess.run([*command,"-o",str(args.output.resolve()),"main.go"],cwd=build,
                       env={**env,"GOOS":"windows","GOARCH":"amd64"},check=True)
        if args.verify_native:
            subprocess.run([*command,"-o","verify-launcher","main.go"],cwd=build,env=env,check=True)
            subprocess.run([str(build / "verify-launcher"),"--verify-package"],cwd=build,
                           env={**env,"XDG_CACHE_HOME":str(build / "smoke-cache")},check=True)
    print(f"{args.output} · SHA-256 {fingerprint(args.output)}")


if __name__ == "__main__":
    main()
