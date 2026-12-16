"""Replanification à perturbation minimale.

À partir d'une solution existante et d'un lot de changements (séances retirées
ou ajoutées, nouvelles contraintes, positions imposées), recalcule en
minimisant d'abord le nombre de séances déplacées (palier 1), puis la qualité
globale (palier 2). Les séances avant `figer_avant` ne bougent pas.
"""

from __future__ import annotations

import time

from . import domaines as dm
from .contexte import Contexte
from .explication import expliquer
from .modeles import (
    Changement,
    EvenementFixe,
    Instance,
    ModificationsReplanification,
    Placement,
    Position,
    ResultatReplanification,
    Solution,
)
from .resolution import resoudre


def appliquer_modifications(inst: Instance, modifs: ModificationsReplanification) -> Instance:
    retirees = set(modifs.retirer_seances)
    seances = []
    for s in inst.seances:
        if s.id in retirees:
            continue
        seances.append(s.model_copy(update={"apres": [a for a in s.apres if a not in retirees]}))
    seances += list(modifs.ajouter_seances)
    desact = set(modifs.desactiver_contraintes)
    contraintes = [c.model_copy(update={"actif": False}) if c.id in desact else c for c in inst.contraintes]
    contraintes += list(modifs.ajouter_contraintes)
    for p in modifs.imposer:
        contraintes.append(EvenementFixe(id=f"impose:{p.seance}", libelle=f"Séance {p.seance} imposée",
                                         seance=p.seance, position=Position(semaine=p.semaine, jour=p.jour, creneau=p.creneau)))
    brut = inst.model_copy(update={"seances": seances, "contraintes": contraintes}).model_dump(mode="json")
    return Instance.model_validate(brut)


def _filtres_figes(ctx: Contexte, ancienne: dict[str, tuple[int, int, str | None]], avant) -> list[dm.Filtre]:
    out = []
    if avant is None:
        return out
    for sid, (g, st, _) in ancienne.items():
        if sid in ctx.seances and ctx.date_de(g) < avant:
            starts = set(ctx.starts_possibles(ctx.seances[sid].duree))
            interdit = {gd: set(starts) for gd in range(ctx.NG)}
            interdit[g].discard(st)
            out.append(dm.Filtre(f"figee:{sid}", f"Séance {sid} figée (avant le {avant})", "dure", sid, interdit))
    return out


def replanifier(inst: Instance, solution: Solution, modifs: ModificationsReplanification,
                temps_max_s: float | None = None) -> ResultatReplanification:
    t0 = time.monotonic()
    nouvelle = appliquer_modifications(inst, modifs)
    ctx_ancien = Contexte(inst)
    ctx = Contexte(nouvelle)
    avant: dict[str, Placement] = {p.seance: p for p in solution.placements}
    ancienne: dict[str, tuple[int, int, str | None]] = {}
    for sid, p in avant.items():
        if sid in ctx.seances:
            g = ctx.gday(p.semaine, p.jour)
            if g is not None:
                ancienne[sid] = (g, p.creneau, p.salle)
    figes = _filtres_figes(ctx, ancienne, modifs.figer_avant)
    hint = Solution(placements=[p for p in solution.placements if p.seance in ctx.seances])
    res = resoudre(nouvelle, hint=hint, filtres_extra=figes, deplacements=ancienne, temps_max=temps_max_s, replan=True)
    if res.solution is None:
        expl = None
        if res.statut == "infaisable":
            expl = expliquer(nouvelle, filtres_extra=figes)
        return ResultatReplanification(statut=res.statut, explication=expl, temps_s=round(time.monotonic() - t0, 3))
    apres = {p.seance: p for p in res.solution.placements}
    changements: list[Changement] = []
    nd = na = nr = 0
    for sid in sorted(set(avant) | set(apres)):
        a, b = avant.get(sid), apres.get(sid)
        if a is not None and b is None:
            if sid in set(modifs.retirer_seances) or sid not in ctx.seances:
                nr += 1
                changements.append(Changement(seance=sid, nature="retiree", avant=a))
            continue
        if a is None and b is not None:
            na += 1
            changements.append(Changement(seance=sid, nature="ajoutee", apres=b))
        elif (a.semaine, a.jour, a.creneau) != (b.semaine, b.jour, b.creneau):
            nd += 1
            changements.append(Changement(seance=sid, nature="deplacee", avant=a, apres=b))
        elif a.salle != b.salle:
            changements.append(Changement(seance=sid, nature="salle_changee", avant=a, apres=b))
    return ResultatReplanification(statut=res.statut, solution=res.solution, nb_deplacees=nd, nb_ajoutees=na,
                                   nb_retirees=nr, changements=changements, criteres=res.criteres,
                                   temps_s=round(time.monotonic() - t0, 3))
