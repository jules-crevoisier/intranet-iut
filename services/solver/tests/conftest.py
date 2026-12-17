import pytest

from solveur_edt.generateur import instance_moyenne, instance_petite
from solveur_edt.resolution import resoudre


@pytest.fixture(scope="session")
def petite():
    inst = instance_petite()
    inst.options.temps_max_s = 10
    return inst


@pytest.fixture(scope="session")
def petite_resolue(petite):
    res = resoudre(petite)
    assert res.solution is not None, res.message
    return res
