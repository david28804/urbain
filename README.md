# Urban Data Dashboard - Kinshasa

Tableau de bord des données urbaines d'une commune de Kinshasa (Kimbanseke par
défaut) : infrastructure, social et environnement, calculés à partir de fichiers CSV.

L'application est **100 % HTML / JavaScript** : aucun serveur, aucun PHP, aucune installation.

## 🚀 Lancer l'application

Double-cliquez sur `index.html` : elle s'ouvre dans le navigateur.

Identifiants de démonstration : **admin** / **123456789**

## 📁 Fichiers

```
urbain/
├── index.html      # Page unique : connexion + dashboard
├── app.js          # Logique : lecture CSV, calculs, import, décisions
├── styles.css      # Styles complémentaires à Tailwind
├── logo.svg        # Icône de l'onglet du navigateur
├── apple-touch-icon.png  # Icône d'écran d'accueil (iPhone)
└── exemples/       # CSV de TEST (non chargés automatiquement)
```

## 📊 Fonctionnement

**L'application démarre vide.** Aucune donnée n'est chargée d'office : chaque
indicateur affiche « — » tant que les données réellement collectées pour le
secteur n'ont pas été importées.

L'application traite **uniquement les données de la commune choisie** dans le
menu « Commune » (les 24 communes de Kinshasa, Kimbanseke par défaut ; le choix
est mémorisé). Chaque commune a ses propres données importées et son propre
historique : changer de commune ne mélange rien. Dans chaque CSV, seules les
lignes dont la colonne `commune` correspond à la commune choisie sont prises en
compte ; les autres sont ignorées et listées dans « Sources de données ». La
comparaison ne tient pas compte des majuscules, des accents ni des espaces.
Un fichier importé sans aucune ligne de la commune choisie est refusé ; le
message indique alors les communes que le fichier contient.

- **Import** : choisir un secteur et un CSV dans la barre latérale. Le fichier
  est enregistré **dans ce navigateur uniquement** et remplace les données
  précédentes du secteur pour la commune choisie. « Effacer les données
  importées » (deux clics) remet à vide la commune choisie.

L'application a **trois pages**, accessibles depuis le menu (chacune a sa
propre adresse : `#ensemble`, `#decisions`, `#historique`) :

- **Vue d'ensemble** (`#ensemble`) : moyennes de chaque indicateur, en %, un
  résumé des décisions et les sources de données.
- **Décisions** (`#decisions`) : un verdict coloré par indicateur. Le menu
  affiche le nombre d'alertes. Les seuils sont définis dans `DECISIONS`, en
  haut de `app.js`.
- **Historique des analyses** (`#historique`) : chaque import réussi enregistre ses résultats
  (date, commune, fichier, lignes retenues, valeur de chaque indicateur). Un onglet
  par secteur affiche les analyses de la plus récente à la plus ancienne, avec
  l'évolution depuis la précédente : en vert si c'est une amélioration (ex.
  chômage en baisse), en rouge sinon. Une analyse se supprime en deux clics.
  « Effacer les données importées » ne touche pas à l'historique.
- **Sources de données** : fichier importé, lignes de la commune retenues, lignes
  d'autres communes ignorées, taille et date d'import.

Les fichiers du dossier `exemples/` servent seulement à essayer l'import :
`kimbanseke_infra.csv` contient quelques lignes Kimbanseke ; les fichiers
social et environnement contiennent des données de Bandalungwa (choisir cette
commune pour les essayer).

### Format des CSV

Séparateur `,` ou `;`. Les noms de colonnes ne tiennent compte ni des
majuscules ni des accents. Un import est refusé s'il manque une colonne.

| Secteur | Colonnes attendues | Valeurs acceptées |
|---|---|---|
| Infrastructure | `Routes` (ou `etat_route`), `Bâtiments` (ou `etat_batiment`), `Eau`, `Électricité` | nombre en %, `0`/`1`, `bon`/`mauvais`, `accessible`/`non accessible` |
| Social | `taux_chomage`, `acces_education`, `acces_sante` | nombre en % |
| Environnement | `zone_inondable`, `pollution_sonore`, `pollution_visuelle` | `true`/`false` |

Une colonne qui ne contient que des 0/1 (ou oui/non) est affichée en % de « oui ».
`Bâtiments` est lu comme un % de bâtiments vétustes ; l'ancien format
`etat_batiment` (bon/mauvais) est inversé pour donner la même chose.

## 🔒 Limites

- **La connexion n'est pas une vraie protection.** Sans serveur, le mot de
  passe est écrit dans `app.js`, donc lisible par quiconque ouvre la page. Elle
  sert seulement à la démonstration.
- Les imports ne sont pas partagés entre utilisateurs ou appareils. Il faudrait
  un serveur ou une base de données pour cela.

## 🛠️ Technologies

HTML5, JavaScript (sans framework), Tailwind CSS 2 et FontAwesome via CDN.
L'ancienne version PHP reste disponible dans l'historique Git.
