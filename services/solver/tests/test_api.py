import time

from fastapi.testclient import TestClient

from solveur_edt.api import app

client = TestClient(app)


def _corps(inst, **extra):
    return {"instance": inst.model_dump(mode="json"), **extra}


def test_health():
    r = client.get("/health")
    assert r.status_code == 200 and r.json()["statut"] == "ok"


def test_openapi_propre():
    spec = client.get("/openapi.json").json()
    assert {"/health", "/jobs", "/jobs/{job_id}", "/verify", "/explain", "/replan", "/impact"} <= set(spec["paths"])
    assert "Instance" in spec["components"]["schemas"]


def test_job_complet_puis_verify(petite):
    inst = petite.model_copy(update={"options": petite.options.model_copy(update={"temps_max_s": 8})})
    r = client.post("/jobs", json=_corps(inst))
    assert r.status_code == 202
    jid = r.json()["id"]
    for _ in range(60):
        e = client.get(f"/jobs/{jid}").json()
        if e["statut"] in ("termine", "echec"):
            break
        time.sleep(0.5)
    assert e["statut"] == "termine", e
    sol = e["resultat"]["solution"]
    v = client.post("/verify", json=_corps(inst, solution=sol))
    assert v.status_code == 200 and v.json()["conforme"] is True
    assert client.get("/jobs/inconnu").status_code == 404


def test_validation_en_francais(petite):
    corps = _corps(petite)
    corps["instance"]["seances"][0]["groupes"] = ["INCONNU"]
    r = client.post("/verify", json={**corps, "solution": {"placements": []}})
    assert r.status_code == 422
    assert "groupe inconnu" in r.text
