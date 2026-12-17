/**
 * Modèles de connecteurs (spécification 09, écran 10). La configuration enregistrée vit dans IntegrationConnector :
 * paramètres non sensibles dans `config`, secret uniquement par référence (`secretRef`), jamais en clair.
 */
export type TypeIntegration = "SSO" | "SOLVEUR" | "SCOLARITE" | "STOCKAGE" | "MESSAGERIE" | "CALENDRIER" | "AUTRE";

export interface Champ {
  libelle: string;
  type: "texte" | "url" | "choix" | "fichier";
  aide?: string;
}

export interface Connecteur {
  id: string;
  nom: string;
  famille: "Authentification" | "Annuaire" | "Scolarité" | "Emploi du temps" | "Pédagogie";
  direction: "Lecture" | "Écriture" | "Bidirectionnel" | "Connexion";
  description: string;
  /** Type enregistré en base. */
  type: TypeIntegration;
  /** Champs non sensibles suggérés pour `config`. */
  champs: Champ[];
  /** Libellé du secret à référencer (clé d'API, mot de passe, secret client) ; absent si le connecteur n'en a pas. */
  secret?: string;
}

const priorite: Champ = { libelle: "Règle de priorité en cas de conflit", type: "choix", aide: "Source externe, Intranet ou Manuelle." };
const frequence: Champ = { libelle: "Fréquence de synchronisation", type: "choix", aide: "Manuelle, horaire, quotidienne ou hebdomadaire." };

export const connecteurs: Connecteur[] = [
  {
    id: "saml",
    nom: "SSO SAML 2 (fédération Renater)",
    famille: "Authentification",
    type: "SSO",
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
    type: "SSO",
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
    type: "SSO",
    direction: "Connexion",
    description: "Fournisseur d’identité compatible OpenID Connect.",
    champs: [
      { libelle: "URL de l’émetteur (issuer)", type: "url" },
      { libelle: "Identifiant client", type: "texte" },
      { libelle: "Correspondance des attributs", type: "texte" },
    ],
    secret: "Secret client",
  },
  {
    id: "ldap",
    nom: "Annuaire LDAP",
    famille: "Annuaire",
    type: "AUTRE",
    direction: "Lecture",
    description: "Synchronisation des personnes et de leurs rattachements.",
    champs: [
      { libelle: "Serveur et port", type: "url" },
      { libelle: "Compte de liaison (DN)", type: "texte" },
      { libelle: "Base de recherche et filtre", type: "texte" },
      frequence,
      priorite,
    ],
    secret: "Mot de passe du compte de liaison",
  },
  {
    id: "pegase",
    nom: "Pégase",
    famille: "Scolarité",
    type: "SCOLARITE",
    direction: "Bidirectionnel",
    description: "Inscriptions, maquettes, compétences et notes.",
    champs: [
      { libelle: "URL de l’API", type: "url" },
      { libelle: "Identifiant d’application", type: "texte" },
      { libelle: "Périmètre (département ou établissement)", type: "choix" },
      frequence,
      priorite,
    ],
    secret: "Clé d’API",
  },
  {
    id: "scodoc",
    nom: "ScoDoc",
    famille: "Scolarité",
    type: "SCOLARITE",
    direction: "Bidirectionnel",
    description: "Notes, décisions de jury et inscriptions du département.",
    champs: [
      { libelle: "URL de l’instance ScoDoc", type: "url" },
      { libelle: "Compte de service", type: "texte" },
      { libelle: "Correspondance des identifiants (étudiant, semestre)", type: "texte" },
      frequence,
      priorite,
    ],
    secret: "Mot de passe",
  },
  {
    id: "celcat",
    nom: "Celcat",
    famille: "Emploi du temps",
    type: "CALENDRIER",
    direction: "Écriture",
    description: "Envoi des emplois du temps publiés pendant la transition, avec file d’attente et relance.",
    champs: [
      { libelle: "URL du serveur Celcat", type: "url" },
      { libelle: "Compte de service", type: "texte" },
      { libelle: "Correspondance des salles et des enseignants", type: "texte" },
      frequence,
    ],
    secret: "Mot de passe",
  },
  {
    id: "moodle",
    nom: "Moodle",
    famille: "Pédagogie",
    type: "AUTRE",
    direction: "Lecture",
    description: "Liaison entre les matières et les espaces de cours Moodle.",
    champs: [
      { libelle: "URL de la plateforme", type: "url" },
      { libelle: "Correspondance matière et espace de cours", type: "texte" },
    ],
    secret: "Jeton de service web",
  },
];

