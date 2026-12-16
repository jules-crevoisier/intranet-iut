import json
from pathlib import Path

from solveur_edt.modeles import Instance
from solveur_edt.resolution import resoudre
from solveur_edt.verification import verifier


def test_exemple_du_readme():
    brut = json.loads((Path(__file__).parent.parent / "exemples" / "minimal.json").read_text(encoding="utf-8"))
    inst = Instance.model_validate(brut)
    res = resoudre(inst)
    assert res.statut == "optimal"
    rap = verifier(inst, res.solution)
    assert rap.conforme
    placements = {p.seance: p for p in res.solution.placements}
    assert placements["M1-EVAL"].semaine == 2
    assert all(p.jour != 0 for p in res.solution.placements if p.seance == "M1-TD1-1")
