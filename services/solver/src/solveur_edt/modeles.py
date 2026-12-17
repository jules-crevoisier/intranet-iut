"""Modèles de données (Pydantic v2) : entrée, solution, rapports.

Tout est générique : aucune constante propre à un établissement ou à une
année. Les indices (jour, créneau) sont des entiers à partir de 0 ; les
semaines sont désignées par leur `numero` (entier choisi par l'appelant).
"""

from __future__ import annotations

from datetime import date
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator


class Base(BaseModel):
    model_config = ConfigDict(extra="forbid")


# --------------------------------------------------------------------------
# Temps
# --------------------------------------------------------------------------
class Creneau(Base):
    id: str
    debut: str = Field(pattern=r"^\d{2}:\d{2}$", description="Heure de début HH:MM")
    fin: str = Field(pattern=r"^\d{2}:\d{2}$", description="Heure de fin HH:MM")


class Grille(Base):
    """Grille horaire d'une journée, identique chaque jour ouvert."""

    jours: list[str] = Field(min_length=1, description="Libellés des jours ; l'indice est la position")
    creneaux: list[Creneau] = Field(min_length=1)
    coupures: list[int] = Field(
        default_factory=list,
        description="Indice c : aucune séance ne peut chevaucher la coupure entre le créneau c et c+1 (pause déjeuner).",
    )


class Semaine(Base):
    numero: int
    lundi: date = Field(description="Date du premier jour de la grille (jour d'indice 0)")
    libelle: str | None = None


class JourFerme(Base):
    date: date
    motif: str | None = None


class Calendrier(Base):
    semaines: list[Semaine] = Field(min_length=1)
    jours_fermes: list[JourFerme] = Field(default_factory=list)


# --------------------------------------------------------------------------
# Ressources
# --------------------------------------------------------------------------
class Enseignant(Base):
    id: str
    libelle: str | None = None


class Groupe(Base):
    id: str
    libelle: str | None = None
    parent: str | None = Field(default=None, description="Groupe englobant : promotion > TD > TP")
    effectif: int = Field(default=0, ge=0)
    niveau: str | None = Field(default=None, description="Information libre : promotion, td, tp")


class Salle(Base):
    id: str
    libelle: str | None = None
    capacite: int = Field(ge=1)
    type: str = "standard"
    equipements: list[str] = Field(default_factory=list)
    accessible: bool = True


class BesoinSalle(Base):
    sans_salle: bool = Field(default=False, description="Séance sans salle (ex. : distanciel)")
    type: str | None = None
    capacite_min: int | None = Field(default=None, description="Défaut : somme des effectifs des groupes")
    equipements: list[str] = Field(default_factory=list)
    accessible: bool = Field(default=False, description="Exige une salle accessible")
    salles_autorisees: list[str] | None = None


class Position(Base):
    semaine: int
    jour: int
    creneau: int


class Fenetre(Base):
    du: date | None = None
    au: date | None = None


class Progression(Base):
    suite: str = Field(description="Identifiant de la suite ordonnée (ex. matière + groupe)")
    rang: int


class Seance(Base):
    id: str
    matiere: str
    type: str = Field(description="CM, TD, TP, EVAL... libre")
    duree: int = Field(ge=1, description="Durée en créneaux consécutifs")
    groupes: list[str] = Field(min_length=1)
    enseignants: list[str] = Field(default_factory=list)
    progression: Progression | None = None
    numero: int | None = Field(default=None, description="Numéro pédagogique (TD n précède TP n)")
    apres: list[str] = Field(default_factory=list, description="Séances qui doivent finir avant celle-ci")
    fenetre: Fenetre | None = None
    salle: BesoinSalle = Field(default_factory=BesoinSalle)
    synchro: str | None = Field(default=None, description="Clé de synchronisation de groupes frères")
    fixe: Position | None = Field(default=None, description="Séance imposée à une position")


# --------------------------------------------------------------------------
# Contraintes décrites en données
# --------------------------------------------------------------------------
class Plage(Base):
    """Ensemble de cases (semaine, jour, créneau). `None` = tous."""

    semaines: list[int] | None = None
    jours: list[int] | None = None
    creneaux: list[int] | None = None
    dates: list[date] | None = Field(default=None, description="Si présent, remplace semaines et jours")


