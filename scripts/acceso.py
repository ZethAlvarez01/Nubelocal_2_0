import base64
import ctypes
import hashlib
import hmac
import os
import secrets
import subprocess
import sys
from ctypes import wintypes as w
from pathlib import Path


class Blob(ctypes.Structure):
    _fields_ = [("size", w.DWORD), ("data", ctypes.c_void_p)]


def protect(data, decrypt=False):
    buf = ctypes.create_string_buffer(data)
    inp = Blob(len(data), ctypes.addressof(buf))
    out = Blob()
    crypt = ctypes.windll.crypt32
    func = crypt.CryptUnprotectData if decrypt else crypt.CryptProtectData
    if not func(ctypes.byref(inp), None, None, None, None, 1, ctypes.byref(out)):
        raise ctypes.WinError()
    try:
        return ctypes.string_at(out.data, out.size)
    finally:
        ctypes.windll.kernel32.LocalFree(ctypes.c_void_p(out.data))


def private_key(create=False):
    path = Path(os.environ["LOCALAPPDATA"]) / "NubeLocal" / "worker.dpapi"
    if not path.exists():
        if not create:
            raise SystemExit("Usa la cuenta de Windows y el equipo donde configuraste Cloude Zeth.")
        path.parent.mkdir(exist_ok=True)
        path.write_bytes(protect(secrets.token_hex(32).encode()))
    return protect(path.read_bytes(), True)


def initial(key):
    return base64.urlsafe_b64encode(
        hmac.digest(key, b"nubelocal/onboarding/v1", "sha256")
    ).decode()[:28]


if __name__ == "__main__":
    action = sys.argv[1] if len(sys.argv) > 1 else "copy"
    key = private_key(create=action == "pin")
    if action == "pin":
        print(hashlib.sha256(key).hexdigest())
    if action == "deploy":
        subprocess.run(
            ["npx.cmd", "--yes", "wrangler", "secret", "put", "NUBE_KEY"],
            input=key,
            check=True,
        )
    if action == "copy":
        subprocess.run(
            [
                "powershell.exe",
                "-NoProfile",
                "-Command",
                "Set-Clipboard -Value ([Console]::In.ReadToEnd())",
            ],
            input=initial(key).encode(),
            check=True,
        )
        print("Clave inicial copiada. Inicia sesion y elige tu propia clave.")
