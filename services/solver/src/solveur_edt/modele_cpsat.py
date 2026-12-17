"""Construction du modèle CP-SAT à partir d'une instance générique.

Représentation : pour chaque séance s,
  - x[s][g]  booléen « la séance a lieu le jour global g » (un seul vrai) ;
  - sl[s]    entier : créneau de début dans la journée ;
  - début    = sum(g * S * x[s][g]) + sl[s]  (indice absolu de créneau).
Les règles positionnelles (indisponibilités, fenêtres...) restreignent le domaine
de `sl` jour par jour. En mode « explication », chaque règle dure porte un
littéral d'hypothèse (assumption) et rien n'est élagué : le noyau d'infaisabilité
désigne alors un ensemble de règles en conflit.
"""

from __future__ import annotations

import math
from dataclasses import dataclass, field

from ortools.sat.python import cp_model

from . import domaines as dm
from .contexte import Contexte
from .modeles import (
    Alternance,
    CreneauxDefavorables,
    EquiteDefavorables,
    Etalement,
    EvaluationApresContenu,
    Instance,
    JourneeLongue,
    NonChevauchement,
    PlafondHebdo,
    PlafondJournalier,
    Placement,
    Solution,
    Synchronisation,
    TdAvantTp,
    Trous,
)

Dom = cp_model.Domain


@dataclass
class Terme:
    regle: str
    libelle: str
    palier: int
    poids: int
    expr: object  # LinearExpr

    def valeur(self, solver: cp_model.CpSolver) -> int:
        if isinstance(self.expr, int):
            return self.expr
        return int(solver.value(self.expr))


