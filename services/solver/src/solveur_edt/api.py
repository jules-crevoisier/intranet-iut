"""API FastAPI du service de génération d'emploi du temps."""

from __future__ import annotations

import os
import secrets
import threading
import traceback
import uuid
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from typing import Literal

from fastapi import Depends, FastAPI, Header, HTTPException, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

from . import __version__
from .explication import expliquer
from .impact import estimer_impact
from .modeles import (
    Base,
    Contrainte,
    ExplicationInfaisabilite,
    Instance,
    ModificationsReplanification,
    RapportVerification,
    ResultatCalcul,
    ResultatImpact,
    ResultatReplanification,
    Solution,
)
from .replanification import replanifier
from .resolution import resoudre
from .verification import verifier

MAX_JOBS_CONSERVES = 200


def _cle_requise(x_solveur_cle: str | None = Header(default=None, description="Clé d'API si SOLVEUR_API_KEY est définie")):
    attendue = os.environ.get("SOLVEUR_API_KEY")
    if attendue and not (x_solveur_cle and secrets.compare_digest(x_solveur_cle, attendue)):
        raise HTTPException(status_code=401, detail="Clé d'API absente ou invalide.")


class DemandeJob(Base):
    instance: Instance
    indice: Solution | None = Field(default=None, description="Solution de départ (indice pour le solveur)")


class JobCree(Base):
    id: str
    statut: Literal["en_attente"] = "en_attente"


class JobEtat(Base):
    id: str
    statut: Literal["en_attente", "en_cours", "termine", "echec"]
    cree_le: datetime
    demarre_le: datetime | None = None
    termine_le: datetime | None = None
    resultat: ResultatCalcul | None = None
    erreur: str | None = None


class DemandeVerification(Base):
    instance: Instance
    solution: Solution


class DemandeExplication(Base):
    instance: Instance
    temps_max_s: float = Field(default=30.0, gt=0, le=600)


class DemandeReplanification(Base):
    instance: Instance
    solution: Solution
    modifications: ModificationsReplanification
    temps_max_s: float | None = Field(default=None, gt=0, le=3600)


class DemandeImpact(Base):
    instance: Instance
    contrainte: Contrainte
    solution: Solution | None = None
    temps_faisabilite_s: float = Field(default=10.0, gt=0, le=300)


class Sante(Base):
    statut: Literal["ok"] = "ok"
    version: str
    jobs_en_cours: int


_jobs: dict[str, JobEtat] = {}
_verrou = threading.Lock()
_pool = ThreadPoolExecutor(max_workers=int(os.environ.get("SOLVEUR_JOBS_PARALLELES", "2")))


def _maintenant() -> datetime:
    return datetime.now(timezone.utc)


def _executer(job_id: str, demande: DemandeJob) -> None:
    with _verrou:
        _jobs[job_id].statut = "en_cours"
        _jobs[job_id].demarre_le = _maintenant()
    try:
        res = resoudre(demande.instance, hint=demande.indice)
        with _verrou:
            j = _jobs[job_id]
            j.resultat, j.statut, j.termine_le = res, "termine", _maintenant()
    except Exception as e:  # noqa: BLE001
        with _verrou:
            j = _jobs[job_id]
            j.statut, j.termine_le = "echec", _maintenant()
            j.erreur = f"{type(e).__name__} : {e}"
        traceback.print_exc()


app = FastAPI(
    title="Service de génération d'emploi du temps",
    version=__version__,
    description=(
        "Génération, vérification, explication d'infaisabilité, replanification à perturbation minimale "
        "et estimation d'impact pour un emploi du temps d'IUT. Tous les messages sont en français."
    ),
    openapi_tags=[
        {"name": "calcul", "description": "Calculs asynchrones"},
        {"name": "analyse", "description": "Analyses synchrones sur une instance et une solution"},
        {"name": "service", "description": "Santé du service"},
    ],
)


@app.exception_handler(ValueError)
async def _valeur(_: Request, exc: ValueError):
    return JSONResponse(status_code=422, content={"detail": str(exc)})


@app.get("/health", response_model=Sante, tags=["service"], summary="Santé du service")
def health() -> Sante:
    with _verrou:
        n = sum(1 for j in _jobs.values() if j.statut in ("en_attente", "en_cours"))
    return Sante(version=__version__, jobs_en_cours=n)


@app.post("/jobs", response_model=JobCree, status_code=202, tags=["calcul"], summary="Lancer un calcul",
          dependencies=[Depends(_cle_requise)])
def creer_job(demande: DemandeJob) -> JobCree:
    job_id = uuid.uuid4().hex
    with _verrou:
        if len(_jobs) >= MAX_JOBS_CONSERVES:
            for k in [k for k, j in _jobs.items() if j.statut in ("termine", "echec")][: len(_jobs) - MAX_JOBS_CONSERVES + 1]:
                del _jobs[k]
        _jobs[job_id] = JobEtat(id=job_id, statut="en_attente", cree_le=_maintenant())
    _pool.submit(_executer, job_id, demande)
    return JobCree(id=job_id)


@app.get("/jobs/{job_id}", response_model=JobEtat, tags=["calcul"], summary="État et résultat d'un calcul",
         dependencies=[Depends(_cle_requise)])
def lire_job(job_id: str) -> JobEtat:
    with _verrou:
        j = _jobs.get(job_id)
        if j is None:
            raise HTTPException(status_code=404, detail="Calcul inconnu (ou purgé).")
        return j.model_copy(deep=True)


@app.post("/verify", response_model=RapportVerification, tags=["analyse"], summary="Vérifier une solution",
          dependencies=[Depends(_cle_requise)])
def verifier_solution(demande: DemandeVerification) -> RapportVerification:
    return verifier(demande.instance, demande.solution)


@app.post("/explain", response_model=ExplicationInfaisabilite, tags=["analyse"],
          summary="Expliquer une infaisabilité", dependencies=[Depends(_cle_requise)])
def expliquer_infaisabilite(demande: DemandeExplication) -> ExplicationInfaisabilite:
    return expliquer(demande.instance, demande.temps_max_s)


@app.post("/replan", response_model=ResultatReplanification, tags=["analyse"],
          summary="Replanifier avec un minimum de séances déplacées", dependencies=[Depends(_cle_requise)])
def replanifier_solution(demande: DemandeReplanification) -> ResultatReplanification:
    return replanifier(demande.instance, demande.solution, demande.modifications, demande.temps_max_s)


@app.post("/impact", response_model=ResultatImpact, tags=["analyse"],
          summary="Estimer l'impact d'une contrainte candidate", dependencies=[Depends(_cle_requise)])
def impact_contrainte(demande: DemandeImpact) -> ResultatImpact:
    return estimer_impact(demande.instance, demande.contrainte, demande.solution, demande.temps_faisabilite_s)
