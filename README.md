# Urban Data Dashboard - Kinshasa

## 🚀 Point d'Entrée de l'Application

**Le point d'entrée principal est : `index.php`**

### 📁 Architecture des Fichiers

```
urbain/
├── index.php              # Point d'entrée principal (redirection)
├── login.php              # Page de connexion
├── dashboard.php          # Dashboard principal (protégé)
├── logout.php             # Déconnexion
├── kimbanseke_infra.csv          # Données infrastructure
├── kimbanseke_social.csv         # Données sociales
├── kimbanseke_environnement.csv  # Données environnementales
└── README.md                     # Documentation
```

## 🔐 Système d'Authentification

### Identifiants de Test
- **Username:** admin
- **Password:** 123456789

### Flux d'Utilisation
1. Accéder à `index.php` (point d'entrée)
2. Redirection automatique vers `login.php`
3. Saisir les identifiants
4. Accès au `dashboard.php` (protégé)
5. Déconnexion via `logout.php`

## 📊 Fonctionnalités

### Dashboard Principal
- **Vue d'ensemble** avec métriques calculées
- **Analyse Infrastructure** avec graphiques et solutions
- **Analyse Sociale** avec indicateurs et recommandations
- **Analyse Environnementale** avec problèmes identifiés
- **Plan d'Action Global** avec priorités

### Calculs Automatiques
- Moyennes calculées depuis les fichiers CSV
- Seuils d'alerte automatiques
- Solutions proposées dynamiquement

## 🛠️ Technologies Utilisées

- **Backend:** PHP 7.4+
- **Frontend:** HTML5, CSS3, JavaScript
- **Framework CSS:** Tailwind CSS
- **Graphiques:** Chart.js
- **Icônes:** FontAwesome
- **Sécurité:** Sessions PHP

## 🚀 Installation et Utilisation

1. **Cloner/Downloader** le projet
2. **Configurer** un serveur web (Apache/Nginx) avec PHP
3. **Placer** les fichiers dans le répertoire web
4. **Accéder** à `http://votre-domaine/index.php`
5. **Se connecter** avec admin/123456789

## 📈 Données

L'application lit 3 fichiers CSV (séparateur `,` ou `;`). Les moyennes sont
recalculées à chaque chargement du dashboard. Un import est refusé s'il manque
une colonne attendue. Les noms de colonnes ne tiennent compte ni des majuscules
ni des accents.

| Secteur | Colonnes attendues | Valeurs acceptées |
|---|---|---|
| Infrastructure | `Routes` (ou `etat_route`), `Bâtiments` (ou `etat_batiment`), `Eau`, `Électricité` | nombre en %, `0`/`1`, `bon`/`mauvais`, `accessible`/`non accessible` |
| Social | `taux_chomage`, `acces_education`, `acces_sante` | nombre en % |
| Environnement | `zone_inondable`, `pollution_sonore`, `pollution_visuelle` | `true`/`false` |

Une colonne qui ne contient que des 0/1 (ou oui/non) est affichée en % de « oui ».
`Bâtiments` est lu comme un % de bâtiments vétustes ; l'ancien format
`etat_batiment` (bon/mauvais) est inversé pour donner la même chose.

Les seuils des cartes « Décisions » sont définis dans `DECISIONS`, en haut de
`dashboard.php`.

## 🔒 Sécurité

- Authentification obligatoire
- Sessions PHP sécurisées
- Protection contre l'accès direct aux fichiers sensibles
- Validation des données d'entrée

## 📝 Notes

- Tous les calculs sont effectués côté serveur en PHP