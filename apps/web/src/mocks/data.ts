/** Données fictives de démonstration. Aucune personne réelle. */
import type { Tone } from "@/ui/StatusBadge";

export const demoDay = { label: "jeudi 15 janvier", week: "Semaine 3" };

export const demoUsers = {
  etudiant: { name: "Léa Fontaine", detail: "BUT Informatique, 2e année, groupe B2" },
  enseignant: { name: "Mathieu Garnier", detail: "Département Informatique" },
  "responsable-edt": { name: "Sophie Lambert", detail: "Responsable de l’emploi du temps" },
  gestionnaire: { name: "Karim Benali", detail: "Gestion du matériel et des salles" },
  administrateur: { name: "Inès Marchand", detail: "Administration de l’établissement" },
} as const;

export interface DemoSession {
  id: string;
  start: string;
  end: string;
  title: string;
  kind: "CM" | "TD" | "TP";
  group: string;
  room: string;
  note?: { tone: Tone; label: string };
}

export const studentSessions: DemoSession[] = [
  { id: "s1", start: "08:00", end: "09:30", title: "Algorithmique et structures de données", kind: "CM", group: "Promotion", room: "Amphi A", note: { tone: "neutral", label: "Terminée" } },
  { id: "s2", start: "09:45", end: "11:15", title: "Bases de données", kind: "TD", group: "B2", room: "Salle 214", note: { tone: "info", label: "En cours" } },
  { id: "s3", start: "13:30", end: "16:30", title: "Développement web", kind: "TP", group: "B2", room: "Salle info 3", note: { tone: "warning", label: "Salle modifiée" } },
];

export const teacherSessions: DemoSession[] = [
  { id: "t1", start: "09:45", end: "11:15", title: "Bases de données", kind: "TD", group: "B2", room: "Salle 214", note: { tone: "info", label: "En cours" } },
  { id: "t2", start: "11:30", end: "13:00", title: "Bases de données", kind: "TD", group: "B1", room: "Salle 214" },
  { id: "t3", start: "15:00", end: "17:00", title: "Projet tutoré", kind: "TP", group: "Équipes 4 à 6", room: "Salle projet" },
];

export interface DemoLoan {
  id: string;
  item: string;
  detail: string;
  due: string;
  tone: Tone;
  state: string;
}

export const studentLoans: DemoLoan[] = [
  { id: "l1", item: "Carte Raspberry Pi 5", detail: "Kit n° 12", due: "Aujourd’hui avant 17:00", tone: "warning", state: "À rendre aujourd’hui" },
  { id: "l2", item: "Câble HDMI 3 m", detail: "Prêt de 3 jours", due: "Demain avant 12:00", tone: "neutral", state: "En cours" },
];

export const teacherLoans: DemoLoan[] = [
  { id: "l3", item: "Vidéoprojecteur portable", detail: "Réservé pour le TD de 11:30", due: "À récupérer à 11:15, bureau de la logistique", tone: "info", state: "À récupérer" },
  { id: "l4", item: "Lot de 8 sondes de mesure", detail: "Réservé pour le projet tutoré", due: "À rendre vendredi avant 12:00", tone: "neutral", state: "En cours" },
];

export interface DemoTask {
  id: string;
  label: string;
  detail: string;
  tone: Tone;
  state: string;
}

export const teacherTasks: DemoTask[] = [
  { id: "k1", label: "Renseigner vos contraintes de la semaine 5", detail: "Clôture de la saisie vendredi à 18:00", tone: "warning", state: "À faire" },
  { id: "k2", label: "Valider votre service prévisionnel", detail: "84 h saisies sur 192 h attendues", tone: "info", state: "En cours" },
];

