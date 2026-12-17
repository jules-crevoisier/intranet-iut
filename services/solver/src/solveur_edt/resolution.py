"""Résolution : mode pondéré ou lexicographique, décomposition, salles.

Reproductibilité : même instance, même graine et `workers = 1` donnent la même
solution tant que la limite de temps n'est pas atteinte (le temps est une
donnée non déterministe) ; avec plusieurs workers, le résultat peut varier.
"""

from __future__ import annotations

import os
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
    cp_model.UNKNOWN: "temps_ecoule",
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
    s.parameters.num_workers = opt.workers or min(8, os.cpu_count() or 1)
    s.parameters.linearization_level = 0
    s.parameters.cp_model_probing_level = 0
    for k, v in opt.parametres_cpsat.items():
        setattr(s.parameters, k, v)
    return s


def _solveur(opt, temps: float) -> cp_model.CpSolver:
    return parametrer(cp_model.CpSolver(), opt, temps)


FRACTION_RECHERCHE_GLOUTONNE = 0.4


def _faisabilite(mod: ModeleEdt, opt, temps: float) -> tuple[cp_model.CpSolver, int]:
    """Cherche une première solution sans objectif, en deux tentatives :

    1. recherche « gloutonne » à stratégie fixe (séances prises par rang de progression, chacune à sa
       première position possible), sur au plus 40 % du temps : trouve en quelques secondes une
       solution sur les instances de plusieurs centaines de séances, qui laissent de la place ;
    2. si elle n'aboutit pas dans ce temps, recherche par défaut de CP-SAT sur le temps restant
       (instances serrées, où l'ordre glouton mène à des impasses)."""
    debut = time.monotonic()
    m1 = mod.model.clone()
    ordre = mod.ordre_glouton()
    if ordre:
        m1.add_decision_strategy([m1.get_int_var_from_proto_index(v.index) for v in ordre],
                                 cp_model.CHOOSE_FIRST, cp_model.SELECT_MIN_VALUE)
        s1 = _solveur(opt, temps * FRACTION_RECHERCHE_GLOUTONNE)
        s1.parameters.search_branching = cp_model.FIXED_SEARCH
        st1 = s1.solve(m1)
        if st1 != cp_model.UNKNOWN:
            return s1, st1
    s2 = _solveur(opt, temps - (time.monotonic() - debut))
    return s2, s2.solve(mod.model)


def resoudre_modele(mod: ModeleEdt, temps_max: float, hint: Solution | None = None, mode: str | None = None) -> SortieModele:
    """Résout en deux phases quand le modèle a des critères souples.

    Phase 1 : faisabilité seule (aucun objectif), la recherche s'arrête à la première solution.
    Phase 2 : optimisation avec cette solution en indice, sur le temps restant. Si la phase 2
    n'améliore rien, la solution de la phase 1 est renvoyée (jamais « aucune solution » alors
    qu'une solution conforme existe). Sans solution à la fin du temps : statut « temps_ecoule »
    (et non « infaisable », qui exige une preuve)."""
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
        solver, st = _faisabilite(mod, opt, temps_max)
        statut = STATUTS.get(st, "temps_ecoule")
        if st in (cp_model.OPTIMAL, cp_model.FEASIBLE):
            return SortieModele(statut, mod.positions(solver), mod.extraire(solver), 0.0, 0.0, [])
        return SortieModele(statut, {}, [], None, None, [])

    # Phase 1 : faisabilité sans objectif. La première solution devient l'indice de la phase 2.
    base: SortieModele | None = None
    if hint is None:
        s1, st1 = _faisabilite(mod, opt, temps_max)
        if st1 not in (cp_model.OPTIMAL, cp_model.FEASIBLE):
            return SortieModele(STATUTS.get(st1, "temps_ecoule"), {}, [], None, None, [])
        base = SortieModele("realisable", mod.positions(s1), mod.extraire(s1), None, None,
                            [{"palier": "faisabilite", "statut": "realisable", "temps_s": round(time.monotonic() - debut, 3)}])
        stats.extend(base.paliers)
        mod.hint(Solution(placements=base.placements))
        if temps_max - (time.monotonic() - debut) < 1.0:
            return base
        temps_max = temps_max - (time.monotonic() - debut)
        debut = time.monotonic()

    def repli(sortie: SortieModele) -> SortieModele:
        """Aucune amélioration trouvée : on garde la solution de la phase 1."""
        if base is not None and sortie.statut not in ("optimal", "realisable"):
            return base
        return sortie

    return repli(_optimiser(mod, opt, mode, termes, paliers, temps_max, debut, stats))


def _optimiser(mod: ModeleEdt, opt, mode: str, termes, paliers, temps_max: float, debut: float, stats: list[dict]) -> SortieModele:
    m = mod.model

    def somme(ts):
        return cp_model.LinearExpr.sum([t.poids * t.expr for t in ts])

    if mode == "pondere" or len(paliers) == 1:
        m.minimize(somme(termes))
        solver = _solveur(opt, temps_max)
        st = solver.solve(m)
        statut = STATUTS.get(st, "temps_ecoule")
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
        statut = STATUTS.get(st, "temps_ecoule")
        if st not in (cp_model.OPTIMAL, cp_model.FEASIBLE):
            if derniere is None:
                return SortieModele(statut, {}, [], None, None, stats)
            stats.append({"palier": p, "statut": "temps_ecoule"})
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


def message_temps_ecoule(temps: float, n: int, detail: str | None = None) -> str:
    """Message actionnable : le temps est épuisé, l'infaisabilité n'est pas prouvée."""
    plus = int(max(2 * temps, 120) // 10 * 10)
    msg = (f"Temps écoulé sans solution : la limite de {temps:.0f} s est atteinte pour {n} séances, sans preuve que "
           f"l'emploi du temps soit impossible. Relancez avec une limite plus longue (par exemple {plus} s) ou "
           "assouplissez une règle très contraignante (indisponibilités, plafonds, salles).")
    return f"{detail} {msg}" if detail else msg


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
    statut = "temps_ecoule"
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
                if sortie.statut == "temps_ecoule":
                    message = f"Bloc {i + 1}/{len(blocs)} ({len(bloc)} séances) sans solution dans le temps imparti."
                else:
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
                    statut, message = "temps_ecoule", "Affectation des salles impossible après décomposition."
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
        if statut == "temps_ecoule":
            message = message_temps_ecoule(temps, n, message)
        return ResultatCalcul(statut=statut, solution=None, stats=stats, message=message)
    sol = Solution(placements=sorted(placements, key=lambda p: p.seance))
    rapport = verifier(inst, sol)
    return ResultatCalcul(statut=statut, solution=sol, criteres=rapport.criteres, stats=stats, message=message)
