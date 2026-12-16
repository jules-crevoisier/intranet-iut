"""Explication d'infaisabilité : ensemble minimal de règles en conflit.

Deux étages :
1. contrôle des domaines (sans solveur) : une séance qui n'a plus aucune position
   possible, avec le plus petit ensemble de règles qui la prive de toutes ses positions ;
2. CP-SAT avec hypothèses (assumptions) : chaque règle dure porte un littéral ;
   le noyau renvoyé par le solveur est ensuite réduit par suppression (un à un)
   jusqu'à un ensemble minimal, dans la limite du temps alloué.

CP-SAT n'accepte les hypothèses qu'avec un seul worker.
"""

from __future__ import annotations

import time

from ortools.sat.python import cp_model

from . import domaines as dm
from .contexte import Contexte
from .modele_cpsat import ModeleEdt
from .resolution import parametrer
from .modeles import ElementConflit, ExplicationInfaisabilite, Instance

MAX_NOYAU_A_MINIMISER = 40


def _sans_souple(inst: Instance) -> Instance:
    opts = inst.options.model_copy(update={"penaliser_surdimensionnement": False, "workers": 1})
    return inst.model_copy(update={"contraintes": [c for c in inst.contraintes if c.severite == "dure"], "options": opts})


def _message(elements: list[ElementConflit], prefixe: str) -> str:
    lignes = "\n".join(f"{i}. {e.libelle}" for i, e in enumerate(elements, 1))
    return (
        f"{prefixe}\n{lignes}\n"
        "Ces règles ne peuvent pas être respectées ensemble : il faut en retirer, en assouplir ou en modifier au moins une."
    )


def expliquer(inst: Instance, temps_max_s: float = 30.0, filtres_extra: list[dm.Filtre] | None = None) -> ExplicationInfaisabilite:
    t0 = time.monotonic()
    inst = _sans_souple(inst)
    ctx = Contexte(inst)
    fl = dm.filtres(ctx) + list(filtres_extra or [])
    dom = dm.calculer_domaines(ctx, fl)
    libelles = {f.regle: f.libelle for f in fl}

    # --- étage 1 : séances sans aucune position ------------------------
    for s in inst.seances:
        comp = ctx.salles_compatibles(s.id)
        if comp is not None and not comp:
            el = [ElementConflit(regle=f"salle:{s.id}", libelle=f"Aucune salle ne convient à la séance {s.id} (capacité, type, équipements ou accessibilité)")]
            return ExplicationInfaisabilite(methode="domaines", minimal=True, conflit=el,
                                            message=_message(el, f"La séance {s.id} ne peut avoir aucune salle :"))
    for s in inst.seances:
        if dom.positions[s.id]:
            continue
        base = dm.positions_base(ctx, s.id)
        pertinents = [f for f in fl if f.seance == s.id and f.severite == "dure" and f.salle is None]
        regles = sorted({f.regle for f in pertinents})

        def vide(actives: set[str]) -> bool:
            pos = {g: set(st) for g, st in base.items()}
            for f in pertinents:
                if f.regle in actives:
                    for g, bad in f.interdit.items():
                        if g in pos:
                            pos[g] -= bad
            return not any(pos.values())

        if not vide(set(regles)):
            continue
        garde = set(regles)
        for r in regles:
            if vide(garde - {r}):
                garde.discard(r)
        el = [ElementConflit(regle=r, libelle=libelles.get(r, r)) for r in sorted(garde)]
        if not el:
            el = [ElementConflit(regle="calendrier", libelle="Le calendrier (jours fermés, grille) ne laisse aucune position à cette séance")]
        return ExplicationInfaisabilite(methode="domaines", minimal=True, conflit=el,
                                        message=_message(el, f"La séance {s.id} n'a plus aucune position possible, à cause de :"))

    # --- étage 2 : hypothèses CP-SAT -----------------------------------
    mod = ModeleEdt(inst, ctx, explication=True, filtres_extra=filtres_extra)
    lits = mod.lits
    par_index = {v.Index(): rid for rid, v in lits.items()}
    m = mod.model

    def resoudre(actives: list[str], limite: float):
        m.clear_assumptions()
        m.add_assumptions([lits[r] for r in actives])
        s = parametrer(cp_model.CpSolver(), inst.options, limite)
        s.parameters.num_workers = 1
        st = s.solve(m)
        return st, s

    st, solver = resoudre(list(lits), temps_max_s * 0.6)
    if st in (cp_model.OPTIMAL, cp_model.FEASIBLE):
        return ExplicationInfaisabilite(methode="aucune", minimal=False, conflit=[],
                                        message="Le problème est réalisable : aucune infaisabilité à expliquer.")
    if st != cp_model.INFEASIBLE:
        return ExplicationInfaisabilite(methode="assumptions", minimal=False, conflit=[],
                                        message="Temps écoulé avant de pouvoir établir ou expliquer l'infaisabilité : augmentez la limite de temps.")
    noyau = [par_index[i] for i in solver.sufficient_assumptions_for_infeasibility() if i in par_index]
    minimal = True
    if len(noyau) > MAX_NOYAU_A_MINIMISER:
        minimal = False
    else:
        for r in list(noyau):
            reste = temps_max_s - (time.monotonic() - t0)
            if reste < 1.0:
                minimal = False
                break
            essai = [x for x in noyau if x != r]
            st, s = resoudre(essai, min(reste, max(2.0, temps_max_s * 0.1)))
            if st == cp_model.INFEASIBLE:
                noyau = [par_index[i] for i in s.sufficient_assumptions_for_infeasibility() if i in par_index]
            elif st not in (cp_model.OPTIMAL, cp_model.FEASIBLE):
                minimal = False
    el = [ElementConflit(regle=r, libelle=mod.regles.get(r, r)) for r in sorted(noyau)]
    if not el:
        return ExplicationInfaisabilite(methode="assumptions", minimal=True, conflit=[],
                                        message="Le problème est infaisable indépendamment des règles nommées (structure de la grille ou du calendrier).")
    return ExplicationInfaisabilite(
        methode="assumptions", minimal=minimal, conflit=el,
        message=_message(el, f"Conflit {'minimal ' if minimal else ''}entre {len(el)} règle(s) :"),
    )