export const constraintsToReview: DemoTask[] = [
  { id: "c1", label: "Indisponibilité du mardi matin, semaine 5", detail: "Demande d’un enseignant du département Informatique", tone: "warning", state: "À instruire" },
  { id: "c2", label: "Salle 214 réservée par un examen, semaine 6", detail: "Deux séances à déplacer", tone: "danger", state: "Conflit" },
  { id: "c3", label: "Demande de permutation de deux TD", detail: "Groupes B1 et B2, jeudi de la semaine 4", tone: "warning", state: "À instruire" },
  { id: "c4", label: "Contrainte de salle équipée pour le TP réseau", detail: "Validée automatiquement", tone: "success", state: "Prise en compte" },
];

export interface DemoRequest {
  id: string;
  item: string;
  requester: string;
  period: string;
  state: string;
  tone: Tone;
}

export const loanRequests: DemoRequest[] = [
  { id: "r1", item: "Vidéoprojecteur portable", requester: "Enseignant, Informatique", period: "Aujourd’hui 11:15 à 13:00", state: "À valider", tone: "warning" },
  { id: "r2", item: "Carte Raspberry Pi 5 (kit n° 12)", requester: "Étudiante, B2", period: "Retour attendu avant 17:00", state: "À rendre", tone: "info" },
  { id: "r3", item: "Oscilloscope 4 voies", requester: "Enseignant, Réseaux", period: "Vendredi 08:00 à 12:00", state: "À valider", tone: "warning" },
  { id: "r4", item: "Casque de réalité virtuelle", requester: "Étudiant, A1", period: "Retard de 2 jours", state: "En retard", tone: "danger" },
  { id: "r5", item: "Caméra de capture 4K", requester: "Enseignante, Communication", period: "Lundi 14:00 à 16:00", state: "Validée", tone: "success" },
];

export const adminModuleHealth = [
  { id: "m1", label: "Emploi du temps", tone: "success" as Tone, state: "Actif" },
  { id: "m2", label: "Matériel", tone: "success" as Tone, state: "Actif" },
  { id: "m3", label: "Scolarité", tone: "warning" as Tone, state: "Synchronisation en retard" },
  { id: "m4", label: "Prévisionnel", tone: "success" as Tone, state: "Actif" },
];

export const adminActivity = [
  { id: "a1", label: "Rôle « Gestionnaire » attribué à un compte", when: "Il y a 20 min" },
  { id: "a2", label: "Module Salles activé pour le département Réseaux", when: "Il y a 2 h" },
  { id: "a3", label: "Import des groupes du semestre 3 terminé", when: "Hier, 17:42" },
];

export interface DemoNotification {
  id: string;
  title: string;
  detail: string;
  when: string;
  unread: boolean;
}

export const notifications: DemoNotification[] = [
  { id: "n1", title: "Salle modifiée pour le TP de développement web", detail: "Salle info 3 au lieu de la salle info 1.", when: "Il y a 12 min", unread: true },
  { id: "n2", title: "Retour de matériel attendu aujourd’hui", detail: "Kit Raspberry Pi n° 12, avant 17:00.", when: "Il y a 1 h", unread: true },
  { id: "n3", title: "Emploi du temps de la semaine 4 publié", detail: "Trois séances ont changé d’horaire.", when: "Hier", unread: true },
  { id: "n4", title: "Justificatif d’absence accepté", detail: "Absence du 8 janvier.", when: "Mardi", unread: false },
];

export interface DemoRow {
  id: string;
  resource: string;
  teacher: string;
  group: string;
  hours: number;
  state: string;
}

export const designRows: DemoRow[] = [
  { id: "d1", resource: "Bases de données", teacher: "Équipe 1", group: "B2", hours: 24, state: "Validé" },
  { id: "d2", resource: "Développement web", teacher: "Équipe 2", group: "B1", hours: 30, state: "À valider" },
  { id: "d3", resource: "Algorithmique", teacher: "Équipe 1", group: "Promotion", hours: 18, state: "Validé" },
  { id: "d4", resource: "Réseaux", teacher: "Équipe 3", group: "A2", hours: 36, state: "En retard" },
];
