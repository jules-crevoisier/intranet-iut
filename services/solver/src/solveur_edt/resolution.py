"""Résolution : mode pondéré ou lexicographique, décomposition, salles.

Reproductibilité : même instance, même graine et `workers = 1` donnent la même
solution tant que la limite de temps n'est pas atteinte (le temps est une
donnée non déterministe) ; avec plusieurs workers, le résultat peut varier.
"""

from __future__ import annotations

import time
from dataclasses import dataclass

from ortools.sat.python import cp_model

from . import domaines as dm
from .contexte import Contexte
from .modele_cpsat import ModeleEdt
from .modeles import (
    Instance,
    Placement,
    ResultatCalcul,
    Solution,
    StatistiquesCalcul,
)
from .salles import affecter_salles

STATUTS = {
    cp_model.OPTIMAL: "optimal",
    cp_model.FEASIBLE: "realisable",
    cp_model.INFEASIBLE: "infaisable",
    cp_model.MODEL_INVALID: "erreur",
}


@dataclass
class SortieModele:
    statut: str
    positions: dict[str, tuple[int, int]]
    placements: list[Placement]
    objectif: float | None
    borne: float | None
    paliers: list[dict]


def parametrer(s: cp_model.CpSolver, opt, temps: float) -> cp_model.CpSolver:
    """Paramètres retenus après essais : linéarisation et sondage désactivés
    (première solution 5 à 6 fois plus vite sur les instances de test)."""
    s.parameters.max_time_in_seconds = max(0.5, temps)
    s.parameters.random_seed = opt.graine
    s.parameters.num_workers = opt.workers
    s.parameters.linearization_level = 0
    s.parameters.cp_model_probing_level = 0
    for k, v in opt.parametres_cpsat.items():
        setattr(s.parameters, k, v)
    return s


def _solveur(opt, temps: float) -> cp_model.CpSolver:
    return parametrer(cp_model.CpSolver(), opt, temps)


def resoudre_modele(mod: ModeleEdt, temps_max: float, hint: Solution | None = None, mode: str | None = None) -> SortieModele:
    opt = mod.inst.options
    mode = mode or opt.mode
    termes = [t for t in mod.termes_finals() if not (isinstance(t.expr, int) and t.expr == 0)]
    if hint is not None:
        mod.hint(hint)
    m = mod.model
    debut = time.monotonic()
    paliers = sorted({t.palier for t in termes})
    stats: list[dict] = []
    if not termes:
        solver = _solveur(opt, temps_max)
        st = solver.solve(m)
        statut = STATUTS.get(st, "inconnu")
        if st in (cp_model.OPTIMAL, cp_model.FEASIBLE):
            return SortieModele(statut, mod.positions(solver), mod.extraire(solver), 0.0, 0.0, [])
        return SortieModele(statut, {}, [], None, None, [])

    def somme(ts):
        return cp_model.LinearExpr.sum([t.poids * t.expr for t in ts])

    if mode == "pondere" or len(paliers) == 1:
        m.minimize(somme(termes))
        solver = _solveur(opt, temps_max)
        st = solver.solve(m)
        statut = STATUTS.get(st, "inconnu")
        if st in (cp_model.OPTIMAL, cp_model.FEASIBLE):
            stats.append({"palier": "tous", "objectif": solver.objective_value, "statut": statut})
            return SortieModele(statut, mod.positions(solver), mod.extraire(solver), solver.objective_value,
                                solver.best_objective_bound, stats)
        return SortieModele(statut, {}, [], None, None, [])

    # lexicographique
    derniere: SortieModele | None = None
    for i, p in enumerate(paliers):
        reste = temps_max - (time.monotonic() - debut)
        part = max(0.5, reste / (len(paliers) - i))
        ts = [t for t in termes if t.palier == p]
        m.clear_objective() if hasattr(m, "clear_objective") else None
        m.minimize(somme(ts))
        solver = _solveur(opt, part)
        st = solver.solve(m)
        statut = STATUTS.get(st, "inconnu")
        if st not in (cp_model.OPTIMAL, cp_model.FEASIBLE):
            if derniere is None:
                return SortieModele(statut, {}, [], None, None, stats)
            stats.append({"palier": p, "statut": "inconnu"})
            derniere.statut = "realisable"
            derniere.paliers = stats
            return derniere
        stats.append({"palier": p, "objectif": solver.objective_value, "borne": solver.best_objective_bound, "statut": statut})
        derniere = SortieModele(statut if i == len(paliers) - 1 else "realisable", mod.positions(solver),
                                mod.extraire(solver), solver.objective_value, solver.best_objective_bound, stats)
        if i < len(paliers) - 1:
            m.add(somme(ts) <= int(round(solver.objective_value)))
            m.clear_hints()
            for sid, (g, s0) in derniere.positions.items():
                for gg, v in mod.x[sid].items():
                    m.add_hint(v, 1 if gg == g else 0)
                m.add_hint(mod.sl[sid], s0)
    assert derniere is not None
    if any(s.get("statut") != "optimal" for s in stats):
        derniere.statut = "realisable"
    else:
        derniere.statut = "optimal"
    return derniere


