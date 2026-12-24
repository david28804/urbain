# Urban Data Dashboard - Kinshasa (Kimbanseke)

Tableau de bord des données urbaines de la commune de Kimbanseke :
infrastructure, social et environnement, calculés à partir de fichiers CSV.

L'application est **100 % HTML / JavaScript** : aucun serveur, aucun PHP, aucune installation.

## 🚀 Lancer l'application

Double-cliquez sur `index.html` : elle s'ouvre dans le navigateur.

Identifiants de démonstration : **admin** / **123456789**

## 📁 Fichiers

```
urbain/
├── index.html                    # Page unique : connexion + dashboard
├── app.js                        # Logique : lecture CSV, calculs, import, décisions
├── styles.css                    # Styles complémentaires à Tailwind
├── data.js                       # Données d'origine (GÉNÉRÉ depuis les CSV)
├── kimbanseke_infra.csv          # Données infrastructure
├── kimbanseke_social.csv         # Données sociales
├── kimbanseke_environnement.csv  # Données environnementales
└── outils/generer-donnees.js     # Régénère data.js à partir des CSV
```

### Modifier les données d'origine

Les navigateurs interdisent à une page ouverte par double-clic de lire les
fichiers voisins. Les CSV sont donc intégrés dans `data.js`. Après avoir
modifié un CSV, régénérez-le :

```
node outils/generer-donnees.js
```

## 📊 Fonctionnement

- **Vue d'ensemble** : moyennes de chaque indicateur, en %.
- **État des fichiers** : nombre d'enregistrements, taille, date d'import et
  communes présentes. Un avertissement s'affiche si le fichier ne concerne pas
  que Kimbanseke.
- **Décisions** : un verdict coloré par indicateur. Les seuils sont définis
  dans `DECISIONS`, en haut de `app.js`.
- **Import** : choisir un secteur et un CSV dans la barre latérale. Le fichier
  importé est enregistré **dans ce navigateur uniquement** et remplace les
  données d'origine du secteur. « Revenir aux données d'origine » efface les
  imports.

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
