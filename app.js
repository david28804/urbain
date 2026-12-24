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
        infrastructure: { label: 'Infrastructure', icon: 'fa-road',  couleur: 'var(--infra)',  fichier: 'kimbanseke_infra.csv' },
        social:         { label: 'Social',         icon: 'fa-users', couleur: 'var(--social)', fichier: 'kimbanseke_social.csv' },
        environnement:  { label: 'Environnement',  icon: 'fa-leaf',  couleur: 'var(--env)',    fichier: 'kimbanseke_environnement.csv' },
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
        { secteur: 'infrastructure', indicateur: 'routes',             titre: 'Routes en bon état',
          plusEstMieux: true,  bon: 70, moyen: 50, libelles: ['Bon', 'Moyen', 'Mauvais'] },
        { secteur: 'social',         indicateur: 'taux_chomage',       titre: 'Taux de chômage',
          plusEstMieux: false, bon: 50, moyen: 70, libelles: ['Peu de chômeurs', 'Chômage modéré', 'Chômage élevé'] },
        { secteur: 'environnement',  indicateur: 'zone_inondable',     titre: 'Zones inondables',
          plusEstMieux: false, bon: 50, moyen: 70, libelles: ["Faible risque d'inondation", 'Risque modéré', 'Risque élevé'] },
        { secteur: 'infrastructure', indicateur: 'batiments_vetustes', titre: 'Bâtiments vétustes',
          plusEstMieux: false, bon: 50, moyen: 70, libelles: ['Bon', 'Moyen', 'Mauvais'] },
        { secteur: 'social',         indicateur: 'acces_sante',        titre: 'Accès à la santé',
          plusEstMieux: true,  bon: 70, moyen: 50, libelles: ['Bon accès', 'Accès moyen', 'Accès insuffisant'] },
        { secteur: 'environnement',  indicateur: 'pollution_sonore',   titre: 'Pollution sonore',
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

    // Niveau d'une décision : 0 bon, 1 moyen, 2 mauvais, null si pas de valeur
    function niveauDecision(decision, valeur) {
        if (valeur === null) return null;
        return decision.plusEstMieux
            ? (valeur >= decision.bon ? 0 : valeur >= decision.moyen ? 1 : 2)
            : (valeur < decision.bon ? 0 : valeur < decision.moyen ? 1 : 2);
    }

    const COULEURS_NIVEAU = ['var(--bon)', 'var(--moyen)', 'var(--mauvais)'];
    // [singulier, pluriel]
    const LIBELLES_RESUME = [['indicateur bon', 'indicateurs bons'], ['à surveiller', 'à surveiller'], ['alerte', 'alertes']];

    function barre(valeur) {
        const largeur = valeur === null ? 0 : Math.max(0, Math.min(100, valeur));
        return `<div class="barre"><div style="width:${largeur}%"></div></div>`;
    }

    function afficherMessage(texte, type) {
        const icones = { succes: 'fa-circle-check', erreur: 'fa-triangle-exclamation' };
        const boite = $('message');
        boite.className = 'bandeau ' + type;
        boite.innerHTML = `<i class="fas ${icones[type]}"></i><span>${echapper(texte)}</span>`;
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

        // Cartes d'indicateurs
        $('cartes-metriques').innerHTML = Object.entries(SECTEURS).map(([secteur, s]) => `
            <div class="carte" style="--c:${s.couleur}">
                <div class="carte-entete">
                    <span class="icone-secteur"><i class="fas ${s.icon}"></i></span>
                    <div>
                        <h3>${s.label}</h3>
                        <p>${infos[secteur] ? infos[secteur].lignes + ' enregistrements' : 'Aucune donnée'}</p>
                    </div>
                </div>
                ${Object.entries(INDICATEURS[secteur]).map(([cle, ind]) => `
                    <div class="indicateur">
                        <div class="indicateur-ligne"><span>${ind.label}</span><strong>${formaterPct(moyennes[secteur][cle])}</strong></div>
                        ${barre(moyennes[secteur][cle])}
                    </div>`).join('')}
            </div>`).join('');

        // Décisions
        const compte = [0, 0, 0];
        $('cartes-decisions').innerHTML = DECISIONS.map(d => {
            const s = SECTEURS[d.secteur];
            const valeur = moyennes[d.secteur][d.indicateur];
            const niveau = niveauDecision(d, valeur);
            if (niveau !== null) compte[niveau]++;
            const couleur = niveau === null ? 'var(--gris)' : COULEURS_NIVEAU[niveau];
            const libelle = niveau === null ? 'Données manquantes' : d.libelles[niveau];
            const regle = d.plusEstMieux
                ? `Bon à partir de ${d.bon} %, moyen à partir de ${d.moyen} %`
                : `Bon sous ${d.bon} %, moyen sous ${d.moyen} %`;
            return `<div class="carte decision" style="--c:${s.couleur};--n:${couleur}">
                <div class="decision-haut">
                    <span class="decision-secteur"><i class="fas ${s.icon}"></i>${s.label}</span>
                    <span class="etiquette">${libelle}</span>
                </div>
                <h3>${d.titre}</h3>
                <p class="decision-valeur">${formaterPct(valeur)}</p>
                <div class="barre">
                    <div style="width:${valeur === null ? 0 : Math.max(0, Math.min(100, valeur))}%"></div>
                    <span class="seuil" style="left:${d.bon}%"></span>
                    <span class="seuil" style="left:${d.moyen}%"></span>
                </div>
                <p class="decision-note">${regle}</p>
            </div>`;
        }).join('');

        // Résumé dans l'en-tête
        $('resume').innerHTML = compte.map((n, i) => `
            <div class="resume-pastille">
                <strong style="color:${COULEURS_NIVEAU[i]}">${n}</strong>
                <span>${LIBELLES_RESUME[i][n > 1 ? 1 : 0]}</span>
            </div>`).join('');

        // Sources de données
        $('lignes-sources').innerHTML = Object.entries(SECTEURS).map(([secteur, s]) => {
            const info = infos[secteur];
            const debut = `<td class="secteur" style="--c:${s.couleur}"><i class="fas ${s.icon}"></i>${s.label}</td>`;
            if (!info) {
                return `<tr>${debut}<td><code>${s.fichier}</code></td><td colspan="4" class="manquant">Fichier manquant</td></tr>`;
            }
            const communes = info.communes.slice(0, 3).map(echapper).join(', ')
                + (info.communes.length > 3 ? ` et ${info.communes.length - 3} autres` : '');
            return `<tr>${debut}
                <td><code>${echapper(info.nom)}</code></td>
                <td class="nombre">${info.lignes}</td>
                <td class="nombre">${(Math.round(info.taille / 102.4) / 10).toLocaleString('fr-FR')} KB</td>
                <td>${echapper(info.date)}</td>
                <td>${communes || '—'}</td>
            </tr>`;
        }).join('');

        // Un seul avertissement si des fichiers concernent d'autres communes
        const horsCommune = Object.keys(SECTEURS).filter(secteur => {
            const info = infos[secteur];
            return info && info.communes.length && (info.communes.length > 1 || info.communes[0] !== COMMUNE);
        });
        const alerte = $('alerte-donnees');
        if (horsCommune.length) {
            alerte.className = 'bandeau attention';
            alerte.innerHTML = `<i class="fas fa-triangle-exclamation"></i><span>
                Les données ${horsCommune.map(sec => SECTEURS[sec].label.toLowerCase()).join(', ')}
                ne concernent pas uniquement ${COMMUNE} : les moyennes mélangent plusieurs communes.
                <a href="#sources" class="underline font-semibold">Voir les sources</a></span>`;
        } else {
            alerte.className = 'hidden';
        }
    }

    // -----------------------------------------------------------------------
    // Écrans et événements
    // -----------------------------------------------------------------------

    function montrer(utilisateur) {
        $('ecran-login').classList.toggle('hidden', !!utilisateur);
        $('ecran-dashboard').classList.toggle('hidden', !utilisateur);
        if (utilisateur) {
            $('nom-utilisateur').textContent = utilisateur;
            $('avatar').textContent = utilisateur.charAt(0).toUpperCase();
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
        $('alerte-donnees').className = 'hidden';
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
            afficherNomFichier();
            rendre();
            afficherMessage(`Fichier importé avec succès pour le secteur ${SECTEURS[secteur].label} (${csv.lignes.length} enregistrements).`, 'succes');
        };
        lecteur.readAsText(fichier, 'utf-8');
    });

    // Zone de dépôt : affiche le nom du fichier choisi et accepte le glisser-déposer
    function afficherNomFichier() {
        const fichier = $('fichier').files[0];
        $('nom-fichier').textContent = fichier ? fichier.name : 'Cliquer ou déposer un fichier';
        $('zone-fichier').classList.toggle('rempli', !!fichier);
    }
    $('fichier').addEventListener('change', afficherNomFichier);
    ['dragenter', 'dragover'].forEach(type => $('zone-fichier').addEventListener(type, e => {
        e.preventDefault();
        $('zone-fichier').classList.add('survol');
    }));
    ['dragleave', 'drop'].forEach(type => $('zone-fichier').addEventListener(type, () => {
        $('zone-fichier').classList.remove('survol');
    }));
    $('zone-fichier').addEventListener('drop', e => {
        e.preventDefault();
        if (e.dataTransfer && e.dataTransfer.files.length) {
            $('fichier').files = e.dataTransfer.files;
            afficherNomFichier();
        }
    });

    // Menu repliable (petits écrans)
    function basculerMenu(ouvrir) {
        const barre = document.querySelector('.sidebar');
        barre.classList.toggle('ouvert', ouvrir);
        $('btn-menu').setAttribute('aria-expanded', String(ouvrir));
        $('btn-menu').setAttribute('aria-label', ouvrir ? 'Fermer le menu' : 'Ouvrir le menu');
        $('btn-menu').innerHTML = `<i class="fas ${ouvrir ? 'fa-xmark' : 'fa-bars'}"></i>`;
    }
    $('btn-menu').addEventListener('click', () => {
        basculerMenu(!document.querySelector('.sidebar').classList.contains('ouvert'));
    });
    // Un clic sur un lien du menu le referme
    document.querySelectorAll('.sb-lien').forEach(lien => lien.addEventListener('click', () => basculerMenu(false)));
    addEventListener('keydown', e => { if (e.key === 'Escape') basculerMenu(false); });

    // Menu : met en évidence la section visible à l'écran
    if ('IntersectionObserver' in window) {
        const liens = document.querySelectorAll('.sb-lien');
        const observateurSections = new IntersectionObserver(entrees => {
            entrees.filter(e => e.isIntersecting).forEach(e => {
                liens.forEach(l => l.classList.toggle('actif', l.getAttribute('href') === '#' + e.target.id));
            });
        }, { rootMargin: '-40% 0px -55% 0px' });
        document.querySelectorAll('main section[id]').forEach(s => observateurSections.observe(s));
    }

    $('btn-reinitialiser').addEventListener('click', () => {
        Object.keys(SECTEURS).forEach(s => effacer('localStorage', CLE_IMPORT + s));
        rendre();
        afficherMessage("Données d'origine rétablies.", 'succes');
    });

    montrer(lire('sessionStorage', CLE_SESSION));
})();
