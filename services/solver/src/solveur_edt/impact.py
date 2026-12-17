"""Estimation de l'impact d'une contrainte candidate, avant de l'ajouter.

Mesures : positions (séance, début) retirées par les règles positionnelles,
séances touchées et séances qui n'ont plus aucune option, séances de la
solution actuelle qui violeraient la contrainte, et faisabilité rapide
(résolution de faisabilité à durée bornée, avec la solution actuelle en indice).
"""

from __future__ import annotations

import time

from . import domaines as dm
from .contexte import Contexte
from .explication import _sans_souple, expliquer
from .modeles import Contrainte, Instance, ResultatImpact, SeanceTouchee, Solution
from .resolution import resoudre
from .verification import verifier


def estimer_impact(inst: Instance, candidate: Contrainte, solution: Solution | None = None,
                   temps_faisabilite_s: float = 10.0, expliquer_si_infaisable: bool = True) -> ResultatImpact:
    t0 = time.monotonic()
    if any(c.id == candidate.id for c in inst.contraintes):
        candidate = candidate.model_copy(update={"id": candidate.id + "-candidate"})
    apres_inst = Instance.model_validate(
        inst.model_copy(update={"contraintes": [*inst.contraintes, candidate]}).model_dump(mode="json")
    )
    ctx0, ctx1 = Contexte(inst), Contexte(apres_inst)
    avant = dm.calculer_domaines(ctx0, dm.filtres(ctx0)).positions
    apres = dm.calculer_domaines(ctx1, dm.filtres(ctx1)).positions
    total = retire = 0
    cases: set[tuple[int, int]] = set()
    touchees: dict[str, SeanceTouchee] = {}
    sans_option: list[str] = []
    for sid, pos in avant.items():
        n0 = sum(len(v) for v in pos.values())
        n1 = sum(len(v) for v in apres[sid].values())
        total += n0
        if n1 < n0:
            retire += n0 - n1
            for g, st in pos.items():
                for s in st - apres[sid].get(g, set()):
                    cases.add((g, s))
            touchees[sid] = SeanceTouchee(seance=sid, positions_avant=n0, positions_apres=n1)
            if n1 == 0:
                sans_option.append(sid)
    violees: list[str] = []
    if solution is not None:
        rap = verifier(apres_inst, solution)
        for v in rap.violations:
            if v.regle == candidate.id:
                violees.extend(v.seances)
        if candidate.severite == "dure":
            r = next((r for r in rap.regles if r.regle == candidate.id), None)
            if r is not None and r.violations and not violees:
                violees = []  # violations sans séance (plafond) : comptées dans le rapport, pas attribuables
        violees = sorted(set(violees))
        for sid in violees:
            t = touchees.get(sid)
            if t is None:
                n = sum(len(v) for v in avant[sid].values())
                touchees[sid] = SeanceTouchee(seance=sid, positions_avant=n, positions_apres=n, dans_solution_actuelle_violee=True)
            else:
                t.dans_solution_actuelle_violee = True
    faisab = "inconnue"
    expl = None
    if candidate.severite == "souple":
        faisab = "realisable"
    elif solution is not None and not violees and verifier(apres_inst, solution).conforme:
        faisab = "realisable"
    else:
        res = resoudre(_sans_souple(apres_inst), hint=solution, temps_max=temps_faisabilite_s)
        faisab = {"optimal": "realisable", "realisable": "realisable", "infaisable": "infaisable"}.get(res.statut, "inconnue")
        if faisab == "infaisable" and expliquer_si_infaisable:
            expl = expliquer(apres_inst, temps_max_s=temps_faisabilite_s * 2)
    return ResultatImpact(
        positions_retirees=retire, positions_totales=total, part_retiree=round(retire / total, 4) if total else 0.0,
        creneaux_retires=len(cases), seances_touchees=sorted(touchees.values(), key=lambda t: t.seance),
        seances_sans_option=sorted(sans_option), seances_violees_dans_solution=violees,
        faisabilite=faisab, explication=expl, temps_s=round(time.monotonic() - t0, 3),
    )
