<?php
session_start();

// Vérification de l'authentification
if (!isset($_SESSION['authenticated']) || $_SESSION['authenticated'] !== true) {
    header("Location: login.php");
    exit();
}

// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------

const COMMUNE = 'Kimbanseke';

// Un seul endroit où sont définis les fichiers de chaque secteur
// (utilisé à la fois pour l'import et pour l'affichage).
const DATA_FILES = [
    'infrastructure' => 'kimbanseke_infra.csv',
    'social'         => 'kimbanseke_social.csv',
    'environnement'  => 'kimbanseke_environnement.csv',
];

// Indicateurs calculés pour chaque secteur.
// 'columns' : noms de colonnes acceptés (normalisés : minuscules, sans accents)
//             => true si la valeur doit être inversée (100 - x).
//             Ex. l'ancien format "etat_batiment" (bon/mauvais) donne la part de
//             bâtiments en BON état ; on l'inverse pour obtenir les vétustes.
const METRICS = [
    'infrastructure' => [
        'routes'             => ['label' => 'Routes bonnes',       'columns' => ['etat_route' => false, 'routes' => false]],
        'batiments_vetustes' => ['label' => 'Bâtiments vétustes',  'columns' => ['batiments_vetustes' => false, 'batiments' => false, 'etat_batiment' => true]],
        'eau'                => ['label' => 'Accès eau',           'columns' => ['eau' => false]],
        'electricite'        => ['label' => 'Accès électricité',   'columns' => ['electricite' => false]],
    ],
    'social' => [
        'taux_chomage'    => ['label' => 'Chômage',    'columns' => ['taux_chomage' => false, 'chomage' => false]],
        'acces_education' => ['label' => 'Éducation',  'columns' => ['acces_education' => false, 'education' => false]],
        'acces_sante'     => ['label' => 'Santé',      'columns' => ['acces_sante' => false, 'sante' => false]],
    ],
    'environnement' => [
        'zone_inondable'     => ['label' => 'Zones inondables',   'columns' => ['zone_inondable' => false]],
        'pollution_sonore'   => ['label' => 'Pollution sonore',   'columns' => ['pollution_sonore' => false]],
        'pollution_visuelle' => ['label' => 'Pollution visuelle', 'columns' => ['pollution_visuelle' => false]],
    ],
];

const SECTORS = [
    'infrastructure' => ['label' => 'Infrastructure', 'icon' => 'fa-road',  'color' => 'text-blue-600'],
    'social'         => ['label' => 'Social',         'icon' => 'fa-users', 'color' => 'text-green-600'],
    'environnement'  => ['label' => 'Environnement',  'icon' => 'fa-leaf',  'color' => 'text-orange-600'],
];

// Cartes de décision. Seuils en % :
//  - higher_is_better = true  : >= good → bon, >= medium → moyen, sinon mauvais
//  - higher_is_better = false : <  good → bon, <  medium → moyen, sinon mauvais
// labels = [bon, moyen, mauvais]
const DECISIONS = [
    ['sector' => 'infrastructure', 'metric' => 'routes',             'title' => 'Infrastructure (Routes)',
     'higher_is_better' => true,  'good' => 70, 'medium' => 50, 'labels' => ['Bon', 'Moyen', 'Mauvais']],
    ['sector' => 'social',         'metric' => 'taux_chomage',       'title' => 'Social (Taux de chômage)',
     'higher_is_better' => false, 'good' => 50, 'medium' => 70, 'labels' => ['Peu de chômeurs', 'Chômage modéré', 'Chômage élevé']],
    ['sector' => 'environnement',  'metric' => 'zone_inondable',     'title' => 'Environnement (Zone inondable)',
     'higher_is_better' => false, 'good' => 50, 'medium' => 70, 'labels' => ["Faible risque d'inondation", 'Risque modéré', 'Risque élevé']],
    ['sector' => 'infrastructure', 'metric' => 'batiments_vetustes', 'title' => 'Infrastructure (Bâtiments vétustes)',
     'higher_is_better' => false, 'good' => 50, 'medium' => 70, 'labels' => ['Bon', 'Moyen', 'Mauvais']],
    ['sector' => 'social',         'metric' => 'acces_sante',        'title' => 'Social (Accès à la santé)',
     'higher_is_better' => true,  'good' => 70, 'medium' => 50, 'labels' => ['Bon accès', 'Accès moyen', 'Accès insuffisant']],
    ['sector' => 'environnement',  'metric' => 'pollution_sonore',   'title' => 'Environnement (Pollution sonore)',
     'higher_is_better' => false, 'good' => 50, 'medium' => 70, 'labels' => ['Faible', 'Modérée', 'Élevée']],
];

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

