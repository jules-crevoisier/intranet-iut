import time

import pytest

from solveur_edt.generateur import generer_instance, instance_grande, instance_moyenne, instance_petite
from solveur_edt.modeles import Alternance, Cible, Instance, Options, Plage, Indisponibilite
from solveur_edt.resolution import resoudre
from solveur_edt.verification import verifier


def test_petite_instance_conforme(petite, petite_resolue):
    res = petite_resolue
    assert res.statut in ("optimal", "realisable")
    rap = verifier(petite, res.solution)
    assert rap.conforme, [v.message for v in rap.violations][:5]
    assert rap.indicateurs["taux_placement"] == 1.0
    assert not rap.seances_non_placees


def test_criteres_solveur_et_verificateur_coherents(petite_resolue):
    res = petite_resolue
    total = sum(c.penalite for c in res.criteres)
    assert res.stats.objectif is not None
    assert total == pytest.approx(res.stats.objectif)


def test_deterministe_graine_et_un_worker():
    # Sans critère souple : problème de faisabilité, reproductible à graine et workers égaux.
    def calcul():
        inst = instance_petite(contraintes_souples=False)
        inst.options.graine = 7
        inst.options.temps_max_s = 20
        inst.options.penaliser_surdimensionnement = False
        return resoudre(inst).solution

    a, b = calcul(), calcul()
    assert a == b


def test_mode_lexicographique(petite):
    inst = petite.model_copy(update={"options": Options(mode="lexicographique", temps_max_s=20)})
    res = resoudre(inst)
    assert res.solution is not None
    assert len(res.stats.paliers) >= 3  # un palier de la hiérarchie par étape
    assert verifier(inst, res.solution).conforme


def test_salles_seconde_passe():
    inst = instance_petite()
    inst.options = Options(salles="seconde_passe", temps_max_s=10)
    res = resoudre(inst)
    assert res.solution is not None
    assert res.stats.salles == "seconde_passe"
    assert verifier(inst, res.solution).conforme


def test_alternance_semaines_ecole():
    inst = instance_petite(contraintes_souples=False)
    alt = Alternance(id="alt-p1td1", libelle="TD1 en alternance", groupes=["P1-TD1"], periode=2, decalage=0)
    inst = Instance.model_validate(inst.model_copy(update={"contraintes": [*inst.contraintes, alt]}).model_dump(mode="json"))
    inst.options.temps_max_s = 15
    res = resoudre(inst)
    assert res.solution is not None
    presentes = {inst.calendrier.semaines[i].numero for i in range(len(inst.calendrier.semaines)) if i % 2 == 0}
    for p in res.solution.placements:
        if p.seance.startswith("P1-M") and "-TD1" in p.seance:
            assert p.semaine in presentes
    assert verifier(inst, res.solution).conforme


def test_decomposition_par_promotion():
    inst = generer_instance("deux-promos", promos=2, tds=2, tp_par_td=2, matieres=3, semaines=8, cm=2, td=2, tp=2)
    inst.options = Options(decomposition="par_promotion", temps_max_s=30)
    res = resoudre(inst)
    assert res.stats.decomposition == "par_promotion"
    assert res.solution is not None
    assert verifier(inst, res.solution).conforme


def test_moyenne_instance_temps():
    inst = instance_moyenne()
    inst.options.temps_max_s = 30
    t = time.monotonic()
    res = resoudre(inst)
    print(f"\n[mesure] moyenne : {len(inst.seances)} séances, {time.monotonic() - t:.1f} s, statut {res.statut}")
    assert res.solution is not None
    assert verifier(inst, res.solution).conforme


@pytest.mark.lent
def test_grande_instance_temps():
    inst = instance_grande()
    inst.options.temps_max_s = 90
    t = time.monotonic()
    res = resoudre(inst)
    print(f"\n[mesure] grande : {len(inst.seances)} séances, {time.monotonic() - t:.1f} s, statut {res.statut}, décomposition {res.stats.decomposition}")
    assert res.solution is not None
    assert verifier(inst, res.solution).conforme


def test_temps_ecoule_sans_solution_statut_distinct():
    """Temps épuisé sans preuve d'infaisabilité : statut « temps_ecoule », jamais « infaisable »."""
    from solveur_edt.generateur import instance_mmi_s1

    inst = instance_mmi_s1()
    inst.options.temps_max_s = 0.5
    res = resoudre(inst)
    assert res.statut == "temps_ecoule"
    assert res.stats.statut == "temps_ecoule"
    assert res.solution is None
    assert res.message and "Temps écoulé" in res.message and "limite" in res.message


@pytest.mark.lent
@pytest.mark.parametrize("souples, limite_s", [(False, 60), (True, 60)])
def test_instance_500_seances_premiere_solution_sous_30_s(souples, limite_s):
    """Instance de la taille d'un semestre construit par l'application web (499 séances, une promotion,
    salles en seconde passe) : première solution conforme en moins de 30 s, puis amélioration."""
    from solveur_edt.generateur import instance_mmi_s1

    inst = instance_mmi_s1(souples=souples)
    assert 480 <= len(inst.seances) <= 520
    inst.options.temps_max_s = limite_s
    t = time.monotonic()
    res = resoudre(inst)
    duree = time.monotonic() - t
    premiere = next(p["temps_s"] for p in res.stats.paliers if p.get("palier") == "faisabilite")
    print(f"\n[mesure] 500 séances, souples={souples} : première solution {premiere:.1f} s, fin {duree:.1f} s, "
          f"statut {res.statut}, objectif {res.stats.objectif}")
    assert res.statut in ("optimal", "realisable")
    assert premiere < 30
    assert res.stats.salles == "seconde_passe"
    assert verifier(inst, res.solution).conforme
