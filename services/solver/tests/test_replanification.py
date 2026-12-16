from solveur_edt.modeles import (
    Cible,
    Indisponibilite,
    ModificationsReplanification,
    Plage,
)
from solveur_edt.replanification import appliquer_modifications, replanifier
from solveur_edt.verification import verifier


def test_replanification_perturbation_minimale(petite, petite_resolue):
    sol = petite_resolue.solution
    # Un enseignant devient indisponible un jour entier pour une semaine, où il a des séances.
    pris = {}
    for p in sol.placements:
        s = next(s for s in petite.seances if s.id == p.seance)
        for e in s.enseignants:
            pris.setdefault((e, p.semaine, p.jour), []).append(p.seance)
    (ens, sem, jour), touchees = next(iter(pris.items()))
    modifs = ModificationsReplanification(ajouter_contraintes=[
        Indisponibilite(id="absence", libelle="Absence imprévue", cible=Cible(genre="enseignant", ids=[ens]),
                        plages=[Plage(semaines=[sem], jours=[jour])])
    ])
    res = replanifier(petite, sol, modifs, temps_max_s=20)
    assert res.statut in ("optimal", "realisable")
    nouvelle = appliquer_modifications(petite, modifs)
    assert verifier(nouvelle, res.solution).conforme
    assert 1 <= res.nb_deplacees <= len(touchees) + 3
    assert res.nb_deplacees < len(petite.seances) // 4
    deplacees = {c.seance for c in res.changements if c.nature == "deplacee"}
    assert set(touchees) <= deplacees | {c.seance for c in res.changements}
    # Les séances non listées comme changées sont restées en place
    avant = {p.seance: (p.semaine, p.jour, p.creneau) for p in sol.placements}
    apres = {p.seance: (p.semaine, p.jour, p.creneau) for p in res.solution.placements}
    bougees = {s for s in avant if avant[s] != apres[s]}
    assert bougees == deplacees


def test_replanification_ajout_et_retrait(petite, petite_resolue):
    sol = petite_resolue.solution
    modifs = ModificationsReplanification(retirer_seances=["P1-M1-CM2"], figer_avant=petite.calendrier.semaines[1].lundi)
    res = replanifier(petite, sol, modifs, temps_max_s=15)
    assert res.nb_retirees == 1
    assert res.solution is not None
    figees = {p.seance for p in sol.placements if p.semaine == petite.calendrier.semaines[0].numero}
    apres = {p.seance: p for p in res.solution.placements}
    avant = {p.seance: p for p in sol.placements}
    for sid in figees - {"P1-M1-CM2"}:
        assert (apres[sid].semaine, apres[sid].jour, apres[sid].creneau) == (avant[sid].semaine, avant[sid].jour, avant[sid].creneau)


def test_replanification_impossible_explique(petite, petite_resolue):
    modifs = ModificationsReplanification(ajouter_contraintes=[
        Indisponibilite(id="absence-totale", libelle="E01 absent", cible=Cible(genre="enseignant", ids=["E01"]), plages=[Plage()])
    ])
    res = replanifier(petite, petite_resolue.solution, modifs, temps_max_s=10)
    assert res.statut == "infaisable"
    assert res.explication is not None
    assert any(e.regle == "absence-totale" for e in res.explication.conflit)