# ----------------------------------------------------------------------
def _blocs(ctx: Contexte) -> list[list[str]]:
    """Blocs de séances : une promotion (ou plusieurs si une séance les relie)."""
    parent: dict[str, str] = {}

    def trouver(a):
        while parent.setdefault(a, a) != a:
            parent[a] = parent[parent[a]]
            a = parent[a]
        return a

    for s in ctx.inst.seances:
        promos = {ctx.promotion(g) for g in s.groupes}
        premier = next(iter(promos))
        for p in promos:
            parent[trouver(p)] = trouver(premier)
    blocs: dict[str, list[str]] = {}
    for s in ctx.inst.seances:
        blocs.setdefault(trouver(ctx.promotion(s.groupes[0])), []).append(s.id)
    return sorted(blocs.values(), key=lambda b: -len(b))


def _externe_depuis(ctx: Contexte, positions: dict[str, tuple[int, int]], salles: dict[str, str | None]):
    ext: dm.Externe = {}
    for sid, (g, st) in positions.items():
        s = ctx.seances[sid]
        k = s.duree
        for e in s.enseignants:
            ext.setdefault(("enseignant", e), {}).setdefault(g, set()).update(range(st, st + k))
        r = salles.get(sid)
        if r:
            ext.setdefault(("salle", r), {}).setdefault(g, set()).update(range(st, st + k))
    return ext


