"""Generate separate credentials for the local emulator, once."""

import hashlib
import secrets
from pathlib import Path

from acceso import initial

if __name__ == "__main__":
    root = Path(__file__).resolve().parents[1]
    creds = root / ".dev.vars"
    pin = root / ".env"
    if not creds.exists() and not pin.exists():
        key = secrets.token_hex(32).encode()
        creds.write_text(f"NUBE_KEY={key.decode()}\nORIGIN=http://127.0.0.1:8000\n")
        pin.write_text("NUBE_PIN=" + hashlib.sha256(key).hexdigest() + "\n")
    if not creds.exists():
        raise SystemExit("Configura .dev.vars como se indica en README.md")
    from dotenv import dotenv_values

    print("Clave inicial LOCAL:", initial(dotenv_values(creds)["NUBE_KEY"].encode()))