// ---------------------------------------------------------------------------
// Fonctions
// ---------------------------------------------------------------------------

// "Bâtiments " -> "batiments", "Électricité" -> "electricite", "taux chomage" -> "taux_chomage"
function normalizeKey($text) {
    $text = preg_replace('/^\xEF\xBB\xBF/', '', (string) $text); // BOM UTF-8
    $text = strtr(trim($text), [
        'à' => 'a', 'â' => 'a', 'ä' => 'a', 'À' => 'a', 'Â' => 'a', 'Ä' => 'a',
        'é' => 'e', 'è' => 'e', 'ê' => 'e', 'ë' => 'e', 'É' => 'e', 'È' => 'e', 'Ê' => 'e', 'Ë' => 'e',
        'î' => 'i', 'ï' => 'i', 'Î' => 'i', 'Ï' => 'i',
        'ô' => 'o', 'ö' => 'o', 'Ô' => 'o', 'Ö' => 'o',
        'ù' => 'u', 'û' => 'u', 'ü' => 'u', 'Ù' => 'u', 'Û' => 'u', 'Ü' => 'u',
        'ç' => 'c', 'Ç' => 'c',
    ]);
    $text = strtolower($text);
    return trim(preg_replace('/[^a-z0-9]+/', '_', $text), '_');
}

function toUtf8($value) {
    if (function_exists('mb_check_encoding') && !mb_check_encoding($value, 'UTF-8')) {
        return mb_convert_encoding($value, 'UTF-8', 'Windows-1252'); // CSV enregistré par Excel
    }
    return $value;
}

// Lit un CSV (séparateur "," ou ";") et renvoie ['headers' => [...], 'rows' => [[col => valeur], ...]]
function readCsv($filename) {
    if (!is_file($filename) || ($handle = fopen($filename, 'r')) === false) {
        return null;
    }

    $firstLine = (string) fgets($handle);
    $delimiter = substr_count($firstLine, ';') > substr_count($firstLine, ',') ? ';' : ',';
    $headers = array_map('normalizeKey', str_getcsv(toUtf8($firstLine), $delimiter));

    $rows = [];
    while (($line = fgetcsv($handle, 0, $delimiter)) !== false) {
        if (count($line) === 1 && trim((string) $line[0]) === '') {
            continue; // ligne vide
        }
        $row = [];
        foreach ($headers as $i => $key) {
            $row[$key] = isset($line[$i]) ? trim(toUtf8($line[$i])) : '';
        }
        $rows[] = $row;
    }
    fclose($handle);

    return ['headers' => $headers, 'rows' => $rows];
}

// Convertit une cellule en nombre : 1/0 pour les valeurs oui/non, nombre sinon, null si illisible.
function cellToNumber($value) {
    $value = strtolower(trim($value));
    if ($value === '') {
        return null;
    }
    $numeric = str_replace(',', '.', rtrim($value, '%'));
    if (is_numeric($numeric)) {
        return (float) $numeric;
    }
    if (in_array($value, ['true', 'oui', 'vrai', 'bon', 'accessible'], true)) {
        return 1.0;
    }
    if (in_array($value, ['false', 'non', 'faux', 'mauvais', 'non accessible'], true)) {
        return 0.0;
    }
    return null;
}

