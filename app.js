// Urban Data Dashboard - tout s'exécute dans le navigateur, sans serveur.
(function () {
    'use strict';

    // -----------------------------------------------------------------------
    // Configuration
    // -----------------------------------------------------------------------

    const COMMUNE = 'Kimbanseke';

    // Compte de démonstration. ATTENTION : dans une application 100 % navigateur,
    // ces identifiants sont lisibles par tous ceux qui ouvrent la page. Ce n'est pas
    // une vraie protection ; il faudrait un serveur pour cela.
    const COMPTE = { username: 'admin', password: '123456789' };

    const SECTEURS = {
        infrastructure: { label: 'Infrastructure', icon: 'fa-road',  color: 'text-blue-600',   fichier: 'kimbanseke_infra.csv' },
        social:         { label: 'Social',         icon: 'fa-users', color: 'text-green-600',  fichier: 'kimbanseke_social.csv' },
        environnement:  { label: 'Environnement',  icon: 'fa-leaf',  color: 'text-orange-600', fichier: 'kimbanseke_environnement.csv' },
    };

    // Indicateurs par secteur.
    // colonnes : noms acceptés (normalisés : minuscules, sans accents) -> true si la
    // valeur doit être inversée (100 - x). L'ancien format "etat_batiment" (bon/mauvais)
    // donne la part de bâtiments en BON état : on l'inverse pour obtenir les vétustes.
    const INDICATEURS = {
        infrastructure: {
            routes:             { label: 'Routes bonnes',      colonnes: { etat_route: false, routes: false } },
            batiments_vetustes: { label: 'Bâtiments vétustes', colonnes: { batiments_vetustes: false, batiments: false, etat_batiment: true } },
            eau:                { label: 'Accès eau',          colonnes: { eau: false } },
            electricite:        { label: 'Accès électricité',  colonnes: { electricite: false } },
        },
        social: {
            taux_chomage:    { label: 'Chômage',   colonnes: { taux_chomage: false, chomage: false } },
            acces_education: { label: 'Éducation', colonnes: { acces_education: false, education: false } },
            acces_sante:     { label: 'Santé',     colonnes: { acces_sante: false, sante: false } },
        },
        environnement: {
            zone_inondable:     { label: 'Zones inondables',   colonnes: { zone_inondable: false } },
            pollution_sonore:   { label: 'Pollution sonore',   colonnes: { pollution_sonore: false } },
            pollution_visuelle: { label: 'Pollution visuelle', colonnes: { pollution_visuelle: false } },
        },
    };

    // Cartes de décision. Seuils en % :
    //  plusEstMieux = true  : >= bon -> niveau 0, >= moyen -> niveau 1, sinon niveau 2
    //  plusEstMieux = false : <  bon -> niveau 0, <  moyen -> niveau 1, sinon niveau 2
    // libelles = [niveau 0 (bon), niveau 1 (moyen), niveau 2 (mauvais)]
    const DECISIONS = [
        { secteur: 'infrastructure', indicateur: 'routes',             titre: 'Infrastructure (Routes)',
          plusEstMieux: true,  bon: 70, moyen: 50, libelles: ['Bon', 'Moyen', 'Mauvais'] },
        { secteur: 'social',         indicateur: 'taux_chomage',       titre: 'Social (Taux de chômage)',
          plusEstMieux: false, bon: 50, moyen: 70, libelles: ['Peu de chômeurs', 'Chômage modéré', 'Chômage élevé'] },
        { secteur: 'environnement',  indicateur: 'zone_inondable',     titre: 'Environnement (Zone inondable)',
          plusEstMieux: false, bon: 50, moyen: 70, libelles: ["Faible risque d'inondation", 'Risque modéré', 'Risque élevé'] },
        { secteur: 'infrastructure', indicateur: 'batiments_vetustes', titre: 'Infrastructure (Bâtiments vétustes)',
          plusEstMieux: false, bon: 50, moyen: 70, libelles: ['Bon', 'Moyen', 'Mauvais'] },
        { secteur: 'social',         indicateur: 'acces_sante',        titre: 'Social (Accès à la santé)',
          plusEstMieux: true,  bon: 70, moyen: 50, libelles: ['Bon accès', 'Accès moyen', 'Accès insuffisant'] },
        { secteur: 'environnement',  indicateur: 'pollution_sonore',   titre: 'Environnement (Pollution sonore)',
          plusEstMieux: false, bon: 50, moyen: 70, libelles: ['Faible', 'Modérée', 'Élevée'] },
    ];

    const TAILLE_MAX = 5 * 1024 * 1024;
    const CLE_SESSION = 'urbain.utilisateur';
    const CLE_IMPORT = 'urbain.import.'; // + secteur

    // -----------------------------------------------------------------------
    // Stockage (peut être indisponible : on continue sans)
    // -----------------------------------------------------------------------

    function lire(stockage, cle) {
        try { return window[stockage].getItem(cle); } catch (e) { return null; }
    }
    function ecrire(stockage, cle, valeur) {
        try { window[stockage].setItem(cle, valeur); return true; } catch (e) { return false; }
    }
    function effacer(stockage, cle) {
        try { window[stockage].removeItem(cle); } catch (e) { /* rien */ }
    }

    // -----------------------------------------------------------------------
    // Lecture des CSV
    // -----------------------------------------------------------------------

    // "Bâtiments " -> "batiments", "Électricité" -> "electricite"
    function normaliser(texte) {
        return String(texte)
            .replace(/^\uFEFF/, '')
            .trim()
            .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '_')
            .replace(/^_+|_+$/g, '');
    }

    // Découpe un texte CSV en lignes de cellules (gère les guillemets).
    function decouperCsv(texte, separateur) {
        const lignes = [];
        let ligne = [], cellule = '', entreGuillemets = false;
        for (let i = 0; i < texte.length; i++) {
            const c = texte[i];
            if (entreGuillemets) {
                if (c === '"' && texte[i + 1] === '"') { cellule += '"'; i++; }
                else if (c === '"') { entreGuillemets = false; }
                else { cellule += c; }
            } else if (c === '"') {
                entreGuillemets = true;
            } else if (c === separateur) {
                ligne.push(cellule); cellule = '';
            } else if (c === '\n' || c === '\r') {
                if (c === '\r' && texte[i + 1] === '\n') i++;
                ligne.push(cellule); lignes.push(ligne);
                ligne = []; cellule = '';
            } else {
                cellule += c;
            }
        }
        if (cellule !== '' || ligne.length) { ligne.push(cellule); lignes.push(ligne); }
        return lignes;
    }

    // Renvoie { entetes: [...], lignes: [{colonne: valeur}, ...] } ou null.
    function lireCsv(texte) {
        if (!texte || !texte.trim()) return null;
        const premiereLigne = texte.split(/\r?\n/, 1)[0];
        const separateur = (premiereLigne.split(';').length > premiereLigne.split(',').length) ? ';' : ',';
        const brut = decouperCsv(texte, separateur);
        const entetes = brut.shift().map(normaliser);
        const lignes = brut
            .filter(l => !(l.length === 1 && l[0].trim() === ''))
            .map(l => {
                const objet = {};
                entetes.forEach((cle, i) => { objet[cle] = (l[i] || '').trim(); });
                return objet;
            });
        return { entetes, lignes };
    }

    // Cellule -> nombre (1/0 pour oui/non), ou null si illisible.
    function enNombre(valeur) {
        const v = String(valeur).trim().toLowerCase();
        if (v === '') return null;
        const n = v.replace(/%$/, '').replace(',', '.');
        if (n !== '' && !isNaN(n)) return parseFloat(n);
        if (['true', 'oui', 'vrai', 'bon', 'accessible'].includes(v)) return 1;
        if (['false', 'non', 'faux', 'mauvais', 'non accessible'].includes(v)) return 0;
        return null;
    }

    // Moyenne d'une colonne en % (0-100). Une colonne de 0/1 est vue comme oui/non.
    function pourcentageColonne(csv, colonnes) {
        for (const [colonne, inverser] of Object.entries(colonnes)) {
            if (!csv.entetes.includes(colonne)) continue;
            const valeurs = csv.lignes.map(l => enNombre(l[colonne])).filter(v => v !== null);
            if (!valeurs.length) return null;
            const binaire = valeurs.every(v => v === 0 || v === 1);
            const pct = valeurs.reduce((a, b) => a + b, 0) / valeurs.length * (binaire ? 100 : 1);
            return inverser ? 100 - pct : pct;
        }
        return null;
    }

    function calculerSecteur(secteur, csv) {
        const resultat = {};
        for (const [cle, ind] of Object.entries(INDICATEURS[secteur])) {
            resultat[cle] = csv ? pourcentageColonne(csv, ind.colonnes) : null;
        }
        return resultat;
    }

    function colonnesManquantes(secteur, csv) {
        return Object.values(INDICATEURS[secteur])
            .filter(ind => !Object.keys(ind.colonnes).some(c => csv.entetes.includes(c)))
            .map(ind => Object.keys(ind.colonnes)[0]);
    }

    // -----------------------------------------------------------------------
    // Données : import enregistré dans ce navigateur, sinon données d'origine
    // -----------------------------------------------------------------------

    function sourceSecteur(secteur) {
        const enregistre = lire('localStorage', CLE_IMPORT + secteur);
        if (enregistre) {
            try { return JSON.parse(enregistre); } catch (e) { effacer('localStorage', CLE_IMPORT + secteur); }
        }
        const texte = (window.DONNEES_PAR_DEFAUT || {})[secteur];
        return texte ? { texte, nom: SECTEURS[secteur].fichier, date: null } : null;
    }

    // -----------------------------------------------------------------------
    // Affichage
    // -----------------------------------------------------------------------

    const $ = id => document.getElementById(id);

    function echapper(texte) {
        return String(texte).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    }

    function formaterPct(valeur) {
        return valeur === null ? '—' : (Math.round(valeur * 10) / 10).toLocaleString('fr-FR') + ' %';
    }

    function formaterDate(date) {
        return date.toLocaleDateString('fr-FR') + ' ' + date.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
    }

    function evaluer(decision, valeur) {
        if (valeur === null) return ['bg-gray-100 text-gray-600', 'Données manquantes'];
        const niveau = decision.plusEstMieux
            ? (valeur >= decision.bon ? 0 : valeur >= decision.moyen ? 1 : 2)
            : (valeur < decision.bon ? 0 : valeur < decision.moyen ? 1 : 2);
        const classes = ['bg-green-100 text-green-800', 'bg-yellow-100 text-yellow-800', 'bg-red-100 text-red-800'];
        return [classes[niveau], decision.libelles[niveau]];
    }

    function ligneInfo(libelle, valeur) {
        return `<div class="flex justify-between gap-4"><span>${libelle} :</span><span class="font-semibold text-right">${valeur}</span></div>`;
    }

    function afficherMessage(texte, type) {
        const boite = $('message');
        const succes = type === 'succes';
        boite.className = 'mx-8 mt-6 p-4 rounded-lg ' + (succes
            ? 'bg-green-100 border border-green-400 text-green-700'
            : 'bg-red-100 border border-red-400 text-red-700');
        boite.innerHTML = `<i class="fas ${succes ? 'fa-check-circle' : 'fa-exclamation-triangle'} mr-2"></i>${echapper(texte)}`;
    }

    function rendre() {
        const moyennes = {}, infos = {};
        for (const secteur of Object.keys(SECTEURS)) {
            const source = sourceSecteur(secteur);
            const csv = source ? lireCsv(source.texte) : null;
            moyennes[secteur] = calculerSecteur(secteur, csv);
            infos[secteur] = csv ? {
                nom: source.nom,
                lignes: csv.lignes.length,
                taille: new Blob([source.texte]).size,
                date: source.date ? formaterDate(new Date(source.date)) : "Données d'origine",
                communes: [...new Set(csv.lignes.map(l => l.commune).filter(Boolean))],
            } : null;
        }

        // Cartes de métriques
        $('cartes-metriques').innerHTML = Object.entries(SECTEURS).map(([secteur, s]) => `
            <div class="metric-card rounded-xl p-6 card-hover">
                <div class="flex items-center justify-between mb-4">
                    <h3 class="text-lg font-semibold text-gray-800">${s.label}</h3>
                    <i class="fas ${s.icon} ${s.color} text-2xl"></i>
                </div>
                <div class="space-y-3">
                    ${Object.entries(INDICATEURS[secteur]).map(([cle, ind]) => `
                        <div class="flex justify-between">
                            <span class="text-gray-600">${ind.label} :</span>
                            <span class="font-semibold">${formaterPct(moyennes[secteur][cle])}</span>
                        </div>`).join('')}
                </div>
            </div>`).join('');

        // État des fichiers
        $('cartes-fichiers').innerHTML = Object.entries(SECTEURS).map(([secteur, s]) => {
            const info = infos[secteur];
            let corps;
            if (!info) {
                corps = `<p class="text-gray-500 text-sm">Aucun fichier CSV trouvé (${s.fichier})</p>`;
            } else {
                const communes = info.communes.slice(0, 4).map(echapper).join(', ')
                    + (info.communes.length > 4 ? ' +' + (info.communes.length - 4) : '');
                const autresCommunes = info.communes.length && (info.communes.length > 1 || info.communes[0] !== COMMUNE);
                corps = `<div class="space-y-2 text-sm text-gray-600">
                    ${ligneInfo('Fichier', echapper(info.nom))}
                    ${ligneInfo('Enregistrements', info.lignes)}
                    ${ligneInfo('Taille', (Math.round(info.taille / 102.4) / 10).toLocaleString('fr-FR') + ' KB')}
                    ${ligneInfo('Importé', echapper(info.date))}
                    ${info.communes.length ? ligneInfo('Communes', communes) : ''}
                    ${autresCommunes ? `<p class="text-xs text-yellow-700 bg-yellow-50 rounded p-2 mt-2">
                        <i class="fas fa-exclamation-triangle mr-1"></i>
                        Ce fichier ne contient pas uniquement des données de ${COMMUNE}.</p>` : ''}
                </div>`;
            }
            return `<div class="bg-white rounded-xl shadow-lg p-6">
                <div class="flex items-center justify-between mb-4">
                    <h3 class="text-lg font-semibold text-gray-800"><i class="fas ${s.icon} ${s.color} mr-2"></i>${s.label}</h3>
                    <span class="px-3 py-1 rounded-full text-xs font-semibold ${info ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}">
                        ${info ? 'Disponible' : 'Manquant'}</span>
                </div>
                ${corps}
            </div>`;
        }).join('');

        // Décisions
        $('cartes-decisions').innerHTML = DECISIONS.map(d => {
            const s = SECTEURS[d.secteur];
            const valeur = moyennes[d.secteur][d.indicateur];
            const [classe, libelle] = evaluer(d, valeur);
            return `<div class="bg-white rounded-xl shadow-lg p-6">
                <div class="flex items-center justify-between gap-2">
                    <h3 class="text-lg font-semibold text-gray-800"><i class="fas ${s.icon} ${s.color} mr-2"></i>${d.titre}</h3>
                    <span class="px-3 py-1 rounded-full text-xs font-semibold text-center ${classe}">${libelle}</span>
                </div>
                <p class="text-sm text-gray-500 mt-3">Valeur moyenne : <span class="font-semibold">${formaterPct(valeur)}</span></p>
            </div>`;
        }).join('');
    }

    // -----------------------------------------------------------------------
    // Écrans et événements
    // -----------------------------------------------------------------------

    function montrer(utilisateur) {
        $('ecran-login').classList.toggle('hidden', !!utilisateur);
        $('ecran-dashboard').classList.toggle('hidden', !utilisateur);
        if (utilisateur) {
            $('nom-utilisateur').textContent = utilisateur;
            $('nom-utilisateur-2').textContent = utilisateur;
            $('date-du-jour').textContent = formaterDate(new Date());
            rendre();
        }
    }

    document.querySelectorAll('.nom-commune').forEach(el => { el.textContent = COMMUNE; });
    $('secteur').insertAdjacentHTML('beforeend',
        Object.entries(SECTEURS).map(([cle, s]) => `<option value="${cle}">${s.label}</option>`).join(''));

    $('form-login').addEventListener('submit', e => {
        e.preventDefault();
        const utilisateur = $('username').value.trim();
        if (utilisateur === COMPTE.username && $('password').value === COMPTE.password) {
            $('login-erreur').classList.add('hidden');
            $('password').value = '';
            ecrire('sessionStorage', CLE_SESSION, utilisateur);
            montrer(utilisateur);
        } else {
            $('login-erreur').classList.remove('hidden');
        }
    });

    $('btn-logout').addEventListener('click', () => {
        effacer('sessionStorage', CLE_SESSION);
        $('message').className = 'hidden';
        montrer(null);
    });

    $('form-import').addEventListener('submit', e => {
        e.preventDefault();
        const secteur = $('secteur').value;
        const fichier = $('fichier').files[0];

        if (!SECTEURS[secteur]) return afficherMessage('Secteur invalide sélectionné.', 'erreur');
        if (!fichier) return afficherMessage('Veuillez sélectionner un fichier.', 'erreur');
        if (!/\.csv$/i.test(fichier.name)) return afficherMessage('Veuillez sélectionner un fichier .csv.', 'erreur');
        if (fichier.size > TAILLE_MAX) return afficherMessage('Fichier trop volumineux (5 Mo maximum).', 'erreur');

        const lecteur = new FileReader();
        lecteur.onerror = () => afficherMessage('Impossible de lire le fichier.', 'erreur');
        lecteur.onload = () => {
            let texte = lecteur.result;
            // Un CSV enregistré par Excel peut être en Windows-1252 : on relit dans ce cas.
            if (texte.includes('\uFFFD') && !lecteur.relu) {
                lecteur.relu = true;
                return lecteur.readAsText(fichier, 'windows-1252');
            }
            const csv = lireCsv(texte);
            if (!csv || !csv.lignes.length) return afficherMessage('Le fichier est vide ou illisible.', 'erreur');
            const manquantes = colonnesManquantes(secteur, csv);
            if (manquantes.length) {
                return afficherMessage(`Colonnes manquantes pour le secteur ${SECTEURS[secteur].label} : ${manquantes.join(', ')}.`, 'erreur');
            }
            const enregistrement = JSON.stringify({ texte, nom: fichier.name, date: Date.now() });
            const sauve = ecrire('localStorage', CLE_IMPORT + secteur, enregistrement);
            if (!sauve) {
                return afficherMessage("Le navigateur refuse d'enregistrer le fichier (stockage plein ou désactivé).", 'erreur');
            }
            $('form-import').reset();
            rendre();
            afficherMessage(`Fichier importé avec succès pour le secteur ${SECTEURS[secteur].label} (${csv.lignes.length} enregistrements).`, 'succes');
        };
        lecteur.readAsText(fichier, 'utf-8');
    });

    $('btn-reinitialiser').addEventListener('click', () => {
        Object.keys(SECTEURS).forEach(s => effacer('localStorage', CLE_IMPORT + s));
        rendre();
        afficherMessage("Données d'origine rétablies.", 'succes');
    });

    montrer(lire('sessionStorage', CLE_SESSION));
})();
