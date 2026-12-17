"""Index et aides de temps partagés (sans OR-Tools).

Un « gday » est l'indice global d'un jour : position_de_la_semaine * nb_jours + jour.
Une « position » est un couple (gday, créneau de début).
"""

from __future__ import annotations

from datetime import timedelta
from functools import cached_property

from .modeles import Instance, Plage, Salle, Seance, Selecteur

Position = tuple[int, int]


class Contexte:
    def __init__(self, inst: Instance):
        self.inst = inst
        self.D = len(inst.grille.jours)
        self.S = len(inst.grille.creneaux)
        self.semaines = inst.calendrier.semaines
        self.W = len(self.semaines)
        self.pos_semaine = {s.numero: i for i, s in enumerate(self.semaines)}
        self.NG = self.W * self.D
        self.seances: dict[str, Seance] = {s.id: s for s in inst.seances}
        self.groupes = {g.id: g for g in inst.groupes}
        self.salles: dict[str, Salle] = {s.id: s for s in inst.salles}
        self.ferme: set[int] = set()
        for jf in inst.calendrier.jours_fermes:
            g = self.gday_de_date(jf.date)
            if g is not None:
                self.ferme.add(g)
        self.coupures = set(inst.grille.coupures)

    # ---- temps ---------------------------------------------------------
    def gday(self, semaine: int, jour: int) -> int | None:
        p = self.pos_semaine.get(semaine)
        if p is None or not 0 <= jour < self.D:
            return None
        return p * self.D + jour

    def semaine_jour(self, gday: int) -> tuple[int, int]:
        return self.semaines[gday // self.D].numero, gday % self.D

    def date_de(self, gday: int):
        return self.semaines[gday // self.D].lundi + timedelta(days=gday % self.D)

    def gday_de_date(self, d) -> int | None:
        for i, s in enumerate(self.semaines):
            delta = (d - s.lundi).days
            if 0 <= delta < self.D:
                return i * self.D + delta
        return None

    def starts_possibles(self, duree: int) -> list[int]:
        """Créneaux de début valides pour une durée (hors coupures)."""
        res = []
        for s in range(self.S - duree + 1):
            if any(c in self.coupures for c in range(s, s + duree - 1)):
                continue
            res.append(s)
        return res

    def plage_cases(self, plage: Plage) -> dict[int, set[int]]:
        """gday -> créneaux concernés."""
        slots = set(range(self.S)) if plage.creneaux is None else {c for c in plage.creneaux if 0 <= c < self.S}
        gdays: list[int] = []
        if plage.dates is not None:
            for d in plage.dates:
                g = self.gday_de_date(d)
                if g is not None:
                    gdays.append(g)
        else:
            sem = [s.numero for s in self.semaines] if plage.semaines is None else plage.semaines
            jours = range(self.D) if plage.jours is None else plage.jours
            for n in sem:
                for j in jours:
                    g = self.gday(n, j)
                    if g is not None:
                        gdays.append(g)
        return {g: set(slots) for g in gdays}

    def cases_plages(self, plages: list[Plage]) -> dict[int, set[int]]:
        out: dict[int, set[int]] = {}
        for p in plages:
            for g, sl in self.plage_cases(p).items():
                out.setdefault(g, set()).update(sl)
        return out

    # ---- groupes -------------------------------------------------------
    @cached_property
    def ancetres(self) -> dict[str, list[str]]:
        """Groupe -> [lui-même, parent, grand-parent...]."""
        out = {}
        for g in self.groupes:
            chaine, cur = [], g
            while cur is not None:
                chaine.append(cur)
                cur = self.groupes[cur].parent
            out[g] = chaine
        return out

    @cached_property
    def descendants(self) -> dict[str, set[str]]:
        out: dict[str, set[str]] = {g: {g} for g in self.groupes}
        for g, chaine in self.ancetres.items():
            for a in chaine:
                out[a].add(g)
        return out

    def apparentes(self, g: str) -> set[str]:
        return set(self.ancetres[g]) | self.descendants[g]

    def groupes_effectifs(self, sid: str) -> set[str]:
        """Groupes concernés par une séance, avec leurs ancêtres et descendants."""
        res: set[str] = set()
        for g in self.seances[sid].groupes:
            res |= self.apparentes(g)
        return res

    def promotion(self, g: str) -> str:
        return self.ancetres[g][-1]

    @cached_property
    def seances_par_groupe_charge(self) -> dict[str, list[str]]:
        """Groupe -> séances qu'il suit : les siennes et celles de ses ancêtres."""
        out: dict[str, list[str]] = {g: [] for g in self.groupes}
        for s in self.inst.seances:
            tous: set[str] = set()
            for g in s.groupes:
                tous |= self.descendants[g]
            for g in tous:
                out[g].append(s.id)
        return out

    @cached_property
    def seances_par_enseignant(self) -> dict[str, list[str]]:
        out: dict[str, list[str]] = {e.id: [] for e in self.inst.enseignants}
        for s in self.inst.seances:
            for e in s.enseignants:
                out[e].append(s.id)
        return out

    def seances_de_ressource(self, genre: str, rid: str) -> list[str]:
        """Séances concernées par une indisponibilité de la ressource."""
        if genre == "enseignant":
            return self.seances_par_enseignant.get(rid, [])
        if genre == "groupe":
            rel = self.apparentes(rid) if rid in self.groupes else set()
            return [s.id for s in self.inst.seances if rel & set(s.groupes)]
        return []

    def ressources_cible(self, cible) -> list[str]:
        if cible.ids is not None:
            return list(cible.ids)
        if cible.genre == "enseignant":
            return [e.id for e in self.inst.enseignants]
        if cible.genre == "groupe":
            return [g.id for g in self.inst.groupes]
        return [s.id for s in self.inst.salles]

    def selection(self, sel: Selecteur | None) -> list[str]:
        if sel is None:
            return [s.id for s in self.inst.seances]
        out = []
        for s in self.inst.seances:
            if sel.seances is not None and s.id not in sel.seances:
                continue
            if sel.matieres is not None and s.matiere not in sel.matieres:
                continue
            if sel.types is not None and s.type not in sel.types:
                continue
            if sel.groupes is not None and not (set(s.groupes) & {a for g in sel.groupes if g in self.groupes for a in self.apparentes(g)}):
                continue
            out.append(s.id)
        return out

    # ---- salles --------------------------------------------------------
    def effectif(self, sid: str) -> int:
        """Effectif à accueillir : somme des effectifs des groupes de la séance
        (en écartant les groupes inclus dans un autre groupe de la même séance)."""
        gs = self.seances[sid].groupes
        total = 0
        for g in gs:
            if any(h != g and h in self.ancetres[g] for h in gs):
                continue
            total += self.groupes[g].effectif
        return total

    def salles_compatibles(self, sid: str) -> list[str] | None:
        """None si la séance n'a pas besoin de salle."""
        s = self.seances[sid]
        b = s.salle
        if b.sans_salle or not self.inst.salles:
            return None
        besoin = b.capacite_min if b.capacite_min is not None else self.effectif(sid)
        res = []
        for r in self.inst.salles:
            if b.salles_autorisees is not None and r.id not in b.salles_autorisees:
                continue
            if r.capacite < besoin:
                continue
            if b.type is not None and r.type != b.type:
                continue
            if not set(b.equipements) <= set(r.equipements):
                continue
            if b.accessible and not r.accessible:
                continue
            res.append(r.id)
        return res

    def besoin_capacite(self, sid: str) -> int:
        b = self.seances[sid].salle
        return b.capacite_min if b.capacite_min is not None else self.effectif(sid)

    def semaines_presence(self, alt) -> set[int]:
        """Positions de semaine (indices) où le groupe est à l'école."""
        if alt.semaines_presence is not None:
            return {self.pos_semaine[n] for n in alt.semaines_presence if n in self.pos_semaine}
        if alt.periode is None:
            return set(range(self.W))
        return {
            i
            for i in range(self.W)
            if ((i - alt.decalage) % alt.periode) < alt.nb_semaines_ecole
        }
