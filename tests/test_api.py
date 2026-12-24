import hashlib
import secrets

import mongomock
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from backend.nube import Atlas, make_router
from scripts.acceso import initial

key = secrets.token_hex(32)
pwd = initial(key.encode())
blob = {"key": "a" * 32, "sha256": "b" * 64, "size": 12, "mime": "text/plain"}


@pytest.fixture
def api():
    app = FastAPI()
    app.include_router(
        make_router(
            Atlas(mongomock.MongoClient().db), hashlib.sha256(key.encode()).hexdigest()
        )
    )
    client = TestClient(app, base_url="http://testserver/api/nube/")
    assert client.get("files").status_code == 403
    client.headers["x-nube-key"] = key
    assert client.get("files").status_code == 401
    assert client.post("login", json={"password": "wrong"}).status_code == 401
    auth = client.post("login", json={"password": pwd}).json()
    client.headers["authorization"] = "Bearer " + auth["token"]
    return client


def test_password(api):
    assert api.get("session").json()["initial"]
    assert (
        api.post(
            "password", json={"password": pwd, "new": "a strong new password"}
        ).status_code
        == 200
    )
    assert api.get("files").status_code == 401
    assert api.post("login", json={"password": pwd}).status_code == 401
    assert not api.post("login", json={"password": "a strong new password"}).json()[
        "initial"
    ]


def test_folder(api):
    a = api.post("folders", json={"name": "A"}).json()["id"]
    b = api.post("folders", json={"name": "B", "parent": a}).json()["id"]
    assert api.patch("files/" + a, json={"op": "move", "value": b}).status_code == 400
    assert api.post("files", json={**blob, "name": "x", "parent": b}).status_code == 200
    assert api.delete("files/" + a).status_code == 409
    assert api.patch("files/" + a, json={"op": "trash"}).status_code == 200
    assert api.post("folders", json={"name": "bad", "parent": b}).status_code == 400
    assert api.delete("files/" + a).status_code == 200
    assert api.get("files").json()["items"] == []
    assert api.get("cleanup").json() == [blob["key"]]
    assert api.post("cleanup", json={"keys": [blob["key"]]}).json() == {"more": False}


def test_file(api):
    assert api.post("files", json={**blob, "name": "../x"}).status_code == 400
    obj = api.post("files", json={**blob, "name": "x.py"}).json()
    url = "files/" + obj["id"]
    assert "key" not in obj
    assert api.get(url + "/content").json()["key"] == blob["key"]
    assert api.post("files", json={**blob, "name": "X.PY"}).status_code == 409
    edit = {**blob, "key": "c" * 32, "version": 1}
    assert api.put(url, json=edit).json()["version"] == 2
    assert api.put(url, json=edit).status_code == 409
    assert api.patch(url, json={"op": "star"}).json()["star"]
    assert api.patch(url, json={"op": "trash"}).json()["trashed"]
    assert not api.patch(url, json={"op": "restore"}).json()["trashed"]
    assert (
        api.patch(url, json={"op": "rename", "value": "new.py"}).json()["name"]
        == "new.py"
    )