export const libellesTypeIntegration: Record<string, string> = {
  SSO: "Authentification (SSO)",
  SOLVEUR: "Solveur d’emploi du temps",
  SCOLARITE: "Scolarité",
  STOCKAGE: "Stockage",
  MESSAGERIE: "Messagerie",
  CALENDRIER: "Emploi du temps externe",
  AUTRE: "Autre",
};

export const libellesStatutIntegration: Record<string, string> = {
  INACTIF: "Inactif",
  ACTIF: "Actif",
  EN_ERREUR: "En erreur",
};

/** Un nom de clé de configuration qui évoque un secret : refusé, le secret passe par la référence de secret. */
const cleSensible = /(secret|passw|passe|token|jeton|apikey|api-?key|cle-?api|clef|credential|private)/i;

const motifVariable = /^[A-Z][A-Z0-9_]{1,63}$/;
const motifCoffre = /^[a-z][a-z0-9-]{1,30}:[A-Za-z0-9_./-]{1,120}$/;

/** Référence de secret : nom de variable d'environnement (CAS_CLIENT_SECRET) ou identifiant de coffre (vault:nexus/cas). Jamais le secret lui-même. */
export function analyserReferenceSecret(saisie: string): { valeur: string | null; erreur?: string } {
  const v = saisie.trim();
  if (!v) return { valeur: null };
  if (motifVariable.test(v) || motifCoffre.test(v)) return { valeur: v };
  return {
    valeur: null,
    erreur:
      "La référence du secret est un nom de variable d’environnement en majuscules (par exemple CAS_CLIENT_SECRET) ou un identifiant de coffre (par exemple vault:nexus/cas). Ne saisissez jamais le secret lui-même.",
  };
}

type ValeurConfig = string | number | boolean | Record<string, unknown> | unknown[];

function versValeur(brut: string): ValeurConfig {
  if (/^-?\d+(\.\d+)?$/.test(brut)) return Number(brut);
  if (brut === "true") return true;
  if (brut === "false") return false;
  if (brut.startsWith("{") || brut.startsWith("[")) {
    try {
      return JSON.parse(brut) as ValeurConfig;
    } catch {
      return brut;
    }
  }
  return brut;
}

/** Une ligne par paramètre : « cle = valeur ». Les clés qui évoquent un secret sont refusées. */
export function analyserConfig(saisie: string): { valeur?: Record<string, ValeurConfig>; erreurs: string[] } {
  const erreurs: string[] = [];
  const v: Record<string, ValeurConfig> = {};
  saisie
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .forEach((l, i) => {
      const m = /^([A-Za-z][A-Za-z0-9_.-]{0,59})\s*=\s*(.{1,500})$/.exec(l);
      if (!m) erreurs.push(`Ligne ${i + 1} : format attendu « clé = valeur » (clé de 60 caractères au plus, valeur de 500 au plus).`);
      else if (cleSensible.test(m[1]!)) erreurs.push(`Ligne ${i + 1} : « ${m[1]} » ressemble à un secret. Ne l’enregistrez pas ici : renseignez une référence de secret.`);
      else if (m[1]! in v) erreurs.push(`Ligne ${i + 1} : la clé « ${m[1]} » est répétée.`);
      else v[m[1]!] = versValeur(m[2]!.trim());
    });
  return erreurs.length ? { erreurs } : { valeur: v, erreurs };
}

export function configVersTexte(config: unknown): string {
  if (!config || typeof config !== "object" || Array.isArray(config)) return "";
  return Object.entries(config as Record<string, unknown>)
    .map(([k, val]) => `${k} = ${typeof val === "object" && val !== null ? JSON.stringify(val) : String(val)}`)
    .join("\n");
}