// Moyenne d'une colonne exprimée en % (0-100).
// Une colonne ne contenant que des 0/1 est vue comme oui/non : sa moyenne est multipliée par 100.
function columnPercent(array $csv, array $columns) {
    foreach ($columns as $column => $invert) {
        if (!in_array($column, $csv['headers'], true)) {
            continue;
        }
        $values = [];
        foreach ($csv['rows'] as $row) {
            $number = cellToNumber($row[$column]);
            if ($number !== null) {
                $values[] = $number;
            }
        }
        if (!$values) {
            return null;
        }
        $isBinary = count(array_diff($values, [0.0, 1.0])) === 0;
        $percent = array_sum($values) / count($values) * ($isBinary ? 100 : 1);
        return $invert ? 100 - $percent : $percent;
    }
    return null;
}

// Calcule tous les indicateurs d'un secteur ; null pour ceux qui manquent.
function computeSector($sector, $csv) {
    $result = [];
    foreach (METRICS[$sector] as $key => $metric) {
        $result[$key] = $csv ? columnPercent($csv, $metric['columns']) : null;
    }
    return $result;
}

// Colonnes attendues mais absentes du fichier (pour valider un import).
function missingColumns($sector, array $csv) {
    $missing = [];
    foreach (METRICS[$sector] as $metric) {
        if (!array_intersect(array_keys($metric['columns']), $csv['headers'])) {
            $missing[] = array_key_first($metric['columns']);
        }
    }
    return $missing;
}

function fileInfo($filename, $csv) {
    if (!$csv) {
        return ['exists' => false];
    }
    $communes = [];
    foreach ($csv['rows'] as $row) {
        if (!empty($row['commune'])) {
            $communes[$row['commune']] = true;
        }
    }
    return [
        'exists'   => true,
        'rows'     => count($csv['rows']),
        'size'     => filesize($filename),
        'modified' => date("d/m/Y H:i", filemtime($filename)),
        'communes' => array_keys($communes),
    ];
}

function formatPercent($value) {
    return $value === null ? '—' : round($value, 1) . '%';
}

// Renvoie [classe CSS, libellé] pour une carte de décision.
function evaluateDecision(array $decision, $value) {
    if ($value === null) {
        return ['bg-gray-100 text-gray-600', 'Données manquantes'];
    }
    if ($decision['higher_is_better']) {
        $level = $value >= $decision['good'] ? 0 : ($value >= $decision['medium'] ? 1 : 2);
    } else {
        $level = $value < $decision['good'] ? 0 : ($value < $decision['medium'] ? 1 : 2);
    }
    $classes = ['bg-green-100 text-green-800', 'bg-yellow-100 text-yellow-800', 'bg-red-100 text-red-800'];
    return [$classes[$level], $decision['labels'][$level]];
}

function e($text) {
    return htmlspecialchars((string) $text, ENT_QUOTES, 'UTF-8');
}

// ---------------------------------------------------------------------------
// Import d'un fichier CSV
// ---------------------------------------------------------------------------

$message = "";
$message_type = "";

if ($_SERVER["REQUEST_METHOD"] === "POST" && isset($_FILES["csv_file"])) {
    $file = $_FILES["csv_file"];
    $sector = $_POST["sector"] ?? "";
    $extension = strtolower(pathinfo($file["name"] ?? '', PATHINFO_EXTENSION));

    if (!isset(DATA_FILES[$sector])) {
        $message = "Secteur invalide sélectionné.";
    } elseif ($file["error"] !== UPLOAD_ERR_OK) {
        $message = "Erreur lors de l'envoi du fichier (code " . (int) $file["error"] . ").";
    } elseif ($extension !== 'csv') {
        $message = "Veuillez sélectionner un fichier .csv.";
    } elseif ($file["size"] > MAX_UPLOAD_BYTES) {
        $message = "Fichier trop volumineux (5 Mo maximum).";
    } else {
        $uploaded = readCsv($file["tmp_name"]);
        $missing = $uploaded ? missingColumns($sector, $uploaded) : [];

        if (!$uploaded || !$uploaded['rows']) {
            $message = "Le fichier est vide ou illisible.";
        } elseif ($missing) {
            $message = "Colonnes manquantes pour le secteur " . SECTORS[$sector]['label'] . " : " . implode(', ', $missing) . ".";
        } elseif (!move_uploaded_file($file["tmp_name"], DATA_FILES[$sector])) {
            $message = "Erreur lors de l'enregistrement du fichier.";
        } else {
            $message = "Fichier importé avec succès pour le secteur " . SECTORS[$sector]['label']
                     . " (" . count($uploaded['rows']) . " enregistrements).";
            $message_type = "success";
        }
    }
    if ($message_type === "") {
        $message_type = "error";
    }
}

// ---------------------------------------------------------------------------
// Calculs (à chaque chargement de la page, à partir des fichiers présents)
// ---------------------------------------------------------------------------

$averages = [];
$files = [];
foreach (DATA_FILES as $sector => $filename) {
    $csv = readCsv($filename);
    $averages[$sector] = computeSector($sector, $csv);
    $files[$sector] = fileInfo($filename, $csv);
}
?>

<!DOCTYPE html>
<html lang="fr">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Dashboard - Urban Data Kinshasa</title>
    <link href="https://cdn.jsdelivr.net/npm/tailwindcss@2.2.19/dist/tailwind.min.css" rel="stylesheet">
    <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@fortawesome/fontawesome-free@6.4.0/css/all.min.css">
    <style>
        .sidebar {
            background: linear-gradient(180deg, #1e3a8a 0%, #3730a3 100%);
        }
        .card-hover {
            transition: all 0.3s ease;
        }
        .card-hover:hover {
            transform: translateY(-5px);
            box-shadow: 0 10px 25px rgba(0,0,0,0.15);
        }
        .gradient-bg {
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
        }
        .metric-card {
            background: linear-gradient(135deg, #f8fafc 0%, #e2e8f0 100%);
        }
    </style>
</head>
<body class="bg-gray-50">
    <!-- Sidebar -->
    <div class="fixed inset-y-0 left-0 w-64 sidebar shadow-xl">
        <div class="flex items-center justify-center h-16 px-6">
            <div class="flex items-center">
                <i class="fas fa-city text-2xl text-white mr-3"></i>
                <h1 class="text-xl font-bold text-white">Urban Dashboard</h1>
            </div>
        </div>

        <nav class="mt-8 px-6">
            <div class="space-y-2">
                <a href="#overview" class="flex items-center px-4 py-3 text-white rounded-lg hover:bg-blue-700 transition-colors">
                    <i class="fas fa-chart-pie mr-3"></i>
                    Vue d'ensemble
                </a>
                <a href="#decisions" class="flex items-center px-4 py-3 text-white rounded-lg hover:bg-blue-700 transition-colors">
                    <i class="fas fa-clipboard-check mr-3"></i>
                    Décisions
                </a>
            </div>
        </nav>

        <!-- Section Import intégrée -->
        <div class="mt-8 px-6">
            <div class="bg-white bg-opacity-10 rounded-lg p-4">
                <h3 class="text-white font-semibold mb-3">
                    <i class="fas fa-upload mr-2"></i>
                    Import de Données
                </h3>

                <form method="POST" enctype="multipart/form-data" class="space-y-3">
                    <div>
                        <select name="sector" required class="w-full px-3 py-2 text-sm rounded border-0 bg-white text-gray-800">
                            <option value="">Secteur</option>
                            <?php foreach (SECTORS as $key => $sector): ?>
                                <option value="<?php echo e($key); ?>"><?php echo e($sector['label']); ?></option>
                            <?php endforeach; ?>
                        </select>
                    </div>

                    <div>
                        <input type="file" name="csv_file" accept=".csv" required
                               class="w-full px-3 py-2 text-sm rounded border-0 bg-white bg-opacity-20 text-white file:mr-4 file:py-1 file:px-4 file:rounded file:border-0 file:text-sm file:bg-white file:text-gray-700">
                    </div>

                    <button type="submit" class="w-full bg-white bg-opacity-20 text-white py-2 px-4 rounded text-sm hover:bg-opacity-30 transition-all">
                        <i class="fas fa-upload mr-2"></i>
                        Importer
                    </button>
                </form>
            </div>
        </div>

        <div class="absolute bottom-0 w-full p-6">
            <div class="flex items-center justify-between">
                <div class="flex items-center">
                    <i class="fas fa-user-circle text-white mr-2"></i>
                    <span class="text-white text-sm"><?php echo e($_SESSION['username']); ?></span>
                </div>
                <a href="logout.php" class="text-white hover:text-red-300 transition-colors" title="Déconnexion">
                    <i class="fas fa-sign-out-alt"></i>
                </a>
            </div>
        </div>
    </div>

    <!-- Main Content -->
    <div class="ml-64 min-h-screen">
        <!-- Header -->
        <header class="gradient-bg text-white py-8 px-8">
            <div class="flex justify-between items-center">
                <div>
                    <h1 class="text-3xl font-bold mb-2">Dashboard Urbain</h1>
                    <p class="text-blue-100">Analyse des données de <?php echo e(COMMUNE); ?> - Kinshasa</p>
                </div>
                <div class="text-right">
                    <p class="text-sm text-blue-100">Bienvenue, <?php echo e($_SESSION['username']); ?></p>
                    <p class="text-xs text-blue-200"><?php echo date('d/m/Y H:i'); ?></p>
                </div>
            </div>
        </header>

        <!-- Message de statut -->
        <?php if ($message): ?>
            <div class="mx-8 mt-6 p-4 rounded-lg <?php echo $message_type === 'success' ? 'bg-green-100 border border-green-400 text-green-700' : 'bg-red-100 border border-red-400 text-red-700'; ?>">
                <i class="fas <?php echo $message_type === 'success' ? 'fa-check-circle' : 'fa-exclamation-triangle'; ?> mr-2"></i>
                <?php echo e($message); ?>
            </div>
        <?php endif; ?>

        <!-- Content -->
        <div class="p-8">
            <!-- Vue d'ensemble -->
            <section id="overview" class="mb-12">
                <h2 class="text-2xl font-bold text-gray-800 mb-6">
                    <i class="fas fa-chart-pie mr-3 text-blue-600"></i>
                    Vue d'ensemble - <?php echo e(COMMUNE); ?>
                </h2>

                <!-- Cartes de métriques -->
                <div class="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
                    <?php foreach (SECTORS as $key => $sector): ?>
                        <div class="metric-card rounded-xl p-6 card-hover">
                            <div class="flex items-center justify-between mb-4">
                                <h3 class="text-lg font-semibold text-gray-800"><?php echo e($sector['label']); ?></h3>
                                <i class="fas <?php echo e($sector['icon'] . ' ' . $sector['color']); ?> text-2xl"></i>
                            </div>
                            <div class="space-y-3">
                                <?php foreach (METRICS[$key] as $metricKey => $metric): ?>
                                    <div class="flex justify-between">
                                        <span class="text-gray-600"><?php echo e($metric['label']); ?> :</span>
                                        <span class="font-semibold"><?php echo formatPercent($averages[$key][$metricKey]); ?></span>
                                    </div>
                                <?php endforeach; ?>
                            </div>
                        </div>
                    <?php endforeach; ?>
                </div>

                <!-- État des fichiers -->
                <div class="grid grid-cols-1 md:grid-cols-3 gap-6">
                    <?php foreach (SECTORS as $key => $sector): $info = $files[$key]; ?>
                        <div class="bg-white rounded-xl shadow-lg p-6">
                            <div class="flex items-center justify-between mb-4">
                                <h3 class="text-lg font-semibold text-gray-800">
                                    <i class="fas <?php echo e($sector['icon'] . ' ' . $sector['color']); ?> mr-2"></i>
                                    <?php echo e($sector['label']); ?>
                                </h3>
                                <span class="px-3 py-1 rounded-full text-xs font-semibold <?php echo $info['exists'] ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'; ?>">
                                    <?php echo $info['exists'] ? 'Disponible' : 'Manquant'; ?>
                                </span>
                            </div>
                            <?php if ($info['exists']): ?>
                                <div class="space-y-2 text-sm text-gray-600">
                                    <div class="flex justify-between">
                                        <span>Fichier :</span>
                                        <span class="font-semibold"><?php echo e(DATA_FILES[$key]); ?></span>
                                    </div>
                                    <div class="flex justify-between">
                                        <span>Enregistrements :</span>
                                        <span class="font-semibold"><?php echo $info['rows']; ?></span>
                                    </div>
                                    <div class="flex justify-between">
                                        <span>Taille :</span>
                                        <span class="font-semibold"><?php echo round($info['size'] / 1024, 1); ?> KB</span>
                                    </div>
                                    <div class="flex justify-between">
                                        <span>Modifié :</span>
                                        <span class="font-semibold"><?php echo e($info['modified']); ?></span>
                                    </div>
                                    <?php if ($info['communes']): ?>
                                        <div class="flex justify-between">
                                            <span>Communes :</span>
                                            <span class="font-semibold text-right ml-4">
                                                <?php
                                                    $shown = array_slice($info['communes'], 0, 4);
                                                    echo e(implode(', ', $shown));
                                                    if (count($info['communes']) > 4) {
                                                        echo ' +' . (count($info['communes']) - 4);
                                                    }
                                                ?>
                                            </span>
                                        </div>
                                        <?php if (!in_array(COMMUNE, $info['communes'], true) || count($info['communes']) > 1): ?>
                                            <p class="text-xs text-yellow-700 bg-yellow-50 rounded p-2 mt-2">
                                                <i class="fas fa-exclamation-triangle mr-1"></i>
                                                Ce fichier ne contient pas uniquement des données de <?php echo e(COMMUNE); ?>.
                                            </p>
                                        <?php endif; ?>
                                    <?php endif; ?>
                                </div>
                            <?php else: ?>
                                <p class="text-gray-500 text-sm">Aucun fichier CSV trouvé (<?php echo e(DATA_FILES[$key]); ?>)</p>
                            <?php endif; ?>
                        </div>
                    <?php endforeach; ?>
                </div>
            </section>

            <!-- Décisions -->
            <section id="decisions" class="mb-12">
                <h2 class="text-2xl font-bold text-gray-800 mb-6">
                    <i class="fas fa-clipboard-check mr-3 text-blue-600"></i>
                    Décisions
                </h2>

                <div class="grid grid-cols-1 md:grid-cols-3 gap-6">
                    <?php foreach (DECISIONS as $decision):
                        $sector = SECTORS[$decision['sector']];
                        $value = $averages[$decision['sector']][$decision['metric']];
                        list($badgeClass, $badgeLabel) = evaluateDecision($decision, $value);
                    ?>
                        <div class="bg-white rounded-xl shadow-lg p-6">
                            <div class="flex items-center justify-between">
                                <h3 class="text-lg font-semibold text-gray-800">
                                    <i class="fas <?php echo e($sector['icon'] . ' ' . $sector['color']); ?> mr-2"></i>
                                    <?php echo e($decision['title']); ?>
                                </h3>
                                <span class="px-3 py-1 rounded-full text-xs font-semibold whitespace-nowrap ml-2 <?php echo $badgeClass; ?>">
                                    <?php echo e($badgeLabel); ?>
                                </span>
                            </div>
                            <p class="text-sm text-gray-500 mt-3">Valeur moyenne : <span class="font-semibold"><?php echo formatPercent($value); ?></span></p>
                        </div>
                    <?php endforeach; ?>
                </div>
            </section>
        </div>
    </div>
</body>
</html>