class ModeleEdt:
    def __init__(
        self,
        inst: Instance,
        ctx: Contexte | None = None,
        *,
        explication: bool = False,
        seances: list[str] | None = None,
        externe: dm.Externe | None = None,
        deja: dict[str, tuple[int, int]] | None = None,
        filtres_extra: list[dm.Filtre] | None = None,
        salles_dans_modele: bool = True,
        ext_charge: dict[tuple[str, str, int], int] | None = None,
    ):
        self.inst = inst
        self.ctx = ctx or Contexte(inst)
        self.explication = explication
        self.model = cp_model.CpModel()
        self.ids = list(seances) if seances is not None else [s.id for s in inst.seances]
        self.set_ids = set(self.ids)
        self.deja = deja or {}
        self.externe = externe
        self.ext_charge = ext_charge or {}
        self.salles_dans_modele = salles_dans_modele and bool(inst.salles)
        self.regles: dict[str, str] = {}
        self.lits: dict[str, cp_model.IntVar] = {}
        self.termes: list[Terme] = []
        self.x: dict[str, dict[int, cp_model.IntVar]] = {}
        self.sl: dict[str, cp_model.IntVar] = {}
        self.debut: dict[str, object] = {}
        self.r: dict[str, dict[str, cp_model.IntVar]] = {}
        self.sans_position: list[str] = []
        self._indic: dict[tuple, cp_model.IntVar | None] = {}
        self._jour: dict[tuple, tuple] = {}
        fl = dm.filtres(self.ctx, externe) + list(filtres_extra or [])
        self.filtres = [f for f in fl if f.seance in self.set_ids]
        self.domaines = dm.calculer_domaines(self.ctx, self.filtres)
        self._noeuds: list[str] | None = None
        self._terme_regle: dict[str, Terme] = {}
        self._construire()

    # ------------------------------------------------------------------
    # outils
    # ------------------------------------------------------------------
    def regle(self, rid: str, libelle: str) -> list:
        """Enregistre une règle dure ; renvoie les littéraux d'application."""
        self.regles.setdefault(rid, libelle)
        if not self.explication:
            return []
        if rid not in self.lits:
            self.lits[rid] = self.model.new_bool_var(f"regle_{rid}")
        return [self.lits[rid]]

    def fin(self, sid: str):
        if sid in self.debut:
            return self.debut[sid] + self.ctx.seances[sid].duree
        if sid in self.deja:
            g, st = self.deja[sid]
            return g * self.ctx.S + st + self.ctx.seances[sid].duree
        return None

    def deb(self, sid: str):
        if sid in self.debut:
            return self.debut[sid]
        if sid in self.deja:
            g, st = self.deja[sid]
            return g * self.ctx.S + st
        return None

    def ajouter_terme(self, regle, libelle, palier, poids, expr):
        self.termes.append(Terme(regle, libelle, palier, poids, expr))

    # ------------------------------------------------------------------
    # construction
    # ------------------------------------------------------------------
    def _construire(self) -> None:
        self._variables()
        self._filtres_positionnels()
        self._salles()
        self._non_chevauchement()
        self._precedences()
        self._plafonds()
        self._jours()
        self._defavorables()
        self._td_tp_synchro_etalement()
        self._equite()

    def _variables(self) -> None:
        m, ctx = self.model, self.ctx
        for sid in self.ids:
            pos = dm.positions_base(ctx, sid) if self.explication else self.domaines.positions[sid]
            if not pos:
                self.sans_position.append(sid)
                self.x[sid] = {}
                if not self.explication:
                    m.add_bool_or([])
                    continue
                lit = self.regle(f"domaine:{sid}", f"Aucune position possible pour la séance {sid}")
                m.add_bool_or([]).only_enforce_if(lit)
                self.sl[sid] = m.new_int_var(0, 0, f"sl_{sid}")
                self.debut[sid] = self.sl[sid]
                continue
            xs = {g: m.new_bool_var(f"x_{sid}_{g}") for g in pos}
            self.x[sid] = xs
            m.add_exactly_one(xs.values())
            union = sorted(set().union(*pos.values()))
            sl = m.new_int_var_from_domain(Dom.from_values(union), f"sl_{sid}")
            self.sl[sid] = sl
            for g, st in pos.items():
                if len(st) != len(union):
                    m.add_linear_expression_in_domain(sl, Dom.from_values(sorted(st))).only_enforce_if(xs[g])
            absolus = sorted(g * ctx.S + s for g, st in pos.items() for s in st)
            T = m.new_int_var_from_domain(Dom.from_values(absolus), f"T_{sid}")
            m.add(T == cp_model.LinearExpr.sum([g * ctx.S * v for g, v in xs.items()]) + sl)
            self.debut[sid] = T

    def _restreindre(self, sid: str, g: int, permis: set[int], enf: list) -> None:
        """Si x[sid][g] (et enf) alors sl dans `permis`."""
        xg = self.x[sid].get(g)
        if xg is None:
            return
        if not permis:
            self.model.add_bool_or([xg.Not(), *[e.Not() for e in enf]])
            return
        self.model.add_linear_expression_in_domain(self.sl[sid], Dom.from_values(sorted(permis))).only_enforce_if([xg, *enf])

    def _filtres_positionnels(self) -> None:
        ctx = self.ctx
        groupes: dict[tuple, dict[int, set[int]]] = {}
        meta: dict[tuple, dm.Filtre] = {}
        for f in self.filtres:
            if f.seance not in self.x or not self.x[f.seance]:
                continue
            cle = (f.regle, f.seance, f.salle, f.severite)
            d = groupes.setdefault(cle, {})
            for g, bad in f.interdit.items():
                d.setdefault(g, set()).update(bad)
            meta[cle] = f
        for cle, interdit in groupes.items():
            f = meta[cle]
            sid = f.seance
            base = dm.positions_base(ctx, sid)
            if f.salle is not None:
                continue  # traité avec les salles
            if f.severite == "dure":
                if not self.explication:
                    continue  # déjà élagué
                lit = self.regle(f.regle, f.libelle)
                for g, bad in interdit.items():
                    if g in self.x[sid]:
                        self._restreindre(sid, g, base.get(g, set()) - bad, lit)
            else:
                viol = self.model.new_bool_var(f"viol_{f.regle}_{sid}")
                for g in self.x[sid]:
                    bad = interdit.get(g)
                    if bad:
                        self._restreindre(sid, g, base.get(g, set()) - bad, [viol.Not()])
                self.ajouter_terme_regle(f, viol)

    def ajouter_terme_regle(self, f: dm.Filtre, viol) -> None:
        t = self._terme_regle.get(f.regle)
        if t is None:
            t = Terme(f.regle, f.libelle, f.palier, f.poids, [])
            self._terme_regle[f.regle] = t
            self.termes.append(t)
        t.expr.append(viol)

    def _finaliser_termes(self) -> None:
        for t in self.termes:
            if isinstance(t.expr, list):
                t.expr = cp_model.LinearExpr.sum(t.expr)

    # ---- salles -------------------------------------------------------
    def _salles(self) -> None:
        m, ctx = self.model, self.ctx
        if not self.salles_dans_modele:
            return
        extra = {}
        for f in self.filtres:
            if f.salle is not None and f.seance in self.set_ids:
                extra.setdefault((f.seance, f.salle), []).append(f)
        waste = []
        for sid in self.ids:
            if not self.x.get(sid):
                continue
            comp = ctx.salles_compatibles(sid)
            if comp is None:
                continue
            if not comp:
                lit = self.regle(f"salle:{sid}", f"Aucune salle compatible avec la séance {sid}")
                m.add_bool_or([]).only_enforce_if(lit) if self.explication else m.add_bool_or([])
                continue
            rs = {r: m.new_bool_var(f"r_{sid}_{r}") for r in comp}
            self.r[sid] = rs
            m.add_exactly_one(rs.values())
            base = dm.positions_base(ctx, sid)
            for r, v in rs.items():
                for f in extra.get((sid, r), []):
                    lit = self.regle(f.regle, f.libelle)
                    for g, bad in f.interdit.items():
                        if g in self.x[sid]:
                            self._restreindre(sid, g, base.get(g, set()) - bad, [v, *lit])
            if self.inst.options.penaliser_surdimensionnement:
                need = ctx.besoin_capacite(sid)
                waste.append(sum(((ctx.salles[r].capacite - need) // 10) * v for r, v in rs.items()))
        if waste:
            self.ajouter_terme("ajustement_salles", "Ajustement de la capacité des salles", 99, 1,
                               cp_model.LinearExpr.sum(waste))

    # ---- non chevauchement -------------------------------------------
    def _noeuds_groupes(self) -> list[str]:
        if self._noeuds is None:
            ctx = self.ctx
            avec = {g for sid in self.ids for g in ctx.seances[sid].groupes}
            self._noeuds = [g for g in avec if not any(h != g and h in avec for h in ctx.descendants[g])]
            self._noeuds.sort()
        return self._noeuds

    def _active(self, genre: str) -> bool:
        cs = [c for c in self.inst.contraintes if isinstance(c, NonChevauchement) and c.actif]
        return True if not cs else any(genre in c.ressources for c in cs)

    def _intervalle(self, sid: str, rid: str, lit: list, extra_pres=None, tag=""):
        k = self.ctx.seances[sid].duree
        if not self.explication and extra_pres is None:
            if ("iv", sid) not in self._indic:
                self._indic[("iv", sid)] = self.model.new_fixed_size_interval_var(self.debut[sid], k, f"iv_{sid}")
            return self._indic[("iv", sid)]
        pres = None
        if extra_pres is not None and lit:
            pres = self.model.new_bool_var(f"p_{sid}_{tag}")
            self.model.add_bool_and([extra_pres, lit[0]]).only_enforce_if(pres)
            self.model.add_bool_or([extra_pres.Not(), lit[0].Not(), pres])
        elif extra_pres is not None:
            pres = extra_pres
        else:
            pres = lit[0]
        return self.model.new_optional_fixed_size_interval_var(self.debut[sid], k, pres, f"ivo_{sid}_{tag}")

    def _non_chevauchement(self) -> None:
        ctx, m = self.ctx, self.model
        ids = {s for s in self.ids if self.x.get(s)}
        if self._active("enseignant"):
            for e, sids in ctx.seances_par_enseignant.items():
                sids = [s for s in sids if s in ids]
                if len(sids) > 1:
                    lit = self.regle(f"chevauchement:enseignant:{e}", f"Un enseignant ne peut pas être à deux endroits ({e})")
                    m.add_no_overlap([self._intervalle(s, e, lit, tag=f"e{e}") for s in sids])
        if self._active("groupe"):
            vus = set()
            for g in self._noeuds_groupes():
                sids = tuple(sorted(s for s in ctx.seances_par_groupe_charge[g] if s in ids))
                if len(sids) > 1 and sids not in vus:
                    vus.add(sids)
                    lit = self.regle(f"chevauchement:groupe:{g}", f"Un groupe ne peut pas suivre deux séances à la fois ({g})")
                    m.add_no_overlap([self._intervalle(s, g, lit, tag=f"g{g}") for s in sids])
        if self._active("salle") and self.r:
            par_salle: dict[str, list[str]] = {}
            for sid, rs in self.r.items():
                for r in rs:
                    par_salle.setdefault(r, []).append(sid)
            for r, sids in par_salle.items():
                if len(sids) > 1:
                    lit = self.regle(f"chevauchement:salle:{r}", f"Une salle ne peut accueillir qu'une séance à la fois ({r})")
                    m.add_no_overlap([self._intervalle(s, r, lit, extra_pres=self.r[s][r], tag=f"r{r}") for s in sids])
        if self._active("salle") and not self.salles_dans_modele and self.inst.salles and not self.explication:
            # Relaxation (condition de Hall) : pour chaque ensemble de salles compatibles R, les séances
            # dont toutes les salles possibles sont dans R ne dépassent jamais |R| simultanément.
            compat = {s: frozenset(c) for s in ids if (c := ctx.salles_compatibles(s)) is not None}
            ensembles = set(compat.values()) | {frozenset(r.id for r in self.inst.salles)}
            for R in sorted(ensembles, key=lambda e: (len(e), sorted(e))):
                sous = [s for s, c in compat.items() if c <= R]
                if len(sous) <= len(R):
                    continue
                ivs = [self._intervalle(s, "", []) for s in sous]
                if len(R) == 1:
                    m.add_no_overlap(ivs)
                else:
                    m.add_cumulative(ivs, [1] * len(ivs), len(R))

    # ---- ordre -------------------------------------------------------
    def _avant(self, a: str, b: str, lit: list) -> None:
        """a se termine avant le début de b."""
        fa, db = self.fin(a), self.deb(b)
        if fa is None or db is None:
            return
        if isinstance(fa, int) and isinstance(db, int):
            if fa > db:
                self.model.add_bool_or([]).only_enforce_if(lit) if lit else self.model.add_bool_or([])
            return
        c = self.model.add(db >= fa)
        if lit:
            c.only_enforce_if(lit)

    def _precedences(self) -> None:
        ctx = self.ctx
        suites: dict[str, list[tuple[int, str]]] = {}
        for s in ctx.inst.seances:
            if s.progression is not None:
                suites.setdefault(s.progression.suite, []).append((s.progression.rang, s.id))
        for suite, lst in suites.items():
            lst.sort()
            lit = self.regle(f"progression:{suite}", f"Ordre de progression de la suite {suite}")
            groupes: dict[int, list[str]] = {}
            for r, s in lst:
                groupes.setdefault(r, []).append(s)
            rangs = sorted(groupes)
            for r1, r2 in zip(rangs, rangs[1:]):
                for a in groupes[r1]:
                    for b in groupes[r2]:
                        self._avant(a, b, lit)
        for s in ctx.inst.seances:
            if s.apres and s.id in self.set_ids:
                lit = self.regle(f"apres:{s.id}", f"La séance {s.id} doit suivre ses prérequis")
                for a in s.apres:
                    self._avant(a, s.id, lit)
        for c in self.inst.contraintes:
            if isinstance(c, EvaluationApresContenu) and c.actif:
                lit = self.regle(c.id, dm.libelle_contrainte(c))
                for e in ctx.inst.seances:
                    if e.type not in c.types_evaluation or (c.matieres is not None and e.matiere not in c.matieres):
                        continue
                    ge = ctx.groupes_effectifs(e.id)
                    for s in ctx.inst.seances:
                        if s.matiere == e.matiere and s.type not in c.types_evaluation and set(s.groupes) & ge:
                            self._avant(s.id, e.id, lit)

    # ---- plafonds ------------------------------------------------------
    def _liste_ressource(self, genre: str, rid: str) -> list[str]:
        ctx = self.ctx
        l = ctx.seances_par_enseignant.get(rid, []) if genre == "enseignant" else ctx.seances_par_groupe_charge.get(rid, [])
        return [s for s in l if self.x.get(s)]

    def _plafonds(self) -> None:
        ctx, m = self.ctx, self.model
        for c in self.inst.contraintes:
            if not c.actif or not isinstance(c, (PlafondHebdo, PlafondJournalier)):
                continue
            if c.cible.genre == "salle":
                continue
            hebdo = isinstance(c, PlafondHebdo)
            soft = c.severite == "souple"
            lit = [] if soft else self.regle(c.id, dm.libelle_contrainte(c))
            excs = []
            for rid in ctx.ressources_cible(c.cible):
                sids = self._liste_ressource(c.cible.genre, rid)
                if not sids:
                    continue
                total = sum(ctx.seances[s].duree for s in sids)
                if total <= c.max_creneaux and not self.ext_charge:
                    continue
                unites: dict[int, list] = {}
                for s in sids:
                    k = ctx.seances[s].duree
                    for g, v in self.x[s].items():
                        u = g // ctx.D if hebdo else g
                        unites.setdefault(u, []).append(k * v)
                for u, terms in unites.items():
                    if hebdo and c.semaines is not None and ctx.semaines[u].numero not in c.semaines:
                        continue
                    ext = self.ext_charge.get((c.cible.genre, rid, u if hebdo else -1 - u), 0)
                    cap = c.max_creneaux - ext
                    charge = cp_model.LinearExpr.sum(terms)
                    if soft:
                        e = m.new_int_var(0, total, f"exc_{c.id}_{rid}_{u}")
                        m.add(e >= charge - cap)
                        excs.append(e)
                    else:
                        cs = m.add(charge <= cap)
                        if lit:
                            cs.only_enforce_if(lit)
            if soft and excs:
                self.ajouter_terme(c.id, dm.libelle_contrainte(c), c.palier, c.poids, cp_model.LinearExpr.sum(excs))

    # ---- journées : trous, amplitude ----------------------------------
    def _info_jour(self, kind: str, rid: str, g: int):
        """(actif, début, fin, occupation) pour une ressource un jour donné, ou None."""
        cle = (kind, rid, g)
        if cle in self._jour:
            return self._jour[cle]
        ctx, m = self.ctx, self.model
        sids = [s for s in self._liste_ressource(kind, rid) if g in self.x[s]]
        if len(sids) < 2:
            self._jour[cle] = None
            return None
        b = m.new_int_var(0, ctx.S, f"b_{kind}_{rid}_{g}")
        e = m.new_int_var(0, ctx.S, f"e_{kind}_{rid}_{g}")
        occ = []
        for s in sids:
            k, v = ctx.seances[s].duree, self.x[s][g]
            m.add(b <= self.sl[s]).only_enforce_if(v)
            m.add(e >= self.sl[s] + k).only_enforce_if(v)
            occ.append(k * v)
        self._jour[cle] = (b, e, cp_model.LinearExpr.sum(occ))
        return self._jour[cle]

    def _ressources_vues(self, cible) -> list[tuple[str, str]]:
        if cible.genre == "salle":
            return []
        if cible.ids is None:
            if cible.genre == "groupe":
                return [("groupe", g) for g in self._noeuds_groupes()]
            return [("enseignant", e) for e in self.ctx.seances_par_enseignant]
        return [(cible.genre, r) for r in cible.ids]

    def _jours(self) -> None:
        ctx, m = self.ctx, self.model
        for c in self.inst.contraintes:
            if not c.actif or not isinstance(c, (Trous, JourneeLongue)):
                continue
            soft = c.severite == "souple"
            lit = [] if soft else self.regle(c.id, dm.libelle_contrainte(c))
            excs = []
            for kind, rid in self._ressources_vues(c.cible):
                for g in range(ctx.NG):
                    info = self._info_jour(kind, rid, g)
                    if info is None:
                        continue
                    b, e, occ = info
                    if isinstance(c, Trous):
                        if soft:
                            v = m.new_int_var(0, ctx.S, "")
                            m.add(v >= e - b - occ)
                            excs.append(v)
                        else:
                            cs = m.add(e - b - occ <= c.max_creneaux_vides)
                            cs.only_enforce_if(lit) if lit else None
                    else:
                        if soft:
                            v = m.new_int_var(0, ctx.S, "")
                            m.add(v >= e - b - c.seuil_creneaux)
                            excs.append(v)
                        else:
                            cs = m.add(e - b <= c.seuil_creneaux)
                            cs.only_enforce_if(lit) if lit else None
            if soft and excs:
                self.ajouter_terme(c.id, dm.libelle_contrainte(c), c.palier, c.poids, cp_model.LinearExpr.sum(excs))

    # ---- créneaux défavorables --------------------------------------
    def indicateur(self, sid: str, mauvais: frozenset[int], jours: frozenset[int] | None):
        """Booléen exact : la séance occupe un créneau défavorable (aux jours donnés)."""
        cle = ("ind", sid, mauvais, jours)
        if cle in self._indic:
            return self._indic[cle]
        ctx, m = self.ctx, self.model
        k = ctx.seances[sid].duree
        starts = ctx.starts_possibles(k)
        mauv = {st for st in starts if any(c in mauvais for c in range(st, st + k))}
        if not mauv or not self.x.get(sid):
            self._indic[cle] = None
            return None
        v = m.new_bool_var(f"def_{sid}")
        bons = sorted(set(starts) - mauv)
        hors = [self.x[sid][g] for g in self.x[sid] if jours is not None and (g % ctx.D) not in jours]
        dedans = [g for g in self.x[sid] if jours is None or (g % ctx.D) in jours]
        for g in hors:
            m.add(v == 0).only_enforce_if(g)
        for g in dedans:
            xg = self.x[sid][g]
            m.add_linear_expression_in_domain(self.sl[sid], Dom.from_values(sorted(mauv))).only_enforce_if([xg, v])
            if bons:
                m.add_linear_expression_in_domain(self.sl[sid], Dom.from_values(bons)).only_enforce_if([xg, v.Not()])
            else:
                m.add_bool_or([xg.Not(), v])
        self._indic[cle] = v
        return v

    def _mauvais(self, c) -> frozenset[int]:
        s = set(c.creneaux or [])
        if c.premier:
            s.add(0)
        if c.dernier:
            s.add(self.ctx.S - 1)
        return frozenset(s)

    def _defavorables(self) -> None:
        for c in self.inst.contraintes:
            if c.actif and isinstance(c, CreneauxDefavorables):
                sel = [s for s in self.ctx.selection(c.selecteur) if s in self.set_ids]
                jours = frozenset(c.jours) if c.jours is not None else None
                vs = [self.indicateur(s, self._mauvais(c), jours) for s in sel]
                vs = [v for v in vs if v is not None]
                if vs:
                    self.ajouter_terme(c.id, dm.libelle_contrainte(c), c.palier, c.poids, cp_model.LinearExpr.sum(vs))

    # ---- TD avant TP, synchronisation, étalement ---------------------
    def _td_tp_synchro_etalement(self) -> None:
        ctx, m = self.ctx, self.model
        for c in self.inst.contraintes:
            if not c.actif:
                continue
            if isinstance(c, TdAvantTp):
                soft = c.severite == "souple"
                lit = [] if soft else self.regle(c.id, dm.libelle_contrainte(c))
                viols = []
                for a in ctx.inst.seances:
                    if a.type not in c.types_avant or a.numero is None or a.id not in self.set_ids:
                        continue
                    ga = ctx.groupes_effectifs(a.id)
                    for b in ctx.inst.seances:
                        if b.type in c.types_apres and b.numero == a.numero and b.matiere == a.matiere \
                                and b.id in self.set_ids and set(b.groupes) & ga and self.x.get(a.id) and self.x.get(b.id):
                            if soft:
                                v = m.new_bool_var("")
                                m.add(self.debut[b.id] >= self.fin(a.id)).only_enforce_if(v.Not())
                                viols.append(v)
                            else:
                                self._avant(a.id, b.id, lit)
                if soft and viols:
                    self.ajouter_terme(c.id, dm.libelle_contrainte(c), c.palier, c.poids, cp_model.LinearExpr.sum(viols))
            elif isinstance(c, Synchronisation):
                soft = c.severite == "souple"
                lit = [] if soft else self.regle(c.id, dm.libelle_contrainte(c))
                cles: dict[str, list[str]] = {}
                for s in ctx.inst.seances:
                    if s.synchro and s.id in self.set_ids and self.x.get(s.id) and (c.cles is None or s.synchro in c.cles):
                        cles.setdefault(s.synchro, []).append(s.id)
                viols = []
                for lst in cles.values():
                    lst.sort()
                    for a, b in zip(lst, lst[1:]):
                        if soft:
                            v = m.new_bool_var("")
                            m.add(self.debut[a] == self.debut[b]).only_enforce_if(v.Not())
                            viols.append(v)
                        else:
                            cs = m.add(self.debut[a] == self.debut[b])
                            cs.only_enforce_if(lit) if lit else None
                if soft and viols:
                    self.ajouter_terme(c.id, dm.libelle_contrainte(c), c.palier, c.poids, cp_model.LinearExpr.sum(viols))
            elif isinstance(c, Etalement):
                series: dict[tuple, list[str]] = {}
                for sid in ctx.selection(c.selecteur):
                    if sid in self.set_ids and self.x.get(sid):
                        s = ctx.seances[sid]
                        series.setdefault((s.matiere, s.type, tuple(sorted(s.groupes))), []).append(sid)
                excs = []
                for lst in series.values():
                    n = len(lst)
                    if n < 2:
                        continue
                    semaines = sorted({g // ctx.D for s in lst for g in self.x[s]})
                    if len(semaines) < 2:
                        continue
                    cible = math.ceil(n / len(semaines))
                    for w in semaines:
                        terms = [v for s in lst for g, v in self.x[s].items() if g // ctx.D == w]
                        e = m.new_int_var(0, n, "")
                        m.add(e >= cp_model.LinearExpr.sum(terms) - cible)
                        excs.append(e)
                if excs:
                    self.ajouter_terme(c.id, dm.libelle_contrainte(c), c.palier, c.poids, cp_model.LinearExpr.sum(excs))

    # ---- équité ---------------------------------------------------------
    def _equite(self) -> None:
        ctx, m = self.ctx, self.model
        for c in self.inst.contraintes:
            if not (c.actif and isinstance(c, EquiteDefavorables)):
                continue
            mauvais = self._mauvais(c)
            jours = frozenset(c.jours) if c.jours is not None else None
            if c.ressource == "enseignant":
                res = [(e, self._liste_ressource("enseignant", e)) for e in ctx.seances_par_enseignant]
            else:
                res = [(g, self._liste_ressource("groupe", g)) for g in self._noeuds_groupes()]
            ratios = []
            for rid, sids in res:
                sids = [s for s in sids if s in self.set_ids]
                vs = [self.indicateur(s, mauvais, jours) for s in sids]
                vs = [v for v in vs if v is not None]
                if len(sids) < 2 or not vs:
                    continue
                total = len(sids)
                ratio = m.new_int_var(0, 100, f"ratio_{rid}")
                cnt = cp_model.LinearExpr.sum(vs)
                m.add(ratio * total <= 100 * cnt)
                m.add(100 * cnt <= ratio * total + total - 1)
                ratios.append(ratio)
            if len(ratios) >= 2:
                mx, mn = m.new_int_var(0, 100, ""), m.new_int_var(0, 100, "")
                for r in ratios:
                    m.add(mx >= r)
                    m.add(mn <= r)
                self.ajouter_terme(c.id, dm.libelle_contrainte(c), c.palier, c.poids, mx - mn)

    # ------------------------------------------------------------------
    # services
    # ------------------------------------------------------------------
    def termes_finals(self) -> list[Terme]:
        self._finaliser_termes()
        return self.termes

    def ajouter_deplacements(self, ancienne: dict[str, tuple[int, int, str | None]], palier: int = 0, poids: int = 1000, poids_salle: int = 1):
        """Terme « nombre de séances déplacées » (+ changements de salle) par rapport à `ancienne`."""
        m = self.model
        moved = []
        autres = []
        for sid, (g, st, salle) in ancienne.items():
            if sid not in self.x or not self.x[sid]:
                continue
            xg = self.x[sid].get(g)
            if xg is None or st not in self.domaines.positions.get(sid, {}).get(g, {st} if self.explication else set()):
                moved.append(1)
                continue
            is_st = m.new_bool_var("")
            m.add(self.sl[sid] == st).only_enforce_if(is_st)
            m.add(self.sl[sid] != st).only_enforce_if(is_st.Not())
            stay = m.new_bool_var("")
            m.add_implication(stay, xg)
            m.add_implication(stay, is_st)
            m.add_bool_or([xg.Not(), is_st.Not(), stay])
            moved.append(stay.Not())
            if salle is not None and sid in self.r and salle in self.r[sid]:
                autres.append(self.r[sid][salle].Not())
        self.ajouter_terme("deplacements", "Séances déplacées", palier, poids, cp_model.LinearExpr.sum(moved) if moved else 0)
        if autres:
            self.ajouter_terme("changements_salle", "Changements de salle", palier, poids_salle, cp_model.LinearExpr.sum(autres))

    def ordre_glouton(self) -> list:
        """Débuts de séances dans l'ordre de la stratégie gloutonne : par rang de progression
        (les premières séances de chaque suite d'abord), puis par identifiant."""
        res = []
        for sid in self.ids:
            v = self.debut.get(sid)
            if isinstance(v, cp_model.IntVar) and self.x.get(sid):
                se = self.ctx.seances[sid]
                res.append(((se.progression.rang if se.progression else 0), sid, v))
        res.sort(key=lambda t: (t[0], t[1]))
        return [v for _, _, v in res]

    def hint(self, solution: Solution) -> None:
        ctx = self.ctx
        for p in solution.placements:
            if p.seance not in self.x or not self.x[p.seance]:
                continue
            g = ctx.gday(p.semaine, p.jour)
            for gg, v in self.x[p.seance].items():
                self.model.add_hint(v, 1 if gg == g else 0)
            self.model.add_hint(self.sl[p.seance], p.creneau)
            if p.salle and p.seance in self.r:
                for r, v in self.r[p.seance].items():
                    self.model.add_hint(v, 1 if r == p.salle else 0)

    def positions(self, solver: cp_model.CpSolver) -> dict[str, tuple[int, int]]:
        out = {}
        for sid, xs in self.x.items():
            if not xs:
                continue
            g = next(g for g, v in xs.items() if solver.boolean_value(v))
            out[sid] = (g, int(solver.value(self.sl[sid])))
        return out

    def extraire(self, solver: cp_model.CpSolver) -> list[Placement]:
        ctx = self.ctx
        res = []
        for sid, (g, st) in self.positions(solver).items():
            semaine, jour = ctx.semaine_jour(g)
            salle = None
            if sid in self.r:
                salle = next(r for r, v in self.r[sid].items() if solver.boolean_value(v))
            res.append(Placement(seance=sid, semaine=semaine, jour=jour, creneau=st, salle=salle))
        return res
