/** Guides d'utilisation : un par section de l'application, choisi selon la page affichée. */
export interface Tache {
  titre: string;
  etapes: string[];
}

export interface Guide {
  id: string;
  titre: string;
  /** Préfixe de route : le guide le plus précis qui correspond à la page affichée est ouvert. */
  routes: string[];
  resume: string;
  taches: Tache[];
}

export const GUIDES: Guide[] = [
  {
    id: "accueil",
    titre: "Ma journée",
    routes: ["/"],
    resume: "La page d’accueil réunit ce qui compte aujourd’hui pour votre profil : séances, rendus, demandes en attente, actualités.",
    taches: [
      { titre: "Organiser mon accueil", etapes: ["Choisissez « Personnaliser » en haut de la page.", "Déplacez un bloc avec la poignée ou le menu « Déplacer », ou masquez-le avec « Masquer ».", "Validez : l’ordre est enregistré pour votre compte."] },
      { titre: "Retrouver quelque chose vite", etapes: ["Appuyez sur Ctrl et K (ou Cmd et K sur Mac).", "Tapez le nom d’une page, d’un cours ou d’une salle, puis Entrée."] },
    ],
  },
  {
    id: "emploi-du-temps",
    titre: "Emploi du temps",
    routes: ["/emploi-du-temps", "/agenda"],
    resume: "Votre semaine de cours, avec salle et enseignant, et l’agenda des rendus et évaluations.",
    taches: [
      { titre: "Changer de semaine ou de mois", etapes: ["Utilisez les flèches à côté du titre, ou « Aujourd’hui » pour revenir à la semaine en cours.", "L’onglet « Mois » donne une vue d’ensemble ; cliquez un jour pour voir le détail."] },
      { titre: "Voir le détail d’une séance", etapes: ["Cliquez sur la séance : matière, salle, enseignant, groupes et matériel s’affichent."] },
      { titre: "Mettre mon emploi du temps dans mon agenda", etapes: ["Ouvrez « Abonnement au calendrier (ICS) ».", "Copiez l’adresse et ajoutez-la dans votre agenda (Google Agenda, Outlook, Apple)."] },
      { titre: "Ajouter une note à un jour", etapes: ["Dans l’agenda, ouvrez le jour concerné et écrivez la note : elle n’est visible que par vous."] },
    ],
  },
  {
    id: "cours",
    titre: "Cours",
    routes: ["/cours"],
    resume: "Les supports de cours du semestre, organisés par matière, et la recherche dans tous les contenus.",
    taches: [
      { titre: "Trouver un support", etapes: ["Ouvrez la matière, puis la page du cours.", "Ou tapez un mot dans la recherche du module : les résultats citent la page concernée."] },
      { titre: "Publier un cours (enseignant)", etapes: ["Ouvrez l’espace de votre matière.", "Ajoutez une page, rédigez, puis choisissez la visibilité et la date de publication."] },
    ],
  },
  {
    id: "scolarite",
    titre: "Scolarité",
    routes: ["/scolarite"],
    resume: "Absences, justificatifs, notes, semestres, jurys, examens, stages et documents officiels.",
    taches: [
      { titre: "Justifier une absence (étudiant)", etapes: ["Ouvrez « Mes absences ».", "Choisissez « Déposer un justificatif », sélectionnez l’absence, le motif et joignez la pièce.", "Suivez la décision dans la même page."] },
      { titre: "Faire l’appel (enseignant)", etapes: ["Cliquez sur « Faire l’appel » dans le bandeau de l’accueil ou ouvrez « Appel ».", "Utilisez « Tous présents » ou « Tous absents », puis corrigez les cas particuliers.", "« Enregistrer sans clore » garde la saisie ouverte ; « Clore l’appel » la verrouille."] },
      { titre: "Obtenir une attestation ou un relevé", etapes: ["Ouvrez « Documents ».", "Choisissez le document, puis « Imprimer ou enregistrer en PDF »."] },
      { titre: "Consulter mes notes", etapes: ["Ouvrez « Mes notes » : seules les notes publiées apparaissent.", "La moyenne est marquée « provisoire » tant que toutes les notes ne sont pas publiées."] },
    ],
  },
  {
    id: "materiel",
    titre: "Matériel",
    routes: ["/materiel"],
    resume: "Emprunter du matériel audiovisuel, suivre ses emprunts, et pour le gestionnaire, traiter la file des demandes.",
    taches: [
      { titre: "Emprunter (étudiant)", etapes: ["Ouvrez « Emprunter », choisissez un article.", "Indiquez les dates : la durée maximale de l’article s’applique.", "Envoyez la demande ; le gestionnaire répond par notification."] },
      { titre: "Réserver pour un cours (enseignant)", etapes: ["Ouvrez la séance concernée dans l’emploi du temps.", "Choisissez « Réserver du matériel pour cette séance »."] },
      { titre: "Traiter la file (gestionnaire)", etapes: ["Ouvrez « File des demandes ».", "Validez ou refusez, puis enregistrez les sorties et les retours."] },
    ],
  },
  {
    id: "salles",
    titre: "Salles",
    routes: ["/salles"],
    resume: "Le parc de salles partagé, leur occupation et les réservations.",
    taches: [
      { titre: "Réserver une salle", etapes: ["Ouvrez la fiche de la salle.", "Choisissez un créneau libre, indiquez l’objet et l’effectif.", "Suivez la décision dans « Réservations »."] },
      { titre: "Valider une réservation (gestionnaire)", etapes: ["Ouvrez « Réservations », section « À valider ».", "Acceptez ou refusez avec un motif."] },
    ],
  },
  {
    id: "previsionnel",
    titre: "Prévisionnel",
    routes: ["/previsionnel"],
    resume: "La maquette pédagogique, les heures prévues et les contraintes des enseignants.",
    taches: [{ titre: "Déclarer mes contraintes (enseignant)", etapes: ["Ouvrez « Contraintes ».", "Indiquez vos indisponibilités et leurs motifs, puis transmettez."] }],
  },
  {
    id: "actualites",
    titre: "Actualités",
    routes: ["/actualites"],
    resume: "Les annonces de l’établissement, par catégorie et par mot-clé.",
    taches: [
      { titre: "Ne voir que ce qui m’intéresse", etapes: ["Choisissez une catégorie, ou « Mes sujets ».", "Suivez un mot-clé depuis une annonce : elle apparaîtra dans « Mes sujets »."] },
    ],
  },
  {
    id: "administration",
    titre: "Administration",
    routes: ["/administration"],
    resume: "Modules, comptes, rôles, annonces et accès rapides de l’établissement.",
    taches: [
      { titre: "Publier une annonce", etapes: ["Ouvrez « Annonces », remplissez le formulaire.", "Choisissez le public et, si besoin, les groupes : le nombre de destinataires s’affiche avant l’envoi."] },
    ],
  },
];

/** Guide correspondant au mieux à une route (le préfixe le plus long l'emporte). */
export function guidePour(chemin: string): Guide {
  const propre = chemin.split("?")[0] || "/";
  let meilleur: Guide | null = null;
  let longueur = -1;
  for (const g of GUIDES)
    for (const r of g.routes) {
      const ok = r === "/" ? propre === "/" : propre === r || propre.startsWith(`${r}/`);
      if (ok && r.length > longueur) {
        meilleur = g;
        longueur = r.length;
      }
    }
  return meilleur ?? GUIDES[0]!;
}
