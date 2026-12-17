"""Règles « positionnelles » : celles qui interdisent des positions (jour, début)
à une séance, indépendamment des autres séances. Sans OR-Tools.

Utilisé par le modèle CP-SAT (élagage ou littéraux d'hypothèse), par
l'explication d'infaisabilité et par l'estimation d'impact.
"""

from __future__ import annotations

from dataclasses import dataclass, field

from .contexte import Contexte
from .modeles import (
    Alternance,
    EvenementFixe,
    FenetreDates,
    Indisponibilite,
    JourReserve,
    ListeBlanche,
)

Externe = dict[tuple[str, str], dict[int, set[int]]]


@dataclass
class Filtre:
    regle: str
    libelle: str
    severite: str
    seance: str
    interdit: dict[int, set[int]]  # gday -> débuts interdits
    poids: int = 1
    palier: int = 1
    salle: str | None = None  # si renseigné : vaut pour le couple (séance, salle)


def libelle_contrainte(c) -> str:
    if c.libelle:
        return c.libelle
    return f"{c.type.replace('_', ' ').capitalize()} ({c.id})"


def positions_base(ctx: Contexte, sid: str) -> dict[int, set[int]]:
    """Positions structurellement possibles : jours ouverts, durée dans la journée, coupures."""
    starts = set(ctx.starts_possibles(ctx.seances[sid].duree))
    return {g: set(starts) for g in range(ctx.NG) if g not in ctx.ferme} if starts else {}


def _interdit_cases(ctx: Contexte, sid: str, cases: dict[int, set[int]]) -> dict[int, set[int]]:
    k = ctx.seances[sid].duree
    out: dict[int, set[int]] = {}
    for g, slots in cases.items():
        bad = {st for st in ctx.starts_possibles(k) if any(c in slots for c in range(st, st + k))}
        if bad:
            out[g] = bad
    return out


def _interdit_hors_cases(ctx: Contexte, sid: str, cases: dict[int, set[int]]) -> dict[int, set[int]]:
    k = ctx.seances[sid].duree
    out: dict[int, set[int]] = {}
    for g in range(ctx.NG):
        slots = cases.get(g, set())
        bad = {st for st in ctx.starts_possibles(k) if not all(c in slots for c in range(st, st + k))}
        if bad:
            out[g] = bad
    return out


def _jours_entiers(ctx: Contexte, sid: str, gdays) -> dict[int, set[int]]:
    starts = set(ctx.starts_possibles(ctx.seances[sid].duree))
    return {g: set(starts) for g in gdays}