class Cible(Base):
    genre: Literal["enseignant", "groupe", "salle"]
    ids: list[str] | None = Field(default=None, description="None = toutes les ressources de ce genre")


class Selecteur(Base):
    """Sélection de séances ; les critères présents se cumulent."""

    seances: list[str] | None = None
    matieres: list[str] | None = None
    types: list[str] | None = None
    groupes: list[str] | None = None


class ContrainteBase(Base):
    id: str
    libelle: str | None = None
    severite: Literal["dure", "souple"] = "dure"
    poids: int = Field(default=1, ge=0)
    palier: int = Field(default=1, ge=1, description="Palier lexicographique (1 = le plus important)")
    actif: bool = True


class Indisponibilite(ContrainteBase):
    type: Literal["indisponibilite"] = "indisponibilite"
    cible: Cible
    plages: list[Plage]


class ListeBlanche(ContrainteBase):
    type: Literal["liste_blanche"] = "liste_blanche"
    cible: Cible
    plages: list[Plage]


class PlafondHebdo(ContrainteBase):
    type: Literal["plafond_hebdo"] = "plafond_hebdo"
    cible: Cible
    max_creneaux: int = Field(ge=0)
    semaines: list[int] | None = None


class PlafondJournalier(ContrainteBase):
    type: Literal["plafond_journalier"] = "plafond_journalier"
    cible: Cible
    max_creneaux: int = Field(ge=0)


class NonChevauchement(ContrainteBase):
    type: Literal["non_chevauchement"] = "non_chevauchement"
    ressources: list[Literal["enseignant", "groupe", "salle"]] = Field(
        default_factory=lambda: ["enseignant", "groupe", "salle"]
    )


class EvaluationApresContenu(ContrainteBase):
    type: Literal["evaluation_apres_contenu"] = "evaluation_apres_contenu"
    types_evaluation: list[str] = Field(default_factory=lambda: ["EVAL"])
    matieres: list[str] | None = None


class FenetreDates(ContrainteBase):
    type: Literal["fenetre_dates"] = "fenetre_dates"
    selecteur: Selecteur
    du: date | None = None
    au: date | None = None


class EvenementFixe(ContrainteBase):
    type: Literal["evenement_fixe"] = "evenement_fixe"
    seance: str
    position: Position


class JourReserve(ContrainteBase):
    type: Literal["jour_reserve"] = "jour_reserve"
    plage: Plage
    groupes: list[str] | None = None
    autorise: list[str] = Field(default_factory=list, description="Types de séance admis malgré la réservation")


class Alternance(ContrainteBase):
    type: Literal["alternance"] = "alternance"
    groupes: list[str]
    semaines_presence: list[int] | None = Field(default=None, description="Semaines à l'école")
    periode: int | None = Field(default=None, ge=1, description="Alternative : 1 semaine école toutes les N")
    decalage: int = 0
    nb_semaines_ecole: int = Field(default=1, ge=1)


class Trous(ContrainteBase):
    type: Literal["trous"] = "trous"
    severite: Literal["dure", "souple"] = "souple"
    cible: Cible = Cible(genre="groupe")
    max_creneaux_vides: int = Field(default=0, ge=0, description="Utilisé si la contrainte est dure")


class JourneeLongue(ContrainteBase):
    type: Literal["journee_longue"] = "journee_longue"
    severite: Literal["dure", "souple"] = "souple"
    cible: Cible = Cible(genre="groupe")
    seuil_creneaux: int = Field(ge=1, description="Amplitude (début du premier au fin du dernier) tolérée")


class CreneauxDefavorables(ContrainteBase):
    type: Literal["creneaux_defavorables"] = "creneaux_defavorables"
    severite: Literal["souple"] = "souple"
    creneaux: list[int] | None = None
    premier: bool = False
    dernier: bool = False
    jours: list[int] | None = None
    selecteur: Selecteur | None = None


class TdAvantTp(ContrainteBase):
    type: Literal["td_avant_tp"] = "td_avant_tp"
    severite: Literal["dure", "souple"] = "souple"
    types_avant: list[str] = Field(default_factory=lambda: ["TD"])
    types_apres: list[str] = Field(default_factory=lambda: ["TP"])


