// Régénère data.js à partir des fichiers CSV du dossier du projet.
// À lancer après avoir modifié un CSV :   node outils/generer-donnees.js
//
// Pourquoi : quand on ouvre index.html par double-clic (file://), le navigateur
// interdit de lire les CSV voisins. Les données d'origine sont donc intégrées
// dans data.js, chargé comme un script normal.
const fs = require('fs');
const path = require('path');

const racine = path.join(__dirname, '..');
const fichiers = {
    infrastructure: 'kimbanseke_infra.csv',
    social: 'kimbanseke_social.csv',
    environnement: 'kimbanseke_environnement.csv',
};

const donnees = {};
for (const [secteur, nom] of Object.entries(fichiers)) {
    const chemin = path.join(racine, nom);
    if (fs.existsSync(chemin)) {
        donnees[secteur] = fs.readFileSync(chemin, 'utf8').replace(/^\uFEFF/, '');
    } else {
        console.warn(`Fichier absent, secteur ignoré : ${nom}`);
    }
}

const contenu = '// Fichier généré par outils/generer-donnees.js - ne pas modifier à la main.\n'
    + 'window.DONNEES_PAR_DEFAUT = ' + JSON.stringify(donnees, null, 2) + ';\n';
fs.writeFileSync(path.join(racine, 'data.js'), contenu, 'utf8');
console.log(`data.js régénéré (${Object.keys(donnees).join(', ')}).`);
