"""Vérificateur INDÉPENDANT du solveur.

Relit une solution et recompte chaque règle dure et chaque critère souple
directement à partir des données d'entrée. Aucune dépendance à OR-Tools ni à
la construction du modèle (seuls les modèles Pydantic et les aides de calendrier
de `contexte` sont partagés : indices de jours, dates, hiérarchie des groupes).
"""

from __future__ import annotations

import math
from collections import defaultdict

from .contexte import Contexte
from .domaines import libelle_contrainte
from .modeles import (
    Alternance,
    CreneauxDefavorables,
    CritereSouple,
    EquiteDefavorables,
    Etalement,
    EvaluationApresContenu,
    EvenementFixe,
    FenetreDates,
    Indisponibilite,
    Instance,
    JourneeLongue,
    JourReserve,
    ListeBlanche,
    NonChevauchement,
    PlafondHebdo,
    PlafondJournalier,
    RapportVerification,
    RegleVerifiee,
    Solution,
    Synchronisation,
    TdAvantTp,
    Trous,
    Violation,
)


class _Rapport:
    def __init__(self):
        self.regles: dict[str, RegleVerifiee] = {}
        self.violations: list[Violation] = []
        self.criteres: list[CritereSouple] = []

    def regle(self, rid, libelle, nature, verifiees, viols: list[Violation]):
        r = self.regles.get(rid)
        if r is None:
            self.regles[rid] = RegleVerifiee(regle=rid, libelle=libelle, nature=nature, verifiee=verifiees, violations=len(viols))
        else:
            r.verifiee += verifiees
            r.violations += len(viols)
        if nature == "dure":
            self.violations.extend(viols)

    def critere(self, c, valeur: int, libelle: str | None = None, palier=None, poids=None):
        self.criteres.append(
            CritereSouple(
                contrainte=c if isinstance(c, str) else c.id,
                libelle=libelle or libelle_contrainte(c),
                palier=palier if palier is not None else c.palier,
                poids=poids if poids is not None else c.poids,
                valeur=valeur,
                penalite=valeur * (poids if poids is not None else c.poids),
            )
        )