def filtres(ctx: Contexte, externe: Externe | None = None) -> list[Filtre]:
    inst = ctx.inst
    out: list[Filtre] = []
    toutes = [s.id for s in inst.seances]

    # --- raccourcis portés par les séances ---
    for s in inst.seances:
        if s.fixe is not None:
            g = ctx.gday(s.fixe.semaine, s.fixe.jour)
            starts = set(ctx.starts_possibles(s.duree))
            interdit = {gd: set(starts) for gd in range(ctx.NG)}
            if g is not None and s.fixe.creneau in starts:
                interdit[g].discard(s.fixe.creneau)
            out.append(Filtre(f"fixe:{s.id}", f"Séance {s.id} imposée à une position", "dure", s.id, interdit))
        if s.fenetre is not None:
            interdit = _fenetre(ctx, s.id, s.fenetre.du, s.fenetre.au)
            out.append(Filtre(f"fenetre:{s.id}", f"Fenêtre de dates de la séance {s.id}", "dure", s.id, interdit))

    # --- contraintes décrites en données ---
    for c in inst.contraintes:
        if not c.actif:
            continue
        lib = libelle_contrainte(c)
        sev, poids, palier = c.severite, c.poids, c.palier
        if isinstance(c, EvenementFixe):
            if c.seance not in ctx.seances:
                continue
            s = ctx.seances[c.seance]
            g = ctx.gday(c.position.semaine, c.position.jour)
            starts = set(ctx.starts_possibles(s.duree))
            interdit = {gd: set(starts) for gd in range(ctx.NG)}
            if g is not None and c.position.creneau in starts:
                interdit[g].discard(c.position.creneau)
            out.append(Filtre(c.id, lib, "dure", s.id, interdit))
        elif isinstance(c, FenetreDates):
            for sid in ctx.selection(c.selecteur):
                out.append(Filtre(c.id, lib, sev, sid, _fenetre(ctx, sid, c.du, c.au), poids, palier))
        elif isinstance(c, Alternance):
            presentes = ctx.semaines_presence(c)
            cibles = set()
            for g in c.groupes:
                if g in ctx.groupes:
                    cibles |= ctx.apparentes(g)
            gdays_absents = [g for g in range(ctx.NG) if g // ctx.D not in presentes]
            for s in inst.seances:
                if cibles & set(s.groupes):
                    out.append(Filtre(c.id, lib, "dure", s.id, _jours_entiers(ctx, s.id, gdays_absents)))
        elif isinstance(c, JourReserve):
            cases = ctx.plage_cases(c.plage)
            cibles = None
            if c.groupes is not None:
                cibles = set()
                for g in c.groupes:
                    if g in ctx.groupes:
                        cibles |= ctx.apparentes(g)
            for s in inst.seances:
                if s.type in c.autorise:
                    continue
                if cibles is not None and not (cibles & set(s.groupes)):
                    continue
                out.append(Filtre(c.id, lib, "dure", s.id, _interdit_cases(ctx, s.id, cases)))
        elif isinstance(c, (Indisponibilite, ListeBlanche)):
            cases = ctx.cases_plages(c.plages)
            for rid in ctx.ressources_cible(c.cible):
                if c.cible.genre == "salle":
                    if sev == "souple":
                        raise ValueError(f"{c.id} : une indisponibilité de salle ne peut pas être souple")
                    for sid in toutes:
                        comp = ctx.salles_compatibles(sid)
                        if comp and rid in comp:
                            f = _interdit_cases if isinstance(c, Indisponibilite) else _interdit_hors_cases
                            out.append(Filtre(c.id, lib, "dure", sid, f(ctx, sid, cases), salle=rid))
                    continue
                for sid in ctx.seances_de_ressource(c.cible.genre, rid):
                    f = _interdit_cases if isinstance(c, Indisponibilite) else _interdit_hors_cases
                    out.append(Filtre(c.id, lib, sev, sid, f(ctx, sid, cases), poids, palier))

    # --- occupations externes (décomposition) ---
    if externe:
        for (genre, rid), cases in externe.items():
            if genre == "salle":
                for sid in toutes:
                    comp = ctx.salles_compatibles(sid)
                    if comp and rid in comp:
                        out.append(Filtre("externe", "Occupation par un bloc déjà planifié", "dure", sid,
                                          _interdit_cases(ctx, sid, cases), salle=rid))
                continue
            for sid in ctx.seances_de_ressource(genre, rid):
                out.append(Filtre("externe", "Occupation par un bloc déjà planifié", "dure", sid,
                                  _interdit_cases(ctx, sid, cases)))
    return [f for f in out if f.interdit]


def _fenetre(ctx: Contexte, sid: str, du, au) -> dict[int, set[int]]:
    starts = set(ctx.starts_possibles(ctx.seances[sid].duree))
    gdays = []
    for g in range(ctx.NG):
        d = ctx.date_de(g)
        if (du is not None and d < du) or (au is not None and d > au):
            gdays.append(g)
    return {g: set(starts) for g in gdays}


@dataclass
class Domaines:
    """Positions autorisées par séance après application des règles dures."""

    positions: dict[str, dict[int, set[int]]] = field(default_factory=dict)
    retirees_par: dict[str, dict[str, int]] = field(default_factory=dict)  # séance -> règle -> nb positions


def calculer_domaines(ctx: Contexte, fl: list[Filtre]) -> Domaines:
    dom = Domaines()
    for s in ctx.inst.seances:
        dom.positions[s.id] = positions_base(ctx, s.id)
    for f in fl:
        if f.severite != "dure" or f.salle is not None:
            continue
        pos = dom.positions[f.seance]
        n = 0
        for g, bad in f.interdit.items():
            if g in pos:
                avant = len(pos[g])
                pos[g] -= bad
                n += avant - len(pos[g])
        if n:
            dom.retirees_par.setdefault(f.seance, {})
            dom.retirees_par[f.seance][f.regle] = dom.retirees_par[f.seance].get(f.regle, 0) + n
    for sid, pos in dom.positions.items():
        dom.positions[sid] = {g: st for g, st in pos.items() if st}
    return dom