class Synchronisation(ContrainteBase):
    type: Literal["synchronisation"] = "synchronisation"
    severite: Literal["dure", "souple"] = "souple"
    cles: list[str] | None = None


class Etalement(ContrainteBase):
    type: Literal["etalement"] = "etalement"
    severite: Literal["souple"] = "souple"
    selecteur: Selecteur | None = None


class EquiteDefavorables(ContrainteBase):
    type: Literal["equite_defavorables"] = "equite_defavorables"
    severite: Literal["souple"] = "souple"
    ressource: Literal["enseignant", "groupe"] = "enseignant"
    creneaux: list[int] | None = None
    premier: bool = True
    dernier: bool = True
    jours: list[int] | None = None


Contrainte = Annotated[
    Indisponibilite
    | ListeBlanche
    | PlafondHebdo
    | PlafondJournalier
    | NonChevauchement
    | EvaluationApresContenu
    | FenetreDates
    | EvenementFixe
    | JourReserve
    | Alternance
    | Trous
    | JourneeLongue
    | CreneauxDefavorables
    | TdAvantTp
    | Synchronisation
    | Etalement
    | EquiteDefavorables,
    Field(discriminator="type"),
]


# --------------------------------------------------------------------------
# Options et instance
# --------------------------------------------------------------------------
class Options(Base):
    mode: Literal["pondere", "lexicographique"] = "pondere"
    temps_max_s: float = Field(default=120.0, gt=0, description="Limite recommandée : 120 s (une instance de 500 séances donne une première solution en moins de 30 s)")
    graine: int = 0
    workers: int = Field(default=1, ge=0, description="1 = résultat reproductible (même graine, même solution) ; 0 = automatique (selon la machine, non reproductible)")
    decomposition: Literal["auto", "aucune", "par_promotion"] = "auto"
    seuil_decomposition: int = Field(default=400, description="Nombre de séances au-delà duquel 'auto' décompose")
    salles: Literal["dans_le_modele", "seconde_passe", "auto"] = "auto"
    penaliser_surdimensionnement: bool = True
    parametres_cpsat: dict[str, int | float | bool] = Field(
        default_factory=dict, description="Paramètres CP-SAT avancés (nom -> valeur), appliqués tels quels"
    )


class Instance(Base):
    nom: str = "instance"
    grille: Grille
    calendrier: Calendrier
    enseignants: list[Enseignant] = Field(default_factory=list)
    groupes: list[Groupe]
    salles: list[Salle] = Field(default_factory=list)
    seances: list[Seance]
    contraintes: list[Contrainte] = Field(default_factory=list)
    options: Options = Field(default_factory=Options)

    @model_validator(mode="after")
    def _coherence(self) -> "Instance":
        def doublons(ids: list[str], quoi: str) -> None:
            vus: set[str] = set()
            for i in ids:
                if i in vus:
                    raise ValueError(f"Identifiant en double ({quoi}) : {i}")
                vus.add(i)

        doublons([g.id for g in self.groupes], "groupe")
        doublons([e.id for e in self.enseignants], "enseignant")
        doublons([s.id for s in self.salles], "salle")
        doublons([s.id for s in self.seances], "séance")
        doublons([c.id for c in self.contraintes], "contrainte")
        gids = {g.id for g in self.groupes}
        eids = {e.id for e in self.enseignants}
        sids = {s.id for s in self.seances}
        for g in self.groupes:
            if g.parent is not None and g.parent not in gids:
                raise ValueError(f"Parent inconnu pour le groupe {g.id} : {g.parent}")
        # cycle dans la hiérarchie ?
        par = {g.id: g.parent for g in self.groupes}
        for g in par:
            vus: set[str] = set()
            cur: str | None = g
            while cur is not None:
                if cur in vus:
                    raise ValueError(f"Cycle dans la hiérarchie des groupes autour de {g}")
                vus.add(cur)
                cur = par[cur]
        for s in self.seances:
            for g in s.groupes:
                if g not in gids:
                    raise ValueError(f"Séance {s.id} : groupe inconnu {g}")
            for e in s.enseignants:
                if e not in eids:
                    raise ValueError(f"Séance {s.id} : enseignant inconnu {e}")
            for a in s.apres:
                if a not in sids:
                    raise ValueError(f"Séance {s.id} : séance « après » inconnue {a}")
        nb_cren = len(self.grille.creneaux)
        for s in self.seances:
            if s.duree > nb_cren:
                raise ValueError(f"Séance {s.id} : durée {s.duree} > {nb_cren} créneaux par jour")
        return self