def _charges(ctx: Contexte, positions):
    ch: dict[tuple[str, str, int], int] = {}
    for sid, (g, st) in positions.items():
        s = ctx.seances[sid]
        for e in s.enseignants:
            for key in (("enseignant", e, g // ctx.D), ("enseignant", e, -1 - g)):
                ch[key] = ch.get(key, 0) + s.duree
    return ch


def resoudre(inst: Instance, hint: Solution | None = None, filtres_extra=None, deplacements=None,
             temps_max: float | None = None, replan: bool = False) -> ResultatCalcul:
    from .verification import verifier

    opt = inst.options
    t0 = time.monotonic()
    temps = temps_max if temps_max is not None else opt.temps_max_s
    ctx = Contexte(inst)
    n = len(inst.seances)
    salles_mode = opt.salles
    if salles_mode == "auto":
        salles_mode = "dans_le_modele" if n <= 250 else "seconde_passe"
    if not inst.salles:
        salles_mode = "dans_le_modele"
    dans_modele = salles_mode == "dans_le_modele"
    blocs = _blocs(ctx)
    decomp = "aucune"
    if opt.decomposition == "par_promotion" and len(blocs) > 1:
        decomp = "par_promotion"
    elif opt.decomposition == "auto" and n > opt.seuil_decomposition and len(blocs) > 1 and deplacements is None:
        decomp = "par_promotion"

    if decomp != "aucune":
        # Les blocs se partagent les salles : elles restent dans le modèle de chaque bloc
        # (la seconde passe ne verrait pas les conflits entre blocs).
        salles_mode, dans_modele = "dans_le_modele", True

    placements: list[Placement] = []
    statut = "inconnu"
    paliers: list[dict] = []
    objectif = None
    borne = None
    message = None

    def construire(ids=None, **kw):
        mod = ModeleEdt(inst, ctx, seances=ids, salles_dans_modele=dans_modele, filtres_extra=filtres_extra, **kw)
        if deplacements is not None:
            mod.ajouter_deplacements(deplacements)
        if replan:
            for terme in mod.termes_finals():
                if terme.regle not in ("deplacements", "changements_salle"):
                    terme.palier = 1
        return mod

    mode_force = "lexicographique" if replan else None
    if decomp == "aucune":
        mod = construire()
        sortie = resoudre_modele(mod, temps * (0.8 if not dans_modele else 1.0), hint, mode_force)
        statut, placements, paliers, objectif, borne = sortie.statut, sortie.placements, sortie.paliers, sortie.objectif, sortie.borne
        if statut in ("optimal", "realisable") and not dans_modele:
            prefs = {s: v[2] for s, v in deplacements.items() if v[2]} if deplacements else None
            aff = affecter_salles(inst, ctx, sortie.positions, max(1.0, temps - (time.monotonic() - t0)), opt.graine, prefs=prefs)
            if aff is None:
                message = "Affectation des salles impossible en seconde passe : nouveau calcul avec les salles dans le modèle."
                dans_modele = True
                mod = construire()
                sortie = resoudre_modele(mod, max(2.0, temps - (time.monotonic() - t0)), hint, mode_force)
                statut, placements, paliers, objectif, borne = sortie.statut, sortie.placements, sortie.paliers, sortie.objectif, sortie.borne
                salles_mode = "dans_le_modele"
            else:
                placements = [p.model_copy(update={"salle": aff.get(p.seance)}) for p in placements]
    else:
        positions: dict[str, tuple[int, int]] = {}
        salles: dict[str, str | None] = {}
        statuts = []
        for i, bloc in enumerate(blocs):
            part = temps * len(bloc) / n
            ext = _externe_depuis(ctx, positions, salles if dans_modele else {})
            mod = construire(bloc, externe=ext, deja=dict(positions), ext_charge=_charges(ctx, positions))
            sortie = resoudre_modele(mod, max(1.0, part), None)
            statuts.append(sortie.statut)
            if sortie.statut not in ("optimal", "realisable"):
                statut = sortie.statut
                message = f"Bloc {i + 1}/{len(blocs)} sans solution ({len(bloc)} séances) ; les blocs précédents n'ont pas pu laisser de place."
                break
            positions.update(sortie.positions)
            for p in sortie.placements:
                salles[p.seance] = p.salle
            paliers.append({"bloc": i + 1, "seances": len(bloc), "statut": sortie.statut, "objectif": sortie.objectif})
        else:
            statut = "optimal" if all(s == "optimal" for s in statuts) else "realisable"
            if not dans_modele:
                aff = affecter_salles(inst, ctx, positions, max(1.0, temps * 0.2), opt.graine)
                if aff is None:
                    statut, message = "inconnu", "Affectation des salles impossible après décomposition."
                else:
                    salles = aff
            for sid, (g, st) in positions.items():
                semaine, jour = ctx.semaine_jour(g)
                placements.append(Placement(seance=sid, semaine=semaine, jour=jour, creneau=st, salle=salles.get(sid)))

    stats = StatistiquesCalcul(
        statut=statut, temps_s=round(time.monotonic() - t0, 3), objectif=objectif, borne=borne, graine=opt.graine,
        workers=opt.workers, decomposition=decomp, salles=salles_mode, paliers=paliers,
    )
    if statut not in ("optimal", "realisable"):
        return ResultatCalcul(statut=statut, solution=None, stats=stats, message=message)
    sol = Solution(placements=sorted(placements, key=lambda p: p.seance))
    rapport = verifier(inst, sol)
    return ResultatCalcul(statut=statut, solution=sol, criteres=rapport.criteres, stats=stats, message=message)
