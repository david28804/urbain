<?php
session_start();

// Point d'entrée principal de l'application
// Redirection vers le système d'authentification

// Si l'utilisateur est déjà connecté, rediriger vers le dashboard
if (isset($_SESSION['authenticated']) && $_SESSION['authenticated'] === true) {
    header("Location: dashboard.php");
    exit();
}

// Sinon, rediriger vers la page de connexion
header("Location: login.php");
exit();
?> 