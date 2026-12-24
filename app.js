// Urban Data Dashboard - tout s'exécute dans le navigateur, sans serveur.
(function () {
    'use strict';

    // -----------------------------------------------------------------------
    // Configuration
    // -----------------------------------------------------------------------

    // Les 24 communes de Kinshasa. La commune analysée se choisit dans le menu ;
    // chacune a ses propres données importées et son propre historique.
    const COMMUNES = [
        'Bandalungwa', 'Barumbu', 'Bumbu', 'Gombe', 'Kalamu', 'Kasa-Vubu',
        'Kimbanseke', 'Kinshasa', 'Kintambo', 'Kisenso', 'Lemba', 'Limete',
        'Lingwala', 'Makala', 'Maluku', 'Masina', 'Matete', 'Mont-Ngafula',
        'Ndjili', 'Ngaba', 'Ngaliema', 'Ngiri-Ngiri', 'Nsele', 'Selembao',
    ];
    const COMMUNE_PAR_DEFAUT = 'Kimbanseke';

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
            routes:             { label: 'Routes bonnes',      hausseBonne: true,  colonnes: { etat_route: false, routes: false } },
            batiments_vetustes: { label: 'Bâtiments vétustes', hausseBonne: false, colonnes: { batiments_vetustes: false, batiments: false, etat_batiment: true } },
            eau:                { label: 'Accès eau',          hausseBonne: true,  colonnes: { eau: false } },
            electricite:        { label: 'Accès électricité',  hausseBonne: true,  colonnes: { electricite: false } },
        },
        social: {
            taux_chomage:    { label: 'Chômage',   hausseBonne: false, colonnes: { taux_chomage: false, chomage: false } },
            acces_education: { label: 'Éducation', hausseBonne: true,  colonnes: { acces_education: false, education: false } },
            acces_sante:     { label: 'Santé',     hausseBonne: true,  colonnes: { acces_sante: false, sante: false } },
        },
        environnement: {
            zone_inondable:     { label: 'Zones inondables',   hausseBonne: false, colonnes: { zone_inondable: false } },
            pollution_sonore:   { label: 'Pollution sonore',   hausseBonne: false, colonnes: { pollution_sonore: false } },
            pollution_visuelle: { label: 'Pollution visuelle', hausseBonne: false, colonnes: { pollution_visuelle: false } },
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
    const CLE_IMPORT = 'urbain.import.'; // + commune + '.' + secteur
    const CLE_HISTORIQUE = 'urbain.historique';
    const CLE_COMMUNE = 'urbain.commune';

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
    // Données : uniquement celles importées (enregistrées dans ce navigateur).
    // Aucune donnée n'est chargée d'office : tant qu'un secteur n'a pas reçu de
    // vraies données, ses indicateurs restent vides.
    // -----------------------------------------------------------------------

    // Commune choisie (mémorisée dans ce navigateur)
    let commune = COMMUNE_PAR_DEFAUT;
    {
        const memorisee = lire('localStorage', CLE_COMMUNE);
        if (COMMUNES.includes(memorisee)) commune = memorisee;
    }

    function cleImport(secteur, nomCommune = commune) {
        return CLE_IMPORT + normaliser(nomCommune) + '.' + secteur;
    }

    // Les imports d'avant le choix de commune (clé sans commune) étaient ceux de Kimbanseke.
    for (const secteur of Object.keys(SECTEURS)) {
        const ancien = lire('localStorage', CLE_IMPORT + secteur);
        if (ancien === null) continue;
        const nouvelle = cleImport(secteur, COMMUNE_PAR_DEFAUT);
        if (lire('localStorage', nouvelle) === null) ecrire('localStorage', nouvelle, ancien);
        effacer('localStorage', CLE_IMPORT + secteur);
    }

    function sourceSecteur(secteur) {
        const enregistre = lire('localStorage', cleImport(secteur));
        if (!enregistre) return null;
        try {
            return JSON.parse(enregistre);
        } catch (e) {
            effacer('localStorage', cleImport(secteur));
            return null;
        }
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

    // Ne garde que les lignes de la commune choisie.
    // Comparaison sans tenir compte des majuscules, accents ni espaces.
    // Un fichier sans colonne "commune" est considéré comme entièrement de la commune.
    function filtrerCommune(csv) {
        if (!csv.entetes.includes('commune')) {
            return { csv, ignorees: 0, autres: [] };
        }
        const cible = normaliser(commune);
        const retenues = [], autres = new Set();
        for (const ligne of csv.lignes) {
            if (normaliser(ligne.commune) === cible) retenues.push(ligne);
            else autres.add(ligne.commune || '(sans commune)');
        }
        return {
            csv: { entetes: csv.entetes, lignes: retenues },
            ignorees: csv.lignes.length - retenues.length,
            autres: [...autres],
        };
    }

    function rendre() {
        const moyennes = {}, infos = {};
        for (const secteur of Object.keys(SECTEURS)) {
            const source = sourceSecteur(secteur);
            const csv = source ? lireCsv(source.texte) : null;
            const filtre = csv ? filtrerCommune(csv) : null;
            const lignesCommune = filtre ? filtre.csv.lignes.length : 0;
            moyennes[secteur] = calculerSecteur(secteur, lignesCommune ? filtre.csv : null);
            infos[secteur] = csv ? {
                nom: source.nom,
                total: csv.lignes.length,
                retenues: lignesCommune,
                ignorees: filtre.ignorees,
                autres: filtre.autres,
                taille: new Blob([source.texte]).size,
                date: source.date ? formaterDate(new Date(source.date)) : '—',
            } : null;
        }

        // Cartes d'indicateurs
        $('cartes-metriques').innerHTML = Object.entries(SECTEURS).map(([secteur, s]) => {
            const info = infos[secteur];
            const sousTitre = !info ? 'Aucune donnée importée'
                : info.retenues ? `${info.retenues} enregistrement${info.retenues > 1 ? 's' : ''}`
                : `Aucune donnée collectée pour ${commune}`;
            return `
            <div class="carte" style="--c:${s.couleur}">
                <div class="carte-entete">
                    <span class="icone-secteur"><i class="fas ${s.icon}"></i></span>
                    <div>
                        <h3>${s.label}</h3>
                        <p>${echapper(sousTitre)}</p>
                    </div>
                </div>
                ${Object.entries(INDICATEURS[secteur]).map(([cle, ind]) => `
                    <div class="indicateur">
                        <div class="indicateur-ligne"><span>${ind.label}</span><strong>${formaterPct(moyennes[secteur][cle])}</strong></div>
                        ${barre(moyennes[secteur][cle])}
                    </div>`).join('')}
            </div>`;
        }).join('');

        // Décisions
        const compte = [0, 0, 0];
        let sansDonnees = 0;
        $('cartes-decisions').innerHTML = DECISIONS.map(d => {
            const s = SECTEURS[d.secteur];
            const valeur = moyennes[d.secteur][d.indicateur];
            const niveau = niveauDecision(d, valeur);
            if (niveau === null) sansDonnees++; else compte[niveau]++;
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

        // Nombre d'alertes à côté de « Décisions » dans le menu
        $('badge-alertes').textContent = compte[2];
        $('badge-alertes').classList.toggle('hidden', compte[2] === 0);
        $('badge-alertes').title = `${compte[2]} alerte${compte[2] > 1 ? 's' : ''}`;

        // Résumé dans l'en-tête
        $('resume').innerHTML = compte.map((n, i) => `
            <div class="resume-pastille">
                <strong style="color:${COULEURS_NIVEAU[i]}">${n}</strong>
                <span>${LIBELLES_RESUME[i][n > 1 ? 1 : 0]}</span>
            </div>`).join('')
            + (sansDonnees ? `
            <div class="resume-pastille">
                <strong style="color:var(--gris)">${sansDonnees}</strong>
                <span>sans données</span>
            </div>` : '');

        // Sources de données
        $('lignes-sources').innerHTML = Object.entries(SECTEURS).map(([secteur, s]) => {
            const info = infos[secteur];
            const debut = `<td class="secteur titre-fiche" style="--c:${s.couleur}"><i class="fas ${s.icon}"></i>${s.label}</td>`;
            if (!info) {
                return `<tr>${debut}<td colspan="5" class="vide">Aucun fichier importé</td></tr>`;
            }
            const autres = info.autres.slice(0, 3).map(echapper).join(', ')
                + (info.autres.length > 3 ? ` et ${info.autres.length - 3} autres` : '');
            return `<tr>${debut}
                <td data-label="Fichier"><code>${echapper(info.nom)}</code></td>
                <td data-label="Lignes ${echapper(commune)}" class="nombre ${info.retenues ? '' : 'manquant'}">${info.retenues} sur ${info.total}</td>
                <td data-label="Autres communes" class="texte-long">${info.ignorees ? `${info.ignorees} ligne${info.ignorees > 1 ? 's' : ''} : ${autres}` : '—'}</td>
                <td data-label="Taille" class="nombre">${(Math.round(info.taille / 102.4) / 10).toLocaleString('fr-FR')} KB</td>
                <td data-label="Import" class="date">${echapper(info.date)}</td>
            </tr>`;
        }).join('');

        rendreHistorique();
    }

    // -----------------------------------------------------------------------
    // Historique des analyses : une entrée par import réussi
    // -----------------------------------------------------------------------

    function lireHistorique() {
        try {
            const liste = JSON.parse(lire('localStorage', CLE_HISTORIQUE) || '[]');
            return Array.isArray(liste) ? liste : [];
        } catch (e) {
            return [];
        }
    }

    function enregistrerAnalyse(secteur, nomFichier, csvCommune) {
        const liste = lireHistorique();
        liste.push({
            id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
            date: Date.now(),
            commune,
            secteur,
            fichier: nomFichier,
            lignes: csvCommune.lignes.length,
            valeurs: calculerSecteur(secteur, csvCommune),
        });
        return ecrire('localStorage', CLE_HISTORIQUE, JSON.stringify(liste));
    }

    function supprimerAnalyse(id) {
        ecrire('localStorage', CLE_HISTORIQUE, JSON.stringify(lireHistorique().filter(a => a.id !== id)));
    }

    let ongletHistorique = 'infrastructure';

    // À l'ouverture (ou au changement de commune), l'historique montre le secteur
    // de la dernière analyse plutôt qu'un onglet vide.
    function choisirOngletParDefaut() {
        const derniere = historiqueCommune().sort((a, b) => b.date - a.date)[0];
        ongletHistorique = derniere && SECTEURS[derniere.secteur] ? derniere.secteur : 'infrastructure';
    }

    // Écart avec l'analyse précédente, coloré selon que la hausse est bonne ou non
    function ecart(valeur, precedente, hausseBonne) {
        if (valeur === null || precedente === null || precedente === undefined) return '';
        const diff = Math.round((valeur - precedente) * 10) / 10;
        if (diff === 0) return '<span class="ecart">= stable</span>';
        const mieux = (diff > 0) === hausseBonne;
        const signe = diff > 0 ? '▲ +' : '▼ ';
        return `<span class="ecart ${mieux ? 'mieux' : 'moins-bien'}">${signe}${diff.toLocaleString('fr-FR')} pt</span>`;
    }

    // Analyses de la commune choisie (les anciennes, sans commune, sont celles de Kimbanseke)
    function historiqueCommune() {
        return lireHistorique().filter(a => (a.commune || COMMUNE_PAR_DEFAUT) === commune);
    }

    function rendreHistorique() {
        const historique = historiqueCommune();

        $('onglets-historique').innerHTML = Object.entries(SECTEURS).map(([cle, s]) => `
            <button type="button" class="onglet" role="tab" data-secteur="${cle}" style="--c:${s.couleur}"
                    aria-selected="${cle === ongletHistorique}">
                <i class="fas ${s.icon}"></i>${s.label}
                <span class="compteur">${historique.filter(a => a.secteur === cle).length}</span>
            </button>`).join('');

        // Du plus récent au plus ancien
        const analyses = historique.filter(a => a.secteur === ongletHistorique).sort((a, b) => b.date - a.date);
        const indicateurs = Object.entries(INDICATEURS[ongletHistorique]);

        if (!analyses.length) {
            $('historique-contenu').innerHTML = `<p class="historique-vide"><i class="fas fa-clock-rotate-left"></i>
                Aucune analyse enregistrée pour ce secteur à ${echapper(commune)}. Chaque import ajoutera une ligne ici.</p>`;
            return;
        }

        $('historique-contenu').innerHTML = `<div class="scroll"><table class="table-sources table-empilee">
            <thead><tr>
                <th>Date</th><th>Fichier</th><th class="nombre">Lignes</th>
                ${indicateurs.map(([, ind]) => `<th class="nombre">${ind.label}</th>`).join('')}
                <th><span class="sr-only">Actions</span></th>
            </tr></thead>
            <tbody>${analyses.map((a, i) => {
                const precedente = analyses[i + 1]; // l'analyse juste avant dans le temps
                return `<tr>
                    <td class="date titre-fiche">${formaterDate(new Date(a.date))}${i === 0 ? ' <span class="dernier">Dernière</span>' : ''}</td>
                    <td data-label="Fichier"><code>${echapper(a.fichier)}</code></td>
                    <td data-label="Lignes" class="nombre">${Number(a.lignes) || 0}</td>
                    ${indicateurs.map(([cle, ind]) => {
                        const v = a.valeurs && typeof a.valeurs[cle] === 'number' ? a.valeurs[cle] : null;
                        const p = precedente && precedente.valeurs && typeof precedente.valeurs[cle] === 'number' ? precedente.valeurs[cle] : null;
                        return `<td data-label="${ind.label}" class="nombre"><span class="cellule"><span class="valeur">${formaterPct(v)}</span>${ecart(v, p, ind.hausseBonne)}</span></td>`;
                    }).join('')}
                    <td class="actions"><button type="button" class="btn-supprimer" data-id="${echapper(a.id)}" aria-label="Supprimer cette analyse">
                        <i class="fas fa-trash-can"></i></button></td>
                </tr>`;
            }).join('')}</tbody>
        </table></div>`;
    }

    // Changer d'onglet
    $('onglets-historique').addEventListener('click', e => {
        const bouton = e.target.closest('[data-secteur]');
        if (!bouton) return;
        ongletHistorique = bouton.dataset.secteur;
        rendreHistorique();
    });

    // Supprimer une analyse : un 2e clic dans les 4 secondes confirme
    $('historique-contenu').addEventListener('click', e => {
        const bouton = e.target.closest('.btn-supprimer');
        if (!bouton) return;
        if (!bouton.classList.contains('a-confirmer')) {
            bouton.classList.add('a-confirmer');
            bouton.innerHTML = 'Confirmer';
            setTimeout(() => {
                if (bouton.isConnected) {
                    bouton.classList.remove('a-confirmer');
                    bouton.innerHTML = '<i class="fas fa-trash-can"></i>';
                }
            }, 4000);
            return;
        }
        supprimerAnalyse(bouton.dataset.id);
        rendreHistorique();
    });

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
            choisirOngletParDefaut();
            rendre();
        }
    }

    function afficherNomCommune() {
        document.querySelectorAll('.nom-commune').forEach(el => { el.textContent = commune; });
    }
    afficherNomCommune();

    // Choix de la commune
    $('commune').innerHTML = COMMUNES.map(c => `<option value="${echapper(c)}">${echapper(c)}</option>`).join('');
    $('commune').value = commune;
    $('commune').addEventListener('change', () => {
        if (!COMMUNES.includes($('commune').value)) return;
        commune = $('commune').value;
        ecrire('localStorage', CLE_COMMUNE, commune);
        afficherNomCommune();
        $('message').className = 'hidden';
        choisirOngletParDefaut();
        rendre();
        afficherPage(); // met à jour le titre de l'onglet
    });

    $('secteur').insertAdjacentHTML('beforeend',
        Object.entries(SECTEURS).map(([cle, s]) => `<option value="${cle}">${s.label}</option>`).join(''));

    $('form-login').addEventListener('submit', e => {
        e.preventDefault();
        const utilisateur = $('username').value.trim();
        if (utilisateur === COMPTE.username && $('password').value === COMPTE.password) {
            effacerErreurLogin();
            $('password').value = '';
            ecrire('sessionStorage', CLE_SESSION, utilisateur);
            montrer(utilisateur);
        } else {
            const formulaire = $('form-login');
            $('login-erreur').classList.remove('hidden');
            formulaire.classList.add('en-erreur');
            // Petite secousse pour signaler l'erreur (rejouée à chaque essai)
            formulaire.classList.remove('secoue');
            void formulaire.offsetWidth;
            formulaire.classList.add('secoue');
            $(utilisateur ? 'password' : 'username').focus();
        }
    });

    function effacerErreurLogin() {
        $('login-erreur').classList.add('hidden');
        $('form-login').classList.remove('en-erreur');
    }
    ['username', 'password'].forEach(id => $(id).addEventListener('input', effacerErreurLogin));

    // Afficher / masquer le mot de passe
    $('btn-voir-mdp').addEventListener('click', () => {
        const visible = $('password').type === 'password';
        $('password').type = visible ? 'text' : 'password';
        $('btn-voir-mdp').setAttribute('aria-pressed', String(visible));
        $('btn-voir-mdp').setAttribute('aria-label', visible ? 'Masquer le mot de passe' : 'Afficher le mot de passe');
        $('btn-voir-mdp').innerHTML = `<i class="fas ${visible ? 'fa-eye-slash' : 'fa-eye'}"></i>`;
    });

    // Remplit le compte de démonstration
    $('btn-demo').addEventListener('click', () => {
        $('username').value = COMPTE.username;
        $('password').value = COMPTE.password;
        effacerErreurLogin();
        $('password').focus();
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
            const filtre = filtrerCommune(csv);
            if (!filtre.csv.lignes.length) {
                // Aide : indiquer quelles communes le fichier contient
                const presentes = filtre.autres.filter(c => c !== '(sans commune)');
                const aide = presentes.length
                    ? ` Il contient des données de : ${presentes.slice(0, 3).join(', ')}${presentes.length > 3 ? ` et ${presentes.length - 3} autres` : ''}. Choisissez la bonne commune dans le menu avant d'importer.`
                    : '';
                return afficherMessage(`Ce fichier ne contient aucune ligne pour la commune ${commune} (colonne « commune »). Import annulé.${aide}`, 'erreur');
            }
            const enregistrement = JSON.stringify({ texte, nom: fichier.name, date: Date.now() });
            const sauve = ecrire('localStorage', cleImport(secteur), enregistrement);
            if (!sauve) {
                return afficherMessage("Le navigateur refuse d'enregistrer le fichier (stockage plein ou désactivé).", 'erreur');
            }
            const historise = enregistrerAnalyse(secteur, fichier.name, filtre.csv);
            ongletHistorique = secteur; // l'historique montre le secteur qu'on vient d'importer
            $('form-import').reset();
            afficherNomFichier();
            rendre();
            const n = filtre.csv.lignes.length;
            afficherMessage(`Fichier importé pour le secteur ${SECTEURS[secteur].label} : ${n} ligne${n > 1 ? 's' : ''} ${commune} retenue${n > 1 ? 's' : ''}`
                + (filtre.ignorees ? `, ${filtre.ignorees} ligne${filtre.ignorees > 1 ? 's' : ''} d'autres communes ignorée${filtre.ignorees > 1 ? 's' : ''}` : '')
                + (historise ? ". Analyse ajoutée à l'historique." : ". L'analyse n'a pas pu être ajoutée à l'historique (stockage plein)."), 'succes');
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

    // Pages : l'adresse (#ensemble, #decisions, #historique) choisit la page affichée
    const PAGES = ['ensemble', 'decisions', 'historique'];
    const ALIAS = { overview: 'ensemble', sources: 'ensemble' }; // anciens liens

    function afficherPage() {
        const demande = location.hash.slice(1);
        const page = PAGES.includes(demande) ? demande : (ALIAS[demande] || 'ensemble');
        document.querySelectorAll('.vue').forEach(v => v.classList.toggle('hidden', v.dataset.vue !== page));
        document.querySelectorAll('.sb-lien').forEach(l => {
            const actif = l.dataset.vue === page;
            l.classList.toggle('actif', actif);
            if (actif) l.setAttribute('aria-current', 'page'); else l.removeAttribute('aria-current');
        });
        const vue = document.querySelector(`.vue[data-vue="${page}"]`);
        $('titre-page').textContent = vue.dataset.titre;
        document.title = `${vue.dataset.titre} - Urban Dashboard ${commune}`;
        // Le résumé (qui renvoie vers Décisions) n'est affiché que sur la vue d'ensemble
        $('resume').classList.toggle('hidden', page !== 'ensemble');
        if (demande === 'sources') {
            $('sources').scrollIntoView();
        } else {
            window.scrollTo(0, 0);
        }
    }
    addEventListener('hashchange', afficherPage);
    afficherPage();

    // Effacer les données importées : un 2e clic dans les 4 secondes confirme
    let attenteConfirmation = null;
    const TEXTE_EFFACER = '<i class="fas fa-trash-can"></i> Effacer les données importées';
    $('btn-reinitialiser').addEventListener('click', () => {
        const bouton = $('btn-reinitialiser');
        if (!attenteConfirmation) {
            bouton.innerHTML = '<i class="fas fa-triangle-exclamation"></i> Cliquer encore pour tout effacer';
            bouton.classList.add('a-confirmer');
            attenteConfirmation = setTimeout(() => {
                attenteConfirmation = null;
                bouton.innerHTML = TEXTE_EFFACER;
                bouton.classList.remove('a-confirmer');
            }, 4000);
            return;
        }
        clearTimeout(attenteConfirmation);
        attenteConfirmation = null;
        bouton.innerHTML = TEXTE_EFFACER;
        bouton.classList.remove('a-confirmer');
        Object.keys(SECTEURS).forEach(s => effacer('localStorage', cleImport(s)));
        rendre();
        afficherMessage(`Les données importées pour ${commune} ont été effacées (l'historique est conservé).`, 'succes');
    });

    montrer(lire('sessionStorage', CLE_SESSION));
})();
