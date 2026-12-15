# Règles du dépôt

- Langue : interface, documentation et messages de commit en français.
- Produit séparé de cal-iut : ne jamais modifier le dépôt cal-iut, seulement s'en inspirer.
- Aucune donnée personnelle réelle (noms, mails d'étudiants ou d'enseignants) dans le code, les données de démonstration, les tests ou les captures. Données fictives uniquement.
- Accessibilité RGAA 4 / WCAG 2.2 AA obligatoire : contraste 4,5:1, navigation clavier complète, focus visible, cibles 24 px (44 px mobile), titres de page uniques, l'état n'est jamais porté par la couleur seule, actions destructrices confirmées.
- Interdits de design (style « généré par IA ») : polices serif, indicateur ouvert/fermé, image qui suit la souris, mosaïques, photos géantes, petits surtitres, lignes de séparation décoratives, barres de couleur sur les cartes, rangées de 3 cartes à icônes, emojis, variantes à moitié finies.
- Principe : une seule application, modules imbriqués et activables par établissement ; accessible, ergonomique, beau.
- Multi-tenant : chaque table métier porte `organizationId` ; aucune requête sans filtre d'organisation.
