from solveur_edt.explication import expliquer
from solveur_edt.generateur import instance_petite
from solveur_edt.modeles import Cible, EvenementFixe, Indisponibilite, Instance, Plage, Position
from solveur_edt.resolution import resoudre


def _avec(inst, *contraintes):
    return Instance.model_validate(inst.model_copy(update={"contraintes": [*inst.contraintes, *contraintes]}).model_dump(mode="json"))


def test_conflit_deux_evenements_fixes_meme_enseignant():
    base = instance_petite(contraintes_souples=False)
    pos = Position(semaine=2, jour=0, creneau=0)
    inst = _avec(base,
                 EvenementFixe(id="fixe-a", libelle="CM 1 imposé lundi 8 h", seance="P1-M1-CM1", position=pos),
                 EvenementFixe(id="fixe-b", libelle="CM 2 imposé lundi 8 h", seance="P1-M1-CM2", position=pos))
    inst.options.temps_max_s = 10
    res = resoudre(inst)
    assert res.statut == "infaisable"
    expl = expliquer(inst, temps_max_s=20)
    regles = {e.regle for e in expl.conflit}
    assert "fixe-a" in regles and "fixe-b" in regles
    assert "progression:P1-M1-CM" in regles  # CM 1 doit précéder CM 2
    assert expl.minimal
    assert "Conflit" in expl.message


def test_domaine_vide_explique_sans_solveur():
    base = instance_petite(contraintes_souples=False)
    # E01 indisponible tout le temps : ses séances n'ont plus aucune position.
    inst = _avec(base, Indisponibilite(id="indispo-totale", libelle="E01 absent toute la période",
                                       cible=Cible(genre="enseignant", ids=["E01"]), plages=[Plage()]))
    expl = expliquer(inst)
    assert expl.methode == "domaines"
    assert any(e.regle == "indispo-totale" for e in expl.conflit)


def test_probleme_realisable_pas_d_explication(petite):
    expl = expliquer(petite, temps_max_s=20)
    assert expl.methode == "aucune"
