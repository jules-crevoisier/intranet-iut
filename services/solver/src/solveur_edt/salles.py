"""Seconde passe : affectation des salles une fois les horaires fixés.

Les horaires étant connus, le problème devient une affectation séance -> salle
avec exclusion mutuelle des séances simultanées. Petit modèle CP-SAT, rapide,
qui minimise le surdimensionnement. Si aucune affectation n'existe, l'appelant
résout à nouveau avec les salles dans le modèle principal.
"""

from __future__ import annotations

from ortools.sat.python import cp_model

from . import domaines as dm
from .contexte import Contexte
from .modeles import Instance


def affecter_salles(
    inst: Instance,
    ctx: Contexte,
    positions: dict[str, tuple[int, int]],
    temps_max_s: float = 20.0,
    graine: int = 0,
    externe: dm.Externe | None = None,
    seances: list[str] | None = None,
    prefs: dict[str, str] | None = None,
) -> dict[str, str | None] | None:
    ids = [s for s in (seances if seances is not None else positions) if s in positions]
    m = cp_model.CpModel()
    r: dict[str, dict[str, cp_model.IntVar]] = {}
    res: dict[str, str | None] = {}
    interdits: dict[tuple[str, str], dict[int, set[int]]] = {}
    for f in dm.filtres(ctx, externe):
        if f.salle is not None and f.seance in positions:
            d = interdits.setdefault((f.seance, f.salle), {})
            for g, bad in f.interdit.items():
                d.setdefault(g, set()).update(bad)
    waste = []
    for sid in ids:
        comp = ctx.salles_compatibles(sid)
        if comp is None:
            res[sid] = None
            continue
        g, st = positions[sid]
        ok = [x for x in comp if st not in interdits.get((sid, x), {}).get(g, set())]
        if not ok:
            return None
        r[sid] = {x: m.new_bool_var(f"r_{sid}_{x}") for x in ok}
        m.add_exactly_one(r[sid].values())
        if inst.options.penaliser_surdimensionnement:
            need = ctx.besoin_capacite(sid)
            waste.append(sum(((ctx.salles[x].capacite - need) // 10) * v for x, v in r[sid].items()))
    par_salle: dict[str, list[str]] = {}
    for sid, rs in r.items():
        for x in rs:
            par_salle.setdefault(x, []).append(sid)
    for x, sids in par_salle.items():
        debuts = sorted({ctx.S * positions[s][0] + positions[s][1] for s in sids})
        for t in debuts:
            actifs = [
                r[s][x]
                for s in sids
                if ctx.S * positions[s][0] + positions[s][1] <= t < ctx.S * positions[s][0] + positions[s][1] + ctx.seances[s].duree
            ]
            if len(actifs) > 1:
                m.add_at_most_one(actifs)
    changements = [r[s][x].Not() for s, x in (prefs or {}).items() if s in r and x in r[s]]
    obj = list(waste) + [1000 * c for c in changements]
    if obj:
        m.minimize(cp_model.LinearExpr.sum(obj))
    solver = cp_model.CpSolver()
    solver.parameters.max_time_in_seconds = temps_max_s
    solver.parameters.random_seed = graine
    solver.parameters.num_workers = 1
    st = solver.solve(m)
    if st not in (cp_model.OPTIMAL, cp_model.FEASIBLE):
        return None
    for sid, rs in r.items():
        res[sid] = next(x for x, v in rs.items() if solver.boolean_value(v))
    return res
