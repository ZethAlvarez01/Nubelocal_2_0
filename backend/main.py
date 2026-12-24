"""Standalone FastAPI entrypoint for development or a dedicated Render service."""

import hashlib
import json
import os
import sqlite3
from pathlib import Path

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from pymongo import MongoClient

from .nube import Atlas, blank, make_router

load_dotenv()


class Local:
    def __init__(self):
        Path(".local").mkdir(exist_ok=True)
        self.path = ".local/nube.sqlite"
        with sqlite3.connect(self.path) as conn:
            conn.execute(
                "CREATE TABLE IF NOT EXISTS drive (id INTEGER PRIMARY KEY, rev INTEGER, body TEXT)"
            )
            conn.execute(
                "INSERT OR IGNORE INTO drive VALUES (1, 0, ?)", (json.dumps(blank()),)
            )

    def read(self):
        with sqlite3.connect(self.path) as conn:
            return json.loads(
                conn.execute("SELECT body FROM drive WHERE id=1").fetchone()[0]
            )

    def commit(self, state):
        prev = state["rev"]
        state["rev"] += 1
        with sqlite3.connect(self.path) as conn:
            changed = conn.execute(
                "UPDATE drive SET rev=?, body=? WHERE id=1 AND rev=?",
                (state["rev"], json.dumps(state), prev),
            ).rowcount
            if not changed:
                raise HTTPException(409, "conflict")


pin = (
    os.getenv("NUBE_PIN") or hashlib.sha256(os.environ["NUBE_KEY"].encode()).hexdigest()
)
if os.getenv("MONGODB_URI"):
    storage = Atlas(MongoClient(os.environ["MONGODB_URI"])[os.environ["MONGODB_DB"]])
elif os.getenv("RENDER"):
    raise RuntimeError("MONGODB_URI required on Render")
else:
    storage = Local()
app = FastAPI()
app.include_router(make_router(storage, pin))


@app.get("/health")
def health():
    return {"status": "ok"}
