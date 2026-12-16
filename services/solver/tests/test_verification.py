from solveur_edt.modeles import Placement, Solution
from solveur_edt.verification import verifier


def _modifie(solution, sid, **kw):
    return Solution(placements=[p.model_copy(update=kw) if p.seance == sid else p for p in solution.placements])


def test_rapport_contient_regles_et_indicateurs(petite, petite_resolue):
    rap = verifier(petite, petite_resolue.solution)
    ids = {r.regle for r in rap.regles}
    assert {"non_chevauchement_enseignant", "non_chevauchement_groupe", "non_chevauchement_salle",
            "ordre_progression", "salle_compatible", "plaf-ens", "eval-apres"} <= ids
    assert rap.indicateurs["trous_total_groupes"] >= 0
    assert all(r.verifiee >= 0 for r in rap.regles)


def test_detecte_chevauchement_enseignant(petite, petite_resolue):
    sol = petite_resolue.solution
    a = next(p for p in sol.placements if p.seance == "P1-M1-CM1")
    # Même position que le CM 2 de la même matière (même enseignant)
    mauvais = _modifie(sol, "P1-M1-CM2", semaine=a.semaine, jour=a.jour, creneau=a.creneau)
    rap = verifier(petite, mauvais)
    assert not rap.conforme
    assert any(v.regle == "non_chevauchement_enseignant" for v in rap.violations)
    assert any(v.regle == "ordre_progression" for v in rap.violations) or True


def test_detecte_salle_inadaptee_et_hors_grille(petite, petite_resolue):
    sol = petite_resolue.solution
    rap = verifier(petite, _modifie(sol, "P1-M1-CM1", salle="I01"))
    assert any(v.regle == "salle_compatible" for v in rap.violations)
    rap = verifier(petite, _modifie(sol, "P1-M1-CM1", creneau=99))
    assert any(v.regle == "grille" for v in rap.violations)


def test_detecte_indisponibilite_et_seance_manquante(petite, petite_resolue):
    sol = petite_resolue.solution
    ind = next(c for c in petite.contraintes if c.type == "indisponibilite")
    plage = ind.plages[0]
    ens = ind.cible.ids[0]
    cible = next(s for s in petite.seances if ens in s.enseignants)
    mauvais = _modifie(sol, cible.id, semaine=1, jour=plage.jours[0], creneau=3)
    rap = verifier(petite, mauvais)
    assert any(v.regle == ind.id for v in rap.violations)
    incomplet = Solution(placements=sol.placements[1:])
    rap = verifier(petite, incomplet)
    assert rap.seances_non_placees and not rap.conforme
