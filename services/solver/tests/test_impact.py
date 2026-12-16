from solveur_edt.impact import estimer_impact
from solveur_edt.modeles import Cible, Indisponibilite, PlafondHebdo, Plage


def test_impact_indisponibilite(petite, petite_resolue):
    cand = Indisponibilite(id="cand", libelle="Mardi libre pour E02", cible=Cible(genre="enseignant", ids=["E02"]),
                           plages=[Plage(jours=[1])])
    res = estimer_impact(petite, cand, petite_resolue.solution, temps_faisabilite_s=15)
    assert res.positions_retirees > 0
    assert 0 < res.part_retiree < 1
    assert res.seances_touchees
    assert res.faisabilite == "realisable"


def test_impact_infaisable_avec_explication(petite, petite_resolue):
    cand = Indisponibilite(id="cand", libelle="E01 absent", cible=Cible(genre="enseignant", ids=["E01"]), plages=[Plage()])
    res = estimer_impact(petite, cand, petite_resolue.solution, temps_faisabilite_s=10)
    assert res.faisabilite == "infaisable"
    assert res.seances_sans_option
    assert res.explication is not None


def test_impact_plafond_non_positionnel(petite, petite_resolue):
    cand = PlafondHebdo(id="cand", libelle="3 créneaux max par semaine et par groupe", cible=Cible(genre="groupe"), max_creneaux=3)
    res = estimer_impact(petite, cand, petite_resolue.solution, temps_faisabilite_s=10)
    assert res.positions_retirees == 0
    assert res.faisabilite in ("infaisable", "inconnue")  # preuve parfois hors de portée en 10 s
    assert res.faisabilite != "realisable"