# --------------------------------------------------------------------------
# Solution et rapports
# --------------------------------------------------------------------------
class Placement(Base):
    seance: str
    semaine: int
    jour: int
    creneau: int = Field(description="Indice du premier créneau")
    salle: str | None = None


class Solution(Base):
    placements: list[Placement]


class CritereSouple(Base):
    contrainte: str
    libelle: str
    palier: int
    poids: int
    valeur: int = Field(description="Nombre brut de violations ou d'unités de pénalité")
    penalite: int = Field(description="valeur x poids")


class StatistiquesCalcul(Base):
    statut: Literal["optimal", "realisable", "infaisable", "temps_ecoule", "inconnu", "erreur"]
    temps_s: float
    objectif: float | None = None
    borne: float | None = None
    graine: int = 0
    workers: int = 1
    decomposition: str = "aucune"
    salles: str = "dans_le_modele"
    paliers: list[dict] = Field(default_factory=list)


class ResultatCalcul(Base):
    statut: Literal["optimal", "realisable", "infaisable", "temps_ecoule", "inconnu", "erreur"]
    solution: Solution | None = None
    criteres: list[CritereSouple] = Field(default_factory=list)
    stats: StatistiquesCalcul
    explication: "ExplicationInfaisabilite | None" = None
    message: str | None = None


class RegleVerifiee(Base):
    regle: str
    libelle: str
    nature: Literal["dure", "souple"]
    verifiee: int = Field(description="Nombre d'éléments contrôlés")
    violations: int


class Violation(Base):
    regle: str
    message: str
    seances: list[str] = Field(default_factory=list)


class RapportVerification(Base):
    conforme: bool = Field(description="Aucune violation d'une règle dure")
    regles: list[RegleVerifiee]
    violations: list[Violation]
    criteres: list[CritereSouple]
    indicateurs: dict[str, float | int]
    seances_non_placees: list[str] = Field(default_factory=list)


class ElementConflit(Base):
    regle: str
    libelle: str


class ExplicationInfaisabilite(Base):
    methode: Literal["domaines", "assumptions", "aucune"]
    minimal: bool
    conflit: list[ElementConflit]
    message: str


class Changement(Base):
    seance: str
    nature: Literal["deplacee", "ajoutee", "retiree", "salle_changee", "inchangee"]
    avant: Placement | None = None
    apres: Placement | None = None


class ModificationsReplanification(Base):
    retirer_seances: list[str] = Field(default_factory=list)
    ajouter_seances: list[Seance] = Field(default_factory=list)
    ajouter_contraintes: list[Contrainte] = Field(default_factory=list)
    desactiver_contraintes: list[str] = Field(default_factory=list)
    imposer: list[Placement] = Field(default_factory=list, description="Séances à placer à une position précise")
    figer_avant: date | None = Field(default=None, description="Les séances avant cette date ne bougent pas")


class ResultatReplanification(Base):
    statut: Literal["optimal", "realisable", "infaisable", "temps_ecoule", "inconnu", "erreur"]
    solution: Solution | None = None
    nb_deplacees: int = 0
    nb_ajoutees: int = 0
    nb_retirees: int = 0
    changements: list[Changement] = Field(default_factory=list)
    criteres: list[CritereSouple] = Field(default_factory=list)
    explication: ExplicationInfaisabilite | None = None
    temps_s: float = 0.0


class SeanceTouchee(Base):
    seance: str
    positions_avant: int
    positions_apres: int
    dans_solution_actuelle_violee: bool = False


class ResultatImpact(Base):
    positions_retirees: int = Field(description="Couples (séance, début) possibles retirés")
    positions_totales: int
    part_retiree: float
    creneaux_retires: int = Field(description="Cases (jour, créneau) interdites à au moins une ressource visée")
    seances_touchees: list[SeanceTouchee]
    seances_sans_option: list[str]
    seances_violees_dans_solution: list[str]
    faisabilite: Literal["realisable", "infaisable", "inconnue"]
    explication: ExplicationInfaisabilite | None = None
    temps_s: float


ResultatCalcul.model_rebuild()
