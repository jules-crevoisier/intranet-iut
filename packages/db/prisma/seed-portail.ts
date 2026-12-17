/**
 * Données de démonstration du portail : annonces et liens rapides. 100 % FICTIVES (URL en example.org).
 * Utilisé par seed.ts (jeu complet) et par scripts/seed-portail.ts (rejouable seul, sans toucher au reste).
 */
import type { PrismaClient, Role } from '../src/index';

const at = (iso: string) => new Date(iso);

export async function semerPortail(prisma: PrismaClient, organizationId: string): Promise<{ annonces: number; liens: number }> {
  const O = organizationId;
  await prisma.announcement.deleteMany({ where: { organizationId: O } });
  await prisma.quickLink.deleteMany({ where: { organizationId: O } });

  const annonces: {
    title: string; authorLabel: string; pinned: boolean; publishedAt: Date; expiresAt?: Date; body: string; audience?: Role[];
  }[] = [
    {
      title: 'Fermeture de l’IUT pendant les vacances de fin d’année',
      authorLabel: 'Direction',
      pinned: true,
      publishedAt: at('2026-12-10T08:30:00Z'),
      expiresAt: at('2027-01-04T00:00:00Z'),
      body: 'L’IUT fermera ses portes du samedi 19 décembre 2026 au dimanche 3 janvier 2027 inclus. Les bâtiments seront accessibles à nouveau le lundi 4 janvier à 7 h 30.\n\nPendant la fermeture, le service informatique assure une astreinte pour les incidents critiques uniquement : écrire à assistance@example.org. Les demandes de réservation de salles et de prêt de matériel ne seront pas traitées avant la réouverture.\n\nLe personnel est invité à éteindre les postes et à vider les réfrigérateurs des salles de pause avant le départ.',
    },
    {
      title: 'Dates des jurys de fin de semestre',
      authorLabel: 'Direction des études',
      pinned: false,
      publishedAt: at('2026-12-14T09:00:00Z'),
      body: 'Les jurys du semestre 1 se tiendront du mardi 26 au jeudi 28 janvier 2027, après la semaine d’évaluations. Chaque département communiquera l’horaire de son jury à ses enseignants au plus tard le 8 janvier.\n\nLes notes doivent être saisies et publiées en brouillon avant le vendredi 22 janvier à 12 h. Les justificatifs d’absence déposés après cette date ne seront examinés qu’au jury suivant.',
    },
    {
      title: 'Campagne de stages : ouverture des dépôts d’offres',
      authorLabel: 'Relations entreprises',
      pinned: false,
      audience: ['ETUDIANT', 'ENSEIGNANT', 'RESPONSABLE_FORMATION', 'CHEF_DEPARTEMENT'],
      publishedAt: at('2026-12-11T13:15:00Z'),
      body: 'La campagne de stages de deuxième année est ouverte. Les entreprises partenaires peuvent déposer leurs offres sur la plateforme dédiée jusqu’au 31 janvier 2027.\n\nLes étudiants sont invités à mettre à jour leur CV avant le 15 janvier et à prendre rendez-vous avec le service des relations entreprises pour relire leur lettre de motivation. Les permanences ont lieu le mardi et le jeudi de 13 h 30 à 16 h 30, bureau B 112.',
    },
    {
      title: 'Journée portes ouvertes du samedi 6 février',
      authorLabel: 'Communication',
      pinned: false,
      publishedAt: at('2026-12-09T10:00:00Z'),
      body: 'L’IUT ouvre ses portes aux lycéens et à leurs familles le samedi 6 février 2027, de 9 h à 17 h. Chaque département présentera ses formations, ses projets étudiants et ses équipements.\n\nNous cherchons des enseignants et des étudiants volontaires pour tenir les stands et guider les visiteurs. Les inscriptions se font auprès du service communication avant le 15 janvier.',
    },
    {
      title: 'Maintenance de la messagerie le dimanche 20 décembre',
      authorLabel: 'Service informatique',
      pinned: false,
      publishedAt: at('2026-12-15T16:45:00Z'),
      expiresAt: at('2026-12-21T00:00:00Z'),
      body: 'La messagerie universitaire sera indisponible le dimanche 20 décembre 2026 de 6 h à 12 h pour une opération de maintenance. L’envoi et la réception de courriels reprendront automatiquement ensuite.\n\nAucune action n’est requise. Les messages envoyés pendant la coupure seront mis en attente et distribués à la reprise.',
    },
    {
      title: 'Rappel : rendu de la SAÉ du semestre 3',
      authorLabel: 'Scolarité',
      pinned: false,
      audience: ['ETUDIANT', 'ENSEIGNANT', 'RESPONSABLE_FORMATION'],
      publishedAt: at('2026-12-16T07:30:00Z'),
      body: 'Le rendu de la situation d’apprentissage et d’évaluation du semestre 3 est fixé au vendredi 18 décembre 2026 à 18 h, sur la plateforme pédagogique. Aucun dépôt tardif ne sera accepté sans justificatif.\n\nPensez à vérifier que votre archive s’ouvre correctement et que le portfolio est complet. En cas de difficulté technique, contactez la scolarité avant l’échéance.',
    },
  ];
  /** Catégorie et mots-clés de chaque annonce de démonstration. */
  const THEMES: Record<string, { category: string; tags: string[] }> = {
    'Rappel : rendu de la SAÉ du semestre 3': { category: 'PEDAGOGIE', tags: ['sae', 'rendus'] },
    'Maintenance de la messagerie le dimanche 20 décembre': { category: 'ADMINISTRATIF', tags: ['informatique'] },
    'Dates des jurys de fin de semestre': { category: 'PEDAGOGIE', tags: ['jury', 'examens'] },
    'Campagne de stages : ouverture des dépôts d’offres': { category: 'VIE_ETUDIANTE', tags: ['stage', 'entreprises'] },
    'Fermeture de l’IUT pendant les vacances de fin d’année': { category: 'URGENT', tags: ['fermeture'] },
    'Journée portes ouvertes du samedi 6 février': { category: 'EVENEMENT', tags: ['portes-ouvertes', 'communication'] },
  };
  await prisma.announcement.createMany({
    data: annonces.map((a) => ({ organizationId: O, ...a, audience: a.audience ?? [], ...(THEMES[a.title] ?? { category: 'GENERAL', tags: [] }) })),
  });

  const liens = [
    { label: 'Messagerie universitaire', url: 'https://mail.example.org', description: 'Courriel et agenda' },
    { label: 'Moodle', url: 'https://moodle.example.org', description: 'Cours, ressources et rendus' },
    { label: 'Bibliothèque universitaire', url: 'https://bibliotheque.example.org', description: 'Catalogue et ressources en ligne' },
    { label: 'Inscriptions et dossier étudiant', url: 'https://apogee.example.org', description: 'Inscription administrative, certificats' },
    { label: 'Offres de stage et d’alternance', url: 'https://stages.example.org', description: 'Offres déposées par les entreprises' },
    { label: 'Service informatique', url: 'https://assistance.example.org', description: 'Ouvrir une demande d’assistance' },
    { label: 'Restauration CROUS', url: 'https://restauration.example.org', description: 'Menus et horaires des restaurants' },
    { label: 'Annuaire', url: 'https://annuaire.example.org', description: 'Coordonnées des services et des personnels' },
  ];
  await prisma.quickLink.createMany({ data: liens.map((l, i) => ({ organizationId: O, audience: [], position: i, ...l })) });

  return { annonces: annonces.length, liens: liens.length };
}
