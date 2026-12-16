# Design system de Nexus

Relevé au pixel sur 16 écrans de référence (logiciel RH « Workable », version web 2026, captures Mobbin en 1920 px, échelle 1,333 ramenée à un écran de 1440 px). On reprend sa direction artistique, ses mesures et ses composants. On ne reprend ni son logo, ni son nom, ni ses textes.

Les valeurs vivent dans `apps/web/src/app/globals.css` (jetons) et `apps/web/src/ui/` (composants).

## Couleurs

| Jeton | Valeur | Rôle |
|---|---|---|
| `--canvas` | `#f5f4f0` | Fond de page, beige chaud |
| `--surface` | `#ffffff` | Cartes, barre du haut, bandeau d'en-tête |
| `--surface-muted` | `#fcf8f5` | En-têtes de section crème dans les cartes et formulaires |
| `--surface-hover` | `#f5f4f0` | Élément de menu actif, onglet en colonne actif, survol |
| `--chip` | `#edece8` | Puces de filtre, étiquettes grises |
| `--tab-dark` | `#393a3f` | Onglet sélectionné plein (texte blanc) |
| `--border` | `#ececea` | Bordures de cartes, séparateurs, bas de barre |
| `--border-input` | `#949494` | Bord des champs (la référence a `#d7d7d7`, relevé à 3:1 pour le RGAA) |
| `--fg` | `#222222` | Texte |
| `--fg-muted` | `#5c5b59` | Texte secondaire, aide |
| `--fg-subtle` | `#707070` | Onglets inactifs, méta (la référence a `#888`, relevé à 4,5:1) |
| `--accent` | `#00665a` | Bouton principal, liens, vert sarcelle |
| `--accent-soft` / `-fg` | `#d2f2dd` / `#054b33` | Pastille « suivi », succès |
| `--warning-soft` / `-fg` | `#fff4d6` / `#6b4700` | Bandeau d'avertissement jaune pâle |
| Jaune vif | `#fedb73` / `#2f2f09` | État publié (bouton d'état) |
| Avatars | `#ffd2cf` saumon, `#cff7df` menthe | Initiales en texte `#222` |

Fond flouté : sur toutes les pages, comme l'accueil de la référence, taches lavande `#d3d7ee` en haut à gauche, menthe `#d2e7e2` à gauche, crème `#fcf7ee` à droite, floutées à 24 px. La barre du haut est transparente et posée dessus.

## Typographie

- Police de la référence : Proxima Nova (payante). Remplaçante libre : **Figtree** (Google Fonts), mêmes proportions géométriques. Graisses 400, 500, 600.
- Corps 14 px / 1,5. Aide et méta 13 px.
- Menu principal 15 px, graisse 400, actif signalé par un fond et non par la graisse.
- Titre de page 30 px, graisse 400. Titre de fenêtre 22 px, graisse 500. Titre de carte 17 px, graisse 500.
- Libellé de champ 14 px, graisse 600, astérisque rouge **avant** le libellé.

## Rayons et espacements

- Rayons : 4 px (onglets pleins), 6 px (boutons, champs, menus), 12 px (fenêtres), 16 px (cartes, tableaux, barre de navigation du module), plein (pastilles, avatars).
- Cartes : marge intérieure 24 px, écart 24 px, bordure 1 px `--border`, aucune ombre.
- Barre du haut : 60 px, transparente sur le fond flouté, logo dans un carré blanc.
- Contenu : largeur 1280 px pour les pages intérieures, 1440 px pour l'accueil, marges latérales 24 px.

## Composants

- **Barre du haut** : marque, menu en texte (éléments de 38 px, rayon 6, actif sur fond `#f5f4f0`, filets verticaux entre groupes), puis icônes seules de 20 px (recherche, agenda, notifications, aide) et avatar rond de 28 px.
- **En-tête de page** : posé sur le fond, sans bandeau, comme le « Bonjour » de l'accueil ; fil d'Ariane, titre 30 px, sous-titre 14 px, actions à droite.
- **Navigation du module** : carte blanche arrondie sous le titre, entrées en texte, l'entrée courante en onglet plein gris foncé.
- **Boutons** (42 px, rayon 6, 14 px graisse 600) : principal sarcelle plein ; secondaire blanc bordé `#a8a8a8` ; discret en texte seul (« Annuler »).
- **Champs** (42 px, rayon 6, texte 14 px) ; aide en dessous 13 px grise.
- **Onglets** : pleins (sélection fond `#393a3f`, texte blanc, rayon 4, 34 px) ; onglets soulignés pour les sous-vues ; onglets en colonnes dans le bandeau.
- **Fenêtre** : rayon 8, en-tête séparé par un filet (titre 22 px), pied séparé par un filet, boutons alignés à droite, voile gris foncé `rgb(44 43 48 / 0.82)`.
- **Pastilles d'état** : rondes, 13 px graisse 500, toujours une icône en plus de la couleur.
- **Carte d'agenda** (accueil) : heure de début en gras, heure de fin en gris, filet vertical teinté par type de séance, type et salle en gris, intitulé.
- **Tâches** (accueil) : boîtes bordées rayon 6, marge 16 × 20 px, titre 500, sous-titre gris, échéance à droite.

## Écarts assumés avec la référence

- Contrastes relevés pour le RGAA 4 : bord des champs et textes gris.
- Pas de compteur sur l'icône des notifications tant que le module n'existe pas.
- Pas de petits surtitres en capitales ailleurs que là où la référence en met.

## États d'interaction

| Composant | Survol | Appui | Sélection / courant | Focus clavier | Désactivé |
|---|---|---|---|---|---|
| Bouton principal | `#00544a` | `#00463e` | — | anneau 2 px sarcelle, décalé de 2 px | opacité 50 %, curseur interdit |
| Bouton secondaire | fond `#f5f4f0`, bord `#707070` | fond `#edece8` | — | idem | idem |
| Bouton discret, icône | fond `#edece8` à 70 % | fond `#edece8` | — | idem | idem |
| Champ | bord `#707070` | — | bord sarcelle quand actif | anneau sarcelle | opacité 60 % |
| Case, bouton radio | bord `#222` | — | fond ou point sarcelle | anneau sur la case | opacité 60 % |
| Menu principal | fond blanc à 70 % | fond blanc | fond blanc, graisse 500, `aria-current` | anneau | — |
| Onglets, navigation du module | fond `#edece8` à 70 % | fond `#edece8` | fond `#393a3f`, texte blanc | anneau | — |
| Ligne de tableau | fond `#fcf8f5` | fond `#f5f4f0` | fond vert pâle | anneau intérieur | — |
| Option de liste | fond `#f5f4f0` | — | coche sarcelle, graisse 500 | anneau intérieur | — |

Tout ce qui se clique a le curseur main. L'état n'est jamais porté par la couleur seule : graisse, coche, `aria-current` ou icône l'accompagnent.