def verifier(inst: Instance, solution: Solution) -> RapportVerification:
    ctx = Contexte(inst)
    R = _Rapport()
    S, D = ctx.S, ctx.D
    seances = ctx.seances

    # ---- placement et grille ------------------------------------------
    pl: dict[str, tuple[int, int, str | None]] = {}
    vus: dict[str, int] = defaultdict(int)
    v_grille: list[Violation] = []
    v_ferme: list[Violation] = []
    v_inconnu: list[Violation] = []
    for p in solution.placements:
        vus[p.seance] += 1
        if p.seance not in seances:
            v_inconnu.append(Violation(regle="placement_complet", message=f"Séance inconnue dans la solution : {p.seance}", seances=[p.seance]))
            continue
        s = seances[p.seance]
        g = ctx.gday(p.semaine, p.jour)
        ok = g is not None and 0 <= p.creneau and p.creneau + s.duree <= S
        if ok and any(c in ctx.coupures for c in range(p.creneau, p.creneau + s.duree - 1)):
            ok = False
        if not ok:
            v_grille.append(Violation(regle="grille", message=f"Séance {s.id} hors grille (semaine {p.semaine}, jour {p.jour}, créneau {p.creneau}, durée {s.duree})", seances=[s.id]))
            continue
        if g in ctx.ferme:
            v_ferme.append(Violation(regle="jours_fermes", message=f"Séance {s.id} placée un jour fermé ({ctx.date_de(g)})", seances=[s.id]))
        pl[p.seance] = (g, p.creneau, p.salle)
    non_places = [s.id for s in inst.seances if s.id not in pl]
    doubles = [Violation(regle="placement_complet", message=f"Séance {i} placée {n} fois", seances=[i]) for i, n in vus.items() if n > 1]
    manquantes = [Violation(regle="placement_complet", message=f"Séance {i} non placée", seances=[i]) for i in non_places if i not in vus]
    R.regle("placement_complet", "Chaque séance est placée exactement une fois", "dure", len(inst.seances), doubles + manquantes + v_inconnu)
    R.regle("grille", "Les séances tiennent dans la grille horaire et ne chevauchent pas une coupure", "dure", len(solution.placements), v_grille)
    R.regle("jours_fermes", "Aucune séance un jour fermé", "dure", len(pl), v_ferme)

    def occ(sid):
        g, st, _ = pl[sid]
        return g, set(range(st, st + seances[sid].duree))

    def deb(sid):
        g, st, _ = pl[sid]
        return g * S + st

    def fin(sid):
        return deb(sid) + seances[sid].duree

    # ---- non-chevauchement ---------------------------------------------
    actifs_nc = [c for c in inst.contraintes if isinstance(c, NonChevauchement) and c.actif]

    def nc_actif(genre):
        return True if not actifs_nc else any(genre in c.ressources for c in actifs_nc)

    def conflits(listes: dict[str, list[str]], genre: str, regle: str, libelle: str):
        viols, vu, n = [], set(), 0
        for rid, sids in listes.items():
            sids = sorted((s for s in sids if s in pl), key=deb)
            n += len(sids)
            for i, a in enumerate(sids):
                for b in sids[i + 1:]:
                    if deb(b) >= fin(a):
                        break
                    cle = frozenset((a, b))
                    if cle in vu:
                        continue
                    vu.add(cle)
                    viols.append(Violation(regle=regle, message=f"{libelle} : {a} et {b} se chevauchent ({rid})", seances=[a, b]))
        R.regle(regle, libelle, "dure", n, viols)

    if nc_actif("enseignant"):
        conflits(ctx.seances_par_enseignant, "enseignant", "non_chevauchement_enseignant", "Un enseignant ne peut pas être à deux endroits")
    if nc_actif("groupe"):
        conflits(ctx.seances_par_groupe_charge, "groupe", "non_chevauchement_groupe", "Un groupe ne suit qu'une séance à la fois")
    if nc_actif("salle"):
        par_salle: dict[str, list[str]] = defaultdict(list)
        for sid, (_, _, r) in pl.items():
            if r is not None:
                par_salle[r].append(sid)
        conflits(par_salle, "salle", "non_chevauchement_salle", "Une salle n'accueille qu'une séance à la fois")

    # ---- salles ---------------------------------------------------------
    v_salle: list[Violation] = []
    n_salle = 0
    waste = 0
    for sid, (g, st, r) in pl.items():
        comp = ctx.salles_compatibles(sid)
        if comp is None:
            continue
        n_salle += 1
        if r is None:
            v_salle.append(Violation(regle="salle_compatible", message=f"Séance {sid} sans salle", seances=[sid]))
        elif r not in comp:
            v_salle.append(Violation(regle="salle_compatible", message=f"Salle {r} inadaptée à la séance {sid} (capacité, type, équipement ou accessibilité)", seances=[sid]))
        else:
            waste += (ctx.salles[r].capacite - ctx.besoin_capacite(sid)) // 10
    R.regle("salle_compatible", "Chaque séance a une salle adaptée", "dure", n_salle, v_salle)
    if inst.options.penaliser_surdimensionnement and inst.salles:
        R.critere("ajustement_salles", waste, "Ajustement de la capacité des salles", 99, 1)

    # ---- ordre ----------------------------------------------------------
    suites: dict[str, list[tuple[int, str]]] = defaultdict(list)
    for s in inst.seances:
        if s.progression:
            suites[s.progression.suite].append((s.progression.rang, s.id))
    v_prog, n_prog = [], 0
    for suite, lst in suites.items():
        for r1, a in lst:
            for r2, b in lst:
                if r1 < r2 and a in pl and b in pl:
                    n_prog += 1
                    if fin(a) > deb(b):
                        v_prog.append(Violation(regle="ordre_progression", message=f"Suite {suite} : {a} (rang {r1}) doit précéder {b} (rang {r2})", seances=[a, b]))
    R.regle("ordre_progression", "Les séances d'une suite respectent l'ordre de progression", "dure", n_prog, v_prog)
    v_apres, n_apres = [], 0
    for s in inst.seances:
        for a in s.apres:
            if a in pl and s.id in pl:
                n_apres += 1
                if fin(a) > deb(s.id):
                    v_apres.append(Violation(regle="prerequis", message=f"{s.id} doit suivre {a}", seances=[a, s.id]))
    R.regle("prerequis", "Les prérequis explicites sont respectés", "dure", n_apres, v_apres)

    # ---- raccourcis portés par les séances ----------------------------
    v_fixe, n_fixe, v_fen, n_fen = [], 0, [], 0
    for s in inst.seances:
        if s.id not in pl:
            continue
        g, st, _ = pl[s.id]
        if s.fixe is not None:
            n_fixe += 1
            if (g, st) != (ctx.gday(s.fixe.semaine, s.fixe.jour), s.fixe.creneau):
                v_fixe.append(Violation(regle="evenements_fixes", message=f"Séance {s.id} imposée à une autre position", seances=[s.id]))
        if s.fenetre is not None:
            n_fen += 1
            d = ctx.date_de(g)
            if (s.fenetre.du and d < s.fenetre.du) or (s.fenetre.au and d > s.fenetre.au):
                v_fen.append(Violation(regle="fenetres_dates", message=f"Séance {s.id} le {d} hors de sa fenêtre", seances=[s.id]))
    if n_fixe or any(isinstance(c, EvenementFixe) for c in inst.contraintes):
        R.regle("evenements_fixes", "Les séances imposées sont à leur position", "dure", n_fixe, v_fixe)
    if n_fen or any(isinstance(c, FenetreDates) for c in inst.contraintes):
        R.regle("fenetres_dates", "Les séances sont dans leur fenêtre de dates", "dure", n_fen, v_fen)

    # ---- contraintes décrites en données --------------------------------
    def sessions_pertinentes(genre, rid):
        return [s for s in ctx.seances_de_ressource(genre, rid) if s in pl]

    def type_regle(c):
        return "dure" if c.severite == "dure" else "souple"

    def sortie(c, verifiees, viols, valeur=None):
        """Dure : règle vérifiée ; souple : critère."""
        if c.severite == "dure":
            R.regle(c.id, libelle_contrainte(c), "dure", verifiees, viols)
        else:
            R.regle(c.id, libelle_contrainte(c), "souple", verifiees, viols)
            R.critere(c, len(viols) if valeur is None else valeur)

    memo_sem: dict = {}
    for c in inst.contraintes:
        if not c.actif:
            continue
        lib = libelle_contrainte(c)
        if isinstance(c, (Indisponibilite, ListeBlanche)):
            cases = ctx.cases_plages(c.plages)
            viols, n = [], 0
            for rid in ctx.ressources_cible(c.cible):
                if c.cible.genre == "salle":
                    cand = [s for s, (_, _, r) in pl.items() if r == rid]
                else:
                    cand = sessions_pertinentes(c.cible.genre, rid)
                for sid in cand:
                    n += 1
                    g, slots = occ(sid)
                    dedans = slots & cases.get(g, set())
                    if isinstance(c, Indisponibilite):
                        mal = bool(dedans)
                    else:
                        mal = dedans != slots
                    if mal:
                        viols.append(Violation(regle=c.id, message=f"{lib} : séance {sid} sur {rid} le {ctx.date_de(g)}", seances=[sid]))
            if c.severite == "souple":
                uniques = {v.seances[0] for v in viols}
                R.regle(c.id, lib, "souple", n, viols)
                R.critere(c, len(uniques))
            else:
                R.regle(c.id, lib, "dure", n, viols)
        elif isinstance(c, (PlafondHebdo, PlafondJournalier)):
            hebdo = isinstance(c, PlafondHebdo)
            viols, n, exces = [], 0, 0
            for rid in ctx.ressources_cible(c.cible):
                if c.cible.genre == "salle":
                    continue
                sids = [s for s in (ctx.seances_par_enseignant.get(rid, []) if c.cible.genre == "enseignant" else ctx.seances_par_groupe_charge.get(rid, [])) if s in pl]
                charge: dict[int, int] = defaultdict(int)
                for s in sids:
                    g = pl[s][0]
                    charge[g // D if hebdo else g] += seances[s].duree
                for u, ch in charge.items():
                    if hebdo and c.semaines is not None and ctx.semaines[u].numero not in c.semaines:
                        continue
                    n += 1
                    if ch > c.max_creneaux:
                        exces += ch - c.max_creneaux
                        quand = f"semaine {ctx.semaines[u].numero}" if hebdo else str(ctx.date_de(u))
                        viols.append(Violation(regle=c.id, message=f"{lib} : {rid} a {ch} créneaux ({quand}) pour un plafond de {c.max_creneaux}", seances=[]))
            sortie(c, n, viols, exces)
        elif isinstance(c, Alternance):
            presentes = ctx.semaines_presence(c)
            cibles = set()
            for g in c.groupes:
                if g in ctx.groupes:
                    cibles |= ctx.apparentes(g)
            viols, n = [], 0
            for s in inst.seances:
                if s.id in pl and cibles & set(s.groupes):
                    n += 1
                    if pl[s.id][0] // D not in presentes:
                        viols.append(Violation(regle=c.id, message=f"Séance {s.id} en semaine d'entreprise ({ctx.semaines[pl[s.id][0] // D].numero})", seances=[s.id]))
            R.regle(c.id, lib, "dure", n, viols)
        elif isinstance(c, JourReserve):
            cases = ctx.plage_cases(c.plage)
            cibles = None
            if c.groupes is not None:
                cibles = set()
                for g in c.groupes:
                    if g in ctx.groupes:
                        cibles |= ctx.apparentes(g)
            viols, n = [], 0
            for s in inst.seances:
                if s.id not in pl or s.type in c.autorise or (cibles is not None and not cibles & set(s.groupes)):
                    continue
                n += 1
                g, slots = occ(s.id)
                if slots & cases.get(g, set()):
                    viols.append(Violation(regle=c.id, message=f"Séance {s.id} un jour réservé ({ctx.date_de(g)})", seances=[s.id]))
            R.regle(c.id, lib, "dure", n, viols)
        elif isinstance(c, EvenementFixe):
            ok = c.seance in pl and pl[c.seance][:2] == (ctx.gday(c.position.semaine, c.position.jour), c.position.creneau)
            R.regle(c.id, lib, "dure", 1, [] if ok else [Violation(regle=c.id, message=f"Séance {c.seance} pas à sa position imposée", seances=[c.seance])])
        elif isinstance(c, FenetreDates):
            viols, n = [], 0
            for sid in ctx.selection(c.selecteur):
                if sid not in pl:
                    continue
                n += 1
                d = ctx.date_de(pl[sid][0])
                if (c.du and d < c.du) or (c.au and d > c.au):
                    viols.append(Violation(regle=c.id, message=f"Séance {sid} le {d} hors fenêtre", seances=[sid]))
            sortie(c, n, viols)
        elif isinstance(c, EvaluationApresContenu):
            viols, n = [], 0
            for e in inst.seances:
                if e.type not in c.types_evaluation or (c.matieres is not None and e.matiere not in c.matieres) or e.id not in pl:
                    continue
                ge = ctx.groupes_effectifs(e.id)
                for s in inst.seances:
                    if s.id in pl and s.matiere == e.matiere and s.type not in c.types_evaluation and set(s.groupes) & ge:
                        n += 1
                        if fin(s.id) > deb(e.id):
                            viols.append(Violation(regle=c.id, message=f"Évaluation {e.id} avant le contenu {s.id}", seances=[s.id, e.id]))
            R.regle(c.id, lib, "dure", n, viols)
        elif isinstance(c, TdAvantTp):
            viols, n = [], 0
            for a in inst.seances:
                if a.type not in c.types_avant or a.numero is None or a.id not in pl:
                    continue
                ga = ctx.groupes_effectifs(a.id)
                for b in inst.seances:
                    if b.id in pl and b.type in c.types_apres and b.numero == a.numero and b.matiere == a.matiere and set(b.groupes) & ga:
                        n += 1
                        if fin(a.id) > deb(b.id):
                            viols.append(Violation(regle=c.id, message=f"{b.id} avant {a.id}", seances=[a.id, b.id]))
            sortie(c, n, viols)
        elif isinstance(c, Synchronisation):
            cles: dict[str, list[str]] = defaultdict(list)
            for s in inst.seances:
                if s.synchro and s.id in pl and (c.cles is None or s.synchro in c.cles):
                    cles[s.synchro].append(s.id)
            viols, n = [], 0
            for k, lst in cles.items():
                lst.sort()
                for a, b in zip(lst, lst[1:]):
                    n += 1
                    if deb(a) != deb(b):
                        viols.append(Violation(regle=c.id, message=f"{a} et {b} ne sont pas synchronisées ({k})", seances=[a, b]))
            sortie(c, n, viols)
        elif isinstance(c, (Trous, JourneeLongue)):
            viols, n, total = [], 0, 0
            for kind, rid in _ressources_jour(ctx, inst, c.cible, pl):
                sids = [s for s in (ctx.seances_par_enseignant.get(rid, []) if kind == "enseignant" else ctx.seances_par_groupe_charge.get(rid, [])) if s in pl]
                par_jour: dict[int, list[str]] = defaultdict(list)
                for s in sids:
                    par_jour[pl[s][0]].append(s)
                for g, lst in par_jour.items():
                    if len(lst) < 2:
                        continue
                    n += 1
                    b = min(pl[s][1] for s in lst)
                    e = max(pl[s][1] + seances[s].duree for s in lst)
                    occupe = sum(seances[s].duree for s in lst)
                    if isinstance(c, Trous):
                        vide = e - b - occupe
                        total += vide
                        if vide > (c.max_creneaux_vides if c.severite == "dure" else 0):
                            viols.append(Violation(regle=c.id, message=f"{rid} : {vide} créneau(x) vide(s) le {ctx.date_de(g)}", seances=lst))
                    else:
                        exc = max(0, (e - b) - c.seuil_creneaux)
                        total += exc
                        if exc:
                            viols.append(Violation(regle=c.id, message=f"{rid} : amplitude {e - b} le {ctx.date_de(g)}", seances=lst))
            sortie(c, n, viols, total)
        elif isinstance(c, CreneauxDefavorables):
            mauvais = _mauvais(ctx, c)
            n = nb = 0
            for sid in ctx.selection(c.selecteur):
                if sid in pl:
                    n += 1
                    g, slots = occ(sid)
                    if (c.jours is None or g % D in c.jours) and slots & mauvais:
                        nb += 1
            R.regle(c.id, lib, "souple", n, [])
            R.critere(c, nb)
        elif isinstance(c, Etalement):
            series: dict[tuple, list[str]] = defaultdict(list)
            for sid in ctx.selection(c.selecteur):
                if sid in pl:
                    s = seances[sid]
                    series[(s.matiere, s.type, tuple(sorted(s.groupes)))].append(sid)
            exc = n = 0
            for lst in series.values():
                if len(lst) < 2:
                    continue
                semaines = {pl[s][0] // D for s in lst}
                # semaines disponibles estimées : semaines où la série pourrait être placée
                dispo = _semaines_possibles(ctx, inst, lst, memo_sem)
                if len(dispo) < 2:
                    continue
                cible = math.ceil(len(lst) / len(dispo))
                par_sem: dict[int, int] = defaultdict(int)
                for s in lst:
                    par_sem[pl[s][0] // D] += 1
                n += 1
                exc += sum(max(0, v - cible) for v in par_sem.values())
            R.regle(c.id, lib, "souple", n, [])
            R.critere(c, exc)
        elif isinstance(c, EquiteDefavorables):
            mauvais = _mauvais(ctx, c)
            if c.ressource == "enseignant":
                res = [(e, ctx.seances_par_enseignant[e]) for e in ctx.seances_par_enseignant]
            else:
                res = [(g, ctx.seances_par_groupe_charge[g]) for g in _noeuds(ctx, inst)]
            ratios = []
            for rid, sids in res:
                sids = [s for s in sids if s in pl]
                if len(sids) < 2:
                    continue
                nb = 0
                for s in sids:
                    g, slots = occ(s)
                    if (c.jours is None or g % D in c.jours) and slots & mauvais:
                        nb += 1
                ratios.append((100 * nb) // len(sids))
            val = (max(ratios) - min(ratios)) if len(ratios) >= 2 else 0
            R.regle(c.id, lib, "souple", len(ratios), [])
            R.critere(c, val)

    # ---- indicateurs ------------------------------------------------------
    indic: dict[str, float | int] = {"seances": len(inst.seances), "seances_placees": len(pl)}
    indic["taux_placement"] = round(len(pl) / len(inst.seances), 4) if inst.seances else 1.0
    trous_g = trous_e = 0
    ampl: list[int] = []
    for kind, ids in (("groupe", _noeuds(ctx, inst)), ("enseignant", list(ctx.seances_par_enseignant))):
        for rid in ids:
            sids = [s for s in (ctx.seances_par_groupe_charge[rid] if kind == "groupe" else ctx.seances_par_enseignant[rid]) if s in pl]
            par_jour = defaultdict(list)
            for s in sids:
                par_jour[pl[s][0]].append(s)
            for g, lst in par_jour.items():
                b = min(pl[s][1] for s in lst)
                e = max(pl[s][1] + seances[s].duree for s in lst)
                vide = e - b - sum(seances[s].duree for s in lst)
                if kind == "groupe":
                    trous_g += max(0, vide)
                    ampl.append(e - b)
                else:
                    trous_e += max(0, vide)
    indic["trous_total_groupes"] = trous_g
    indic["trous_total_enseignants"] = trous_e
    indic["amplitude_moyenne_groupes"] = round(sum(ampl) / len(ampl), 2) if ampl else 0
    indic["amplitude_max_groupes"] = max(ampl) if ampl else 0
    ch: dict[tuple[str, int], int] = defaultdict(int)
    for e, sids in ctx.seances_par_enseignant.items():
        for s in sids:
            if s in pl:
                ch[(e, pl[s][0] // D)] += seances[s].duree
    indic["charge_hebdo_max_enseignant"] = max(ch.values()) if ch else 0
    chg: dict[tuple[str, int], int] = defaultdict(int)
    for g, sids in ctx.seances_par_groupe_charge.items():
        for s in sids:
            if s in pl:
                chg[(g, pl[s][0] // D)] += seances[s].duree
    indic["charge_hebdo_max_groupe"] = max(chg.values()) if chg else 0
    indic["seances_premier_creneau"] = sum(1 for s in pl if pl[s][1] == 0)
    indic["seances_dernier_creneau"] = sum(1 for s in pl if pl[s][1] + seances[s].duree == S)
    utilisees = {r for _, _, r in pl.values() if r}
    indic["salles_utilisees"] = len(utilisees)
    if inst.salles:
        indic["surdimensionnement_total"] = waste

    regles = list(R.regles.values())
    conforme = all(r.violations == 0 for r in regles if r.nature == "dure")
    return RapportVerification(conforme=conforme, regles=regles, violations=R.violations, criteres=R.criteres,
                               indicateurs=indic, seances_non_placees=non_places)


def _mauvais(ctx: Contexte, c) -> set[int]:
    s = set(c.creneaux or [])
    if c.premier:
        s.add(0)
    if c.dernier:
        s.add(ctx.S - 1)
    return s


def _noeuds(ctx: Contexte, inst: Instance) -> list[str]:
    avec = {g for s in inst.seances for g in s.groupes}
    return sorted(g for g in avec if not any(h != g and h in avec for h in ctx.descendants[g]))


def _ressources_jour(ctx, inst, cible, pl):
    if cible.genre == "salle":
        return []
    if cible.ids is None:
        return [("groupe", g) for g in _noeuds(ctx, inst)] if cible.genre == "groupe" else [("enseignant", e) for e in ctx.seances_par_enseignant]
    return [(cible.genre, r) for r in cible.ids]


def _semaines_possibles(ctx: Contexte, inst: Instance, sids: list[str], memo: dict) -> set[int]:
    """Semaines où au moins une séance de la série peut se tenir.

    Seul endroit où le vérificateur réutilise `domaines` (règles positionnelles
    dures) : la cible de l'étalement dépend de ce que les règles laissent possible.
    """
    from .domaines import calculer_domaines, filtres

    if "dom" not in memo:
        memo["dom"] = calculer_domaines(ctx, filtres(ctx)).positions
    out: set[int] = set()
    for sid in sids:
        out |= {g // ctx.D for g in memo["dom"][sid]}
    return out
