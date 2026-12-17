"""Générateur d'instances FICTIVES (tests, démonstration, mesures de temps).

Aucune donnée réelle : enseignants « Enseignant 01 », groupes « P1-TD2-A »,
dates arbitraires. La structure est volontairement proche d'un département
(promotions > TD > TP, CM en amphi, TP en salle informatique).
"""

from __future__ import annotations

import random
from datetime import date, timedelta

from .modeles import (
    Alternance,
    BesoinSalle,
    Calendrier,
    CreneauxDefavorables,
    Creneau,
    Enseignant,
    EquiteDefavorables,
    Etalement,
    EvaluationApresContenu,
    FenetreDates,
    Grille,
    Groupe,
    Indisponibilite,
    Instance,
    JourReserve,
    JourFerme,
    NonChevauchement,
    Options,
    PlafondHebdo,
    PlafondJournalier,
    Plage,
    Cible,
    Progression,
    Salle,
    Seance,
    Selecteur,
    Semaine,
    Synchronisation,
    TdAvantTp,
    Trous,
    JourneeLongue,
)

LUNDI_DEPART = date(2030, 9, 2)  # date fictive : un lundi


def grille_standard() -> Grille:
    h = [("08:00", "09:30"), ("09:45", "11:15"), ("11:30", "13:00"), ("14:00", "15:30"), ("15:45", "17:15"), ("17:30", "19:00")]
    return Grille(
        jours=["lundi", "mardi", "mercredi", "jeudi", "vendredi"],
        creneaux=[Creneau(id=f"C{i + 1}", debut=a, fin=b) for i, (a, b) in enumerate(h)],
        coupures=[2],
    )


