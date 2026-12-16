/** Connecteurs prévus (spécification 09, écran 10). Aucun n'est branché : l'état est « Non configuré ». */
export interface Champ {
  libelle: string;
  type: "texte" | "url" | "secret" | "choix" | "fichier";
  aide?: string;
}

export interface Connecteur {
  id: string;
  nom: string;
  famille: "Authentification" | "Annuaire" | "Scolarité" | "Emploi du temps" | "Pédagogie";
  direction: "Lecture" | "Écriture" | "Bidirectionnel" | "Connexion";
  description: string;
  champs: Champ[];
}

const priorite: Champ = { libelle: "Règle de priorité en cas de conflit", type: "choix", aide: "Source externe, Intranet ou Manuelle." };
const frequence: Champ = { libelle: "Fréquence de synchronisation", type: "choix", aide: "Manuelle, horaire, quotidienne ou hebdomadaire." };

export const connecteurs: Connecteur[] = [
  {
    id: "saml",
    nom: "SSO SAML 2 (fédération Renater)",
    famille: "Authentification",
    direction: "Connexion",
    description: "Connexion unique par la fédération d’identités de l’enseignement supérieur.",
    champs: [
      { libelle: "Métadonnées du fournisseur d’identité", type: "url", aide: "URL ou fichier XML." },
      { libelle: "Certificat de signature", type: "fichier", aide: "Alerte 60, 30 et 7 jours avant expiration." },
      { libelle: "Correspondance des attributs", type: "texte", aide: "Identifiant stable, courriel, nom, prénom, affiliation." },
      { libelle: "Règles d’attribution de rôle", type: "texte", aide: "Attribut, valeur, rôle, département." },
      { libelle: "Durée de session", type: "choix", aide: "De 15 minutes à 12 heures." },
    ],
  },
  {
    id: "cas",
    nom: "SSO CAS",
    famille: "Authentification",
    direction: "Connexion",
    description: "Serveur CAS de l’université.",
    champs: [
      { libelle: "URL du serveur CAS", type: "url" },
      { libelle: "Version du protocole", type: "choix", aide: "CAS 2 ou 3." },
      { libelle: "Correspondance des attributs", type: "texte" },
    ],
  },
  {
    id: "oidc",
    nom: "SSO OpenID Connect",
    famille: "Authentification",
    direction: "Connexion",
    description: "Fournisseur d’identité compatible OpenID Connect.",
    champs: [
      { libelle: "URL de l’émetteur (issuer)", type: "url" },
      { libelle: "Identifiant client", type: "texte" },
      { libelle: "Secret client", type: "secret", aide: "Stocké chiffré, jamais réaffiché." },
      { libelle: "Correspondance des attributs", type: "texte" },
    ],
  },
  {
    id: "ldap",
    nom: "Annuaire LDAP",
    famille: "Annuaire",
    direction: "Lecture",
    description: "Synchronisation des personnes et de leurs rattachements.",
    champs: [
      { libelle: "Serveur et port", type: "url" },
      { libelle: "Compte de liaison (DN)", type: "texte" },
      { libelle: "Mot de passe du compte de liaison", type: "secret", aide: "Stocké chiffré, jamais réaffiché." },
      { libelle: "Base de recherche et filtre", type: "texte" },
      frequence,
      priorite,
    ],
  },
  {
    id: "pegase",
    nom: "Pégase",
    famille: "Scolarité",
    direction: "Bidirectionnel",
    description: "Inscriptions, maquettes, compétences et notes.",
    champs: [
      { libelle: "URL de l’API", type: "url" },
      { libelle: "Identifiant d’application", type: "texte" },
      { libelle: "Clé d’API", type: "secret", aide: "Stockée chiffrée, jamais réaffichée." },
      { libelle: "Périmètre (département ou établissement)", type: "choix" },
      frequence,
      priorite,
    ],
  },
  {
    id: "scodoc",
    nom: "ScoDoc",
    famille: "Scolarité",
    direction: "Bidirectionnel",
    description: "Notes, décisions de jury et inscriptions du département.",
    champs: [
      { libelle: "URL de l’instance ScoDoc", type: "url" },
      { libelle: "Compte de service", type: "texte" },
      { libelle: "Mot de passe", type: "secret", aide: "Stocké chiffré, jamais réaffiché." },
      { libelle: "Correspondance des identifiants (étudiant, semestre)", type: "texte" },
      frequence,
      priorite,
    ],
  },
  {
    id: "celcat",
    nom: "Celcat",
    famille: "Emploi du temps",
    direction: "Écriture",
    description: "Envoi des emplois du temps publiés pendant la transition, avec file d’attente et relance.",
    champs: [
      { libelle: "URL du serveur Celcat", type: "url" },
      { libelle: "Compte de service", type: "texte" },
      { libelle: "Mot de passe", type: "secret", aide: "Stocké chiffré, jamais réaffiché." },
      { libelle: "Correspondance des salles et des enseignants", type: "texte" },
      frequence,
    ],
  },
  {
    id: "moodle",
    nom: "Moodle",
    famille: "Pédagogie",
    direction: "Lecture",
    description: "Liaison entre les matières et les espaces de cours Moodle.",
    champs: [
      { libelle: "URL de la plateforme", type: "url" },
      { libelle: "Jeton de service web", type: "secret", aide: "Stocké chiffré, jamais réaffiché." },
      { libelle: "Correspondance matière et espace de cours", type: "texte" },
    ],
  },
];
