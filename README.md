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
├── bandalungwa_infra.csv  # Données infrastructure
├── bandalungwa_social.csv # Données sociales
├── bandalungwa_environnement.csv # Données environnementales
├── index.html             # Ancien dashboard (obsolète)
├── app.js                 # Ancien JavaScript (obsolète)
├── styles.css             # Anciens styles (obsolète)
└── README.md              # Documentation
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

L'application utilise 3 fichiers CSV avec 100 enregistrements chacun :
- **Infrastructure:** Routes, bâtiments, eau, électricité
- **Social:** Chômage, éducation, santé, revenus
- **Environnement:** Déchets, inondations, pollutions

## 🔒 Sécurité

- Authentification obligatoire
- Sessions PHP sécurisées
- Protection contre l'accès direct aux fichiers sensibles
- Validation des données d'entrée

## 📝 Notes

- L'ancien système (`index.html`, `app.js`) est conservé pour référence
- Le nouveau système (`*.php`) remplace complètement l'ancien
- Tous les calculs sont effectués côté serveur en PHP 