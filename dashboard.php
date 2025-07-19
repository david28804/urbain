<?php
session_start();

// Vérification de l'authentification
if (!isset($_SESSION['authenticated']) || $_SESSION['authenticated'] !== true) {
    header("Location: login.php");
    exit();
}

$message = "";
$message_type = "";

// Initialisation des moyennes à zéro
$infra_averages = [
    'etat_route' => 0,
    'etat_batiment' => 0,
    'eau' => 0
];
$social_averages = [
    'taux_chomage' => 0,
    'acces_education' => 0,
    'acces_sante' => 0
];
$env_averages = [
    'zone_inondable' => 0,
    'pollution_sonore' => 0,
    'pollution_visuelle' => 0
];

// Traitement de l'upload de fichier CSV directement dans le dashboard
if ($_SERVER["REQUEST_METHOD"] == "POST" && isset($_FILES["csv_file"])) {
    $file = $_FILES["csv_file"];
    $sector = $_POST["sector"] ?? "";
    
    // Vérification du fichier
    if ($file["error"] == 0 && $file["type"] == "text/csv") {
        $filename = "";
        
        // Déterminer le nom du fichier selon le secteur
        switch ($sector) {
            case "infrastructure":
                $filename = "bandalungwa_infra.csv";
                break;
            case "social":
                $filename = "bandalungwa_social.csv";
                break;
            case "environnement":
                $filename = "bandalungwa_environnement.csv";
                break;
            default:
                $message = "Secteur invalide sélectionné.";
                $message_type = "error";
                break;
        }
        
        if ($filename) {
            // Déplacer le fichier uploadé
            if (move_uploaded_file($file["tmp_name"], $filename)) {
                $message = "Fichier CSV importé avec succès pour le secteur " . ucfirst($sector) . " !";
                $message_type = "success";
                // Calculer uniquement pour le secteur importé
                if ($sector === "infrastructure") {
                    $infra_averages = calculateAverages($filename) ?? $infra_averages;
                } elseif ($sector === "social") {
                    $social_averages = calculateAverages($filename) ?? $social_averages;
                } elseif ($sector === "environnement") {
                    $env_averages = calculateAverages($filename) ?? $env_averages;
                }
            } else {
                $message = "Erreur lors de l'import du fichier.";
                $message_type = "error";
            }
        }
    } else {
        $message = "Veuillez sélectionner un fichier CSV valide.";
        $message_type = "error";
    }
}

// Fonction pour calculer les moyennes des données CSV
function calculateAverages($filename) {
    if (!file_exists($filename)) {
        return null;
    }
    
    $data = array_map('str_getcsv', file($filename));
    $headers = array_shift($data);
    
    $averages = [];
    $counts = [];
    
    foreach ($data as $row) {
        if (count($row) >= count($headers)) {
            for ($i = 1; $i < count($headers) - 1; $i++) { // Exclure commune et adresse
                $key = $headers[$i];
                $value = $row[$i];
                
                if (!isset($averages[$key])) {
                    $averages[$key] = 0;
                    $counts[$key] = 0;
                }
                
                // Traitement spécial selon le type de données
                if (is_numeric($value)) {
                    $averages[$key] += floatval($value);
                    $counts[$key]++;
                } elseif ($value === 'true' || $value === 'false') {
                    $averages[$key] += ($value === 'true') ? 1 : 0;
                    $counts[$key]++;
                } elseif (in_array($value, ['bon', 'mauvais', 'accessible', 'non accessible'])) {
                    $averages[$key] += ($value === 'bon' || $value === 'accessible') ? 1 : 0;
                    $counts[$key]++;
                } elseif (in_array($value, ['Faible', 'Moyen', 'Élevé'])) {
                    $score = ($value === 'Faible') ? 1 : (($value === 'Moyen') ? 2 : 3);
                    $averages[$key] += $score;
                    $counts[$key]++;
                }
            }
        }
    }
    
    // Calcul des moyennes
    foreach ($averages as $key => $total) {
        if ($counts[$key] > 0) {
            $averages[$key] = $total / $counts[$key];
        }
    }
    
    return $averages;
}

// Fonction pour obtenir les informations sur les fichiers existants
function getFileInfo($filename) {
    if (file_exists($filename)) {
        $data = array_map('str_getcsv', file($filename));
        $rowCount = count($data) - 1; // Exclure l'en-tête
        $fileSize = filesize($filename);
        $lastModified = date("d/m/Y H:i", filemtime($filename));
        
        return [
            'exists' => true,
            'rows' => $rowCount,
            'size' => $fileSize,
            'modified' => $lastModified
        ];
    }
    return ['exists' => false];
}

// Informations sur les fichiers
$infra_info = getFileInfo('bandalungwa_infra.csv');
$social_info = getFileInfo('bandalungwa_social.csv');
$env_info = getFileInfo('bandalungwa_environnement.csv');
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
                        <select name="sector" required class="text-dark w-full px-3 py-2 text-sm rounded border-0 bg-white bg-opacity-20 text-white placeholder-white">
                            <option value="">-- Secteur --</option>
                            <option value="infrastructure">Infrastructure</option>
                            <option value="social">Social</option>
                            <option value="environnement">Environnement</option>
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
                    <span class="text-white text-sm"><?php echo htmlspecialchars($_SESSION['username']); ?></span>
                </div>
                <a href="logout.php" class="text-white hover:text-red-300 transition-colors">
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
                    <p class="text-blue-100">Analyse des données de Bandalungwa - Kinshasa</p>
                </div>
                <div class="text-right">
                    <p class="text-sm text-blue-100">Bienvenue, <?php echo htmlspecialchars($_SESSION['username']); ?></p>
                    <p class="text-xs text-blue-200"><?php echo date('d/m/Y H:i'); ?></p>
                </div>
            </div>
        </header>

        <!-- Message de statut -->
        <?php if ($message): ?>
            <div class="mx-8 mt-6 p-4 rounded-lg <?php echo $message_type === 'success' ? 'bg-green-100 border border-green-400 text-green-700' : 'bg-red-100 border border-red-400 text-red-700'; ?>">
                <i class="fas <?php echo $message_type === 'success' ? 'fa-check-circle' : 'fa-exclamation-triangle'; ?> mr-2"></i>
                <?php echo htmlspecialchars($message); ?>
            </div>
        <?php endif; ?>

        <!-- Content -->
        <div class="p-8">
            <!-- Vue d'ensemble -->
            <section id="overview" class="mb-12">
                <h2 class="text-2xl font-bold text-gray-800 mb-6">
                    <i class="fas fa-chart-pie mr-3 text-blue-600"></i>
                    Vue d'ensemble - Bandalungwa
                </h2>
                
                <!-- Cartes de métriques (Top Row) -->
                <div class="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
                    <!-- Infrastructure Overview -->
                    <div class="metric-card rounded-xl p-6 card-hover">
                        <div class="flex items-center justify-between mb-4">
                            <h3 class="text-lg font-semibold text-gray-800">Infrastructure</h3>
                            <i class="fas fa-road text-2xl text-blue-600"></i>
                        </div>
                        <div class="space-y-3">
                            <div class="flex justify-between">
                                <span class="text-gray-600">Routes bonnes:</span>
                                <span class="font-semibold"><?php echo round($infra_averages['etat_route'] * 100, 1); ?>%</span>
                            </div>
                            <div class="flex justify-between">
                                <span class="text-gray-600">Bâtiments vétustes:</span>
                                <span class="font-semibold"><?php echo round((1 - $infra_averages['etat_batiment']) * 100, 1); ?>%</span>
                            </div>
                            <div class="flex justify-between">
                                <span class="text-gray-600">Accès eau:</span>
                                <span class="font-semibold"><?php echo round($infra_averages['eau'] * 100, 1); ?>%</span>
                            </div>
                        </div>
                    </div>

                    <!-- Social Overview -->
                    <div class="metric-card rounded-xl p-6 card-hover">
                        <div class="flex items-center justify-between mb-4">
                            <h3 class="text-lg font-semibold text-gray-800">Social</h3>
                            <i class="fas fa-users text-2xl text-green-600"></i>
                        </div>
                        <div class="space-y-3">
                            <div class="flex justify-between">
                                <span class="text-gray-600">Chômage:</span>
                                <span class="font-semibold"><?php echo round($social_averages['taux_chomage'], 1); ?>%</span>
                            </div>
                            <div class="flex justify-between">
                                <span class="text-gray-600">Éducation:</span>
                                <span class="font-semibold"><?php echo round($social_averages['acces_education'], 1); ?>%</span>
                            </div>
                            <div class="flex justify-between">
                                <span class="text-gray-600">Santé:</span>
                                <span class="font-semibold"><?php echo round($social_averages['acces_sante'], 1); ?>%</span>
                            </div>
                        </div>
                    </div>

                    <!-- Environment Overview -->
                    <div class="metric-card rounded-xl p-6 card-hover">
                        <div class="flex items-center justify-between mb-4">
                            <h3 class="text-lg font-semibold text-gray-800">Environnement</h3>
                            <i class="fas fa-leaf text-2xl text-orange-600"></i>
                        </div>
                        <div class="space-y-3">
                            <div class="flex justify-between">
                                <span class="text-gray-600">Zones inondables:</span>
                                <span class="font-semibold"><?php echo round($env_averages['zone_inondable'] * 100, 1); ?>%</span>
                            </div>
                            <div class="flex justify-between">
                                <span class="text-gray-600">Pollution sonore:</span>
                                <span class="font-semibold"><?php echo round($env_averages['pollution_sonore'] * 100, 1); ?>%</span>
                            </div>
                            <div class="flex justify-between">
                                <span class="text-gray-600">Pollution visuelle:</span>
                                <span class="font-semibold"><?php echo round($env_averages['pollution_visuelle'] * 100, 1); ?>%</span>
                            </div>
                        </div>
                    </div>
                </div>

                <!-- État des fichiers (Bottom Row) -->
                <div class="grid grid-cols-1 md:grid-cols-3 gap-6">
                    <!-- Infrastructure -->
                    <div class="bg-white rounded-xl shadow-lg p-6">
                        <div class="flex items-center justify-between mb-4">
                            <h3 class="text-lg font-semibold text-gray-800">
                                <i class="fas fa-road mr-2 text-blue-600"></i>
                                Infrastructure
                            </h3>
                            <span class="px-3 py-1 rounded-full text-xs font-semibold <?php echo $infra_info['exists'] ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'; ?>">
                                <?php echo $infra_info['exists'] ? 'Disponible' : 'Manquant'; ?>
                            </span>
                        </div>
                        <?php if ($infra_info['exists']): ?>
                            <div class="space-y-2 text-sm text-gray-600">
                                <div class="flex justify-between">
                                    <span>Enregistrements:</span>
                                    <span class="font-semibold"><?php echo $infra_info['rows']; ?></span>
                                </div>
                                <div class="flex justify-between">
                                    <span>Taille:</span>
                                    <span class="font-semibold"><?php echo round($infra_info['size'] / 1024, 1); ?> KB</span>
                                </div>
                                <div class="flex justify-between">
                                    <span>Modifié:</span>
                                    <span class="font-semibold"><?php echo $infra_info['modified']; ?></span>
                                </div>
                            </div>
                        <?php else: ?>
                            <p class="text-gray-500 text-sm">Aucun fichier CSV trouvé</p>
                        <?php endif; ?>
                    </div>

                    <!-- Social -->
                    <div class="bg-white rounded-xl shadow-lg p-6">
                        <div class="flex items-center justify-between mb-4">
                            <h3 class="text-lg font-semibold text-gray-800">
                                <i class="fas fa-users mr-2 text-green-600"></i>
                                Social
                            </h3>
                            <span class="px-3 py-1 rounded-full text-xs font-semibold <?php echo $social_info['exists'] ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'; ?>">
                                <?php echo $social_info['exists'] ? 'Disponible' : 'Manquant'; ?>
                            </span>
                        </div>
                        <?php if ($social_info['exists']): ?>
                            <div class="space-y-2 text-sm text-gray-600">
                                <div class="flex justify-between">
                                    <span>Enregistrements:</span>
                                    <span class="font-semibold"><?php echo $social_info['rows']; ?></span>
                                </div>
                                <div class="flex justify-between">
                                    <span>Taille:</span>
                                    <span class="font-semibold"><?php echo round($social_info['size'] / 1024, 1); ?> KB</span>
                                </div>
                                <div class="flex justify-between">
                                    <span>Modifié:</span>
                                    <span class="font-semibold"><?php echo $social_info['modified']; ?></span>
                                </div>
                            </div>
                        <?php else: ?>
                            <p class="text-gray-500 text-sm">Aucun fichier CSV trouvé</p>
                        <?php endif; ?>
                    </div>

                    <!-- Environnement -->
                    <div class="bg-white rounded-xl shadow-lg p-6">
                        <div class="flex items-center justify-between mb-4">
                            <h3 class="text-lg font-semibold text-gray-800">
                                <i class="fas fa-leaf mr-2 text-orange-600"></i>
                                Environnement
                            </h3>
                            <span class="px-3 py-1 rounded-full text-xs font-semibold <?php echo $env_info['exists'] ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'; ?>">
                                <?php echo $env_info['exists'] ? 'Disponible' : 'Manquant'; ?>
                            </span>
                        </div>
                        <?php if ($env_info['exists']): ?>
                            <div class="space-y-2 text-sm text-gray-600">
                                <div class="flex justify-between">
                                    <span>Enregistrements:</span>
                                    <span class="font-semibold"><?php echo $env_info['rows']; ?></span>
                                </div>
                                <div class="flex justify-between">
                                    <span>Taille:</span>
                                    <span class="font-semibold"><?php echo round($env_info['size'] / 1024, 1); ?> KB</span>
                                </div>
                                <div class="flex justify-between">
                                    <span>Modifié:</span>
                                    <span class="font-semibold"><?php echo $env_info['modified']; ?></span>
                                </div>
                            </div>
                        <?php else: ?>
                            <p class="text-gray-500 text-sm">Aucun fichier CSV trouvé</p>
                        <?php endif; ?>
                    </div>
                </div>
            </section>
        </div>
    </div>
</body>
</html> 