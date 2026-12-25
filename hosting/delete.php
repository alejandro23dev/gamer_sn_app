<?php
// Borra una imagen del jugador que la subió y, si es la portada de un video, también el video (cuando elimina su publicación o cuando falla al publicarla).
// Petición: POST con el campo `url` y la cabecera X-Access-Token. Solo se puede borrar lo de la carpeta de uno mismo.
require __DIR__ . '/lib.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    fail(405, 'method_not_allowed');
}
$config = config();
$userId = authenticate();

if (!allow('delete-' . $userId, 60, 3600)) {
    fail(429, 'rate_limited');
}

$url = (string) ($_POST['url'] ?? '');
$prefix = rtrim($config['upload_base_url'], '/') . '/' . $userId . '/';
if (strncmp($url, $prefix, strlen($prefix)) !== 0) {
    fail(400, 'invalid_url');
}
$name = substr($url, strlen($prefix));
if (!preg_match('/^[a-f0-9]{32}\.jpg$/', $name)) {
    fail(400, 'invalid_url');
}
$path = user_dir($userId) . '/' . $name;
if (is_file($path) && !unlink($path)) {
    // casi siempre son permisos: el usuario de PHP debe poder borrar en uploads/
    fail(500, 'delete_failed');
}
foreach ([preg_replace('/\.jpg$/', '.mp4', $path), PARTS_DIR . '/' . $userId . '-' . substr($name, 0, 32) . '.part'] as $video) {
    if (is_file($video) && !unlink($video)) {
        fail(500, 'delete_failed');
    }
}
respond(200, ['ok' => true]);