def generer_instance(
    nom: str = "fictive",
    promos: int = 1,
    tds: int = 2,
    tp_par_td: int = 2,
    matieres: int = 4,
    semaines: int = 8,
    cm: int = 2,
    td: int = 3,
    tp: int = 2,
    enseignants: int | None = None,
    graine: int = 1,
    contraintes_souples: bool = True,
    options: Options | None = None,
) -> Instance:
    rng = random.Random(graine)
    grille = grille_standard()
    cal = Calendrier(
        semaines=[Semaine(numero=i + 1, lundi=LUNDI_DEPART + timedelta(days=7 * i)) for i in range(semaines)],
        jours_fermes=[JourFerme(date=LUNDI_DEPART + timedelta(days=7 * (semaines // 2) + 2), motif="Jour férié fictif")],
    )
    groupes: list[Groupe] = []
    for p in range(1, promos + 1):
        groupes.append(Groupe(id=f"P{p}", libelle=f"Promotion {p}", effectif=tds * tp_par_td * 12, niveau="promotion"))
        for t in range(1, tds + 1):
            groupes.append(Groupe(id=f"P{p}-TD{t}", parent=f"P{p}", effectif=tp_par_td * 12, niveau="td"))
            for a in range(tp_par_td):
                groupes.append(Groupe(id=f"P{p}-TD{t}-{chr(65 + a)}", parent=f"P{p}-TD{t}", effectif=12, niveau="tp"))
    n_ens = enseignants if enseignants is not None else max(6, promos * matieres * 2)
    ens = [Enseignant(id=f"E{i + 1:02d}", libelle=f"Enseignant {i + 1:02d}") for i in range(n_ens)]
    salles = [Salle(id="AMPHI", libelle="Amphi", capacite=max(120, promos * 0 + tds * tp_par_td * 12 + 20), type="amphi", equipements=["video"])]
    for i in range(max(2, promos * tds)):
        salles.append(Salle(id=f"S{i + 1:02d}", libelle=f"Salle {100 + i + 1}", capacite=tp_par_td * 12 + 8, type="standard", equipements=["video"]))
    for i in range(max(2, promos * tds * tp_par_td // 2 + 1)):
        salles.append(Salle(id=f"I{i + 1:02d}", libelle=f"Salle info {i + 1}", capacite=20, type="info", equipements=["video", "postes"]))
    seances: list[Seance] = []
    contraintes = []
    for p in range(1, promos + 1):
        for m in range(matieres):
            mat = f"P{p}-M{m + 1}"
            pool = [ens[(p * 7 + m * 3 + k) % n_ens].id for k in range(4)]
            ens_cm = pool[0]
            for k in range(cm):
                seances.append(Seance(id=f"{mat}-CM{k + 1}", matiere=mat, type="CM", duree=1, groupes=[f"P{p}"],
                                      enseignants=[ens_cm], numero=k + 1,
                                      progression=Progression(suite=f"{mat}-CM", rang=k + 1),
                                      salle=BesoinSalle(type="amphi")))
            for t in range(1, tds + 1):
                for k in range(td):
                    seances.append(Seance(id=f"{mat}-TD{t}-{k + 1}", matiere=mat, type="TD", duree=1, groupes=[f"P{p}-TD{t}"],
                                          enseignants=[pool[1 + (t % 2)]], numero=k + 1,
                                          progression=Progression(suite=f"{mat}-TD{t}", rang=k + 1),
                                          salle=BesoinSalle(type="standard")))
                for a in range(tp_par_td):
                    for k in range(tp):
                        seances.append(Seance(id=f"{mat}-TD{t}-{chr(65 + a)}-TP{k + 1}", matiere=mat, type="TP", duree=2,
                                              groupes=[f"P{p}-TD{t}-{chr(65 + a)}"], enseignants=[pool[(a + t) % 4]],
                                              numero=k + 1, progression=Progression(suite=f"{mat}-TD{t}-{chr(65 + a)}-TP", rang=k + 1),
                                              synchro=f"{mat}-TD{t}-TP{k + 1}" if tp_par_td > 1 else None,
                                              salle=BesoinSalle(type="info")))
            seances.append(Seance(id=f"{mat}-EVAL", matiere=mat, type="EVAL", duree=1, groupes=[f"P{p}"],
                                  enseignants=[ens_cm], salle=BesoinSalle(type="amphi")))
    # ---- contraintes -------------------------------------------------
    contraintes.append(NonChevauchement(id="nc", libelle="Non-chevauchement des ressources"))
    contraintes.append(PlafondHebdo(id="plaf-ens", libelle="Plafond hebdomadaire enseignant", cible=Cible(genre="enseignant"), max_creneaux=14))
    contraintes.append(PlafondHebdo(id="plaf-grp", libelle="Plafond hebdomadaire groupe", cible=Cible(genre="groupe"), max_creneaux=22))
    contraintes.append(JourReserve(id="mer-apm", libelle="Mercredi après-midi libre", plage=Plage(jours=[2], creneaux=[3, 4, 5])))
    debut_eval = max(1, semaines * 2 // 3)
    contraintes.append(FenetreDates(id="fen-eval", libelle="Évaluations en fin de période", selecteur=Selecteur(types=["EVAL"]),
                                    du=LUNDI_DEPART + timedelta(days=7 * (debut_eval - 1))))
    contraintes.append(EvaluationApresContenu(id="eval-apres", libelle="Évaluation après le contenu"))
    for i, e in enumerate(ens):
        if i % 3 == 0:
            contraintes.append(Indisponibilite(id=f"indispo-{e.id}", libelle=f"Indisponibilité récurrente {e.id}",
                                               cible=Cible(genre="enseignant", ids=[e.id]),
                                               plages=[Plage(jours=[(i // 3) % 5], creneaux=[3, 4, 5])]))
    if contraintes_souples:
        contraintes += [
            Trous(id="trous-grp", libelle="Limiter les trous des groupes", cible=Cible(genre="groupe"), poids=3, palier=1),
            Trous(id="trous-ens", libelle="Limiter les trous des enseignants", cible=Cible(genre="enseignant"), poids=1, palier=2),
            JourneeLongue(id="longue", libelle="Éviter les journées longues", cible=Cible(genre="groupe"), seuil_creneaux=5, poids=2, palier=1),
            CreneauxDefavorables(id="defav", libelle="Éviter premier et dernier créneaux", premier=True, dernier=True, poids=1, palier=2),
            TdAvantTp(id="td-tp", libelle="TD avant TP", poids=2, palier=1),
            Synchronisation(id="synchro", libelle="TP de groupes frères en même temps", poids=2, palier=2),
            Etalement(id="etale", libelle="Étaler les séances", poids=1, palier=3),
            EquiteDefavorables(id="equite", libelle="Équité des créneaux défavorables", poids=2, palier=3),
        ]
    return Instance(nom=nom, grille=grille, calendrier=cal, enseignants=ens, groupes=groupes, salles=salles,
                    seances=seances, contraintes=contraintes, options=options or Options())


def instance_petite(**kw) -> Instance:
    return generer_instance("petite", promos=1, tds=2, tp_par_td=2, matieres=3, semaines=8, cm=2, td=2, tp=2, graine=1, **kw)


def instance_moyenne(**kw) -> Instance:
    return generer_instance("moyenne", promos=1, tds=3, tp_par_td=2, matieres=5, semaines=12, cm=3, td=3, tp=2, graine=2, **kw)


def instance_grande(**kw) -> Instance:
    return generer_instance("grande", promos=3, tds=3, tp_par_td=2, matieres=6, semaines=15, cm=4, td=4, tp=3, graine=3, **kw)


def instance_mmi_s1(souples: bool = False, graine: int = 5) -> Instance:
    """Instance FICTIVE de la taille d'un premier semestre de BUT construit par l'application web.

    499 séances d'un seul créneau, une promotion (1 CM, 3 TD, 6 TP), 22 semaines dont deux en
    entreprise et une de vacances, 12 enseignants, 10 salles (amphi, salles de TD, salles
    informatiques, studios). Les salles ne sont pas typées pour les TD, qui prennent toute
    salle assez grande. Charge des groupes proche de la saturation (130 créneaux sur 550)."""
    rng = random.Random(graine)
    grille = Grille(
        jours=["lundi", "mardi", "mercredi", "jeudi", "vendredi"],
        creneaux=[Creneau(id=i, debut=a, fin=b) for i, a, b in [("M1", "08:00", "09:30"), ("M2", "09:45", "11:15"), ("M3", "11:30", "13:00"),
                                                                   ("A1", "14:00", "15:30"), ("A2", "15:45", "17:15")]],
        coupures=[2],
    )
    nsem = 22
    ferme = [JourFerme(date=LUNDI_DEPART + timedelta(days=7 * 8 + d), motif="Vacances fictives") for d in range(7)]
    cal = Calendrier(semaines=[Semaine(numero=i + 1, lundi=LUNDI_DEPART + timedelta(days=7 * i)) for i in range(nsem)], jours_fermes=ferme)
    groupes = [Groupe(id="PROMO", libelle="Promotion", effectif=90, niveau="promotion")]
    tps: list[str] = []
    tds: list[str] = []
    for t in range(1, 4):
        groupes.append(Groupe(id=f"TD{t}", parent="PROMO", effectif=30, niveau="td"))
        tds.append(f"TD{t}")
        for a in "AB":
            groupes.append(Groupe(id=f"TD{t}-{a}", parent=f"TD{t}", effectif=15, niveau="tp"))
            tps.append(f"TD{t}-{a}")
    ens = [Enseignant(id=f"E{i + 1:02d}", libelle=f"Enseignant {i + 1:02d}") for i in range(12)]
    salles = [Salle(id="AMPHI", capacite=160, type="amphi")]
    salles += [Salle(id=f"TD{i + 1}", capacite=c, type="salle_td") for i, c in enumerate([32, 32, 40])]
    salles += [Salle(id=f"INFO{i + 1}", capacite=c, type="salle_info") for i, c in enumerate([30, 28, 28])]
    salles += [Salle(id=f"STUDIO{i + 1}", capacite=20, type="studio") for i in range(2)]
    salles += [Salle(id="AUTRE", capacite=12, type="autre")]
    nb_cm = [2, 2, 2, 2, 2, 2, 2, 2, 0]
    nb_td = [8, 8, 8, 8, 8, 7, 7, 7, 6]
    nb_tp = [6, 6, 6, 5, 6, 5, 5, 4, 4]
    type_tp = ["salle_info"] * 4 + [None, None] + ["studio"] * 3
    seances: list[Seance] = []
    for m in range(9):
        mat = f"R1.{m + 1:02d}"
        pool = [ens[(m * 5 + k * 3 + rng.randrange(2)) % 12].id for k in range(6)]
        for sorte, groupes_s, nb, duree in (("CM", ["PROMO"], nb_cm[m], 1), ("TD", tds, nb_td[m], 1), ("TP", tps, nb_tp[m], 1)):
            for gi, g in enumerate(groupes_s):
                prof = pool[0] if sorte == "CM" else pool[(1 + gi) % 6]
                for n in range(1, nb + 1):
                    besoin = BesoinSalle(type="amphi" if sorte == "CM" else (type_tp[m] if sorte == "TP" else None))
                    seances.append(Seance(id=f"{mat}|{sorte}|{g}|{n}", matiere=mat, type=sorte, duree=duree, groupes=[g], enseignants=[prof],
                                          numero=n, progression=Progression(suite=f"{mat}|{sorte}|{g}", rang=n), salle=besoin))
    contraintes = [
        NonChevauchement(id="nc", libelle="Non-chevauchement des ressources"),
        PlafondJournalier(id="plaf-j", libelle="Au plus 4 créneaux par jour", cible=Cible(genre="enseignant", ids=["E02"]), max_creneaux=4),
        Indisponibilite(id="ind-1", cible=Cible(genre="enseignant", ids=["E03"]), plages=[Plage(jours=[4])]),
        Indisponibilite(id="ind-2", cible=Cible(genre="enseignant", ids=["E04"]), plages=[Plage(jours=[2], creneaux=[3, 4])]),
        Indisponibilite(id="ind-3", cible=Cible(genre="enseignant", ids=["E05"]), plages=[Plage(jours=[2], creneaux=[0, 1, 2])]),
        Indisponibilite(id="ind-4", severite="souple", poids=50, cible=Cible(genre="enseignant", ids=["E06"]), plages=[Plage(creneaux=[4])]),
        Indisponibilite(id="entreprise-1", libelle="Semaine en entreprise", cible=Cible(genre="groupe", ids=[g.id for g in groupes]), plages=[Plage(semaines=[5])]),
        Indisponibilite(id="entreprise-2", libelle="Semaine en entreprise", cible=Cible(genre="groupe", ids=[g.id for g in groupes]), plages=[Plage(semaines=[17])]),
    ]
    if souples:
        contraintes += [
            Trous(id="trous-grp", libelle="Limiter les trous des groupes", cible=Cible(genre="groupe"), poids=3, palier=1),
            CreneauxDefavorables(id="defav", libelle="Éviter premier et dernier créneaux", premier=True, dernier=True, poids=1, palier=2),
        ]
    return Instance(nom="mmi-s1-fictif", grille=grille, calendrier=cal, enseignants=ens, groupes=groupes, salles=salles,
                    seances=seances, contraintes=contraintes, options=Options(temps_max_s=60))
