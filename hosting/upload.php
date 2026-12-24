<?php
// Recibe UNA imagen de un jugador con sesión, la vuelve a dibujar como JPEG (así no puede esconder otra cosa dentro ni
// llevar datos de ubicación) y devuelve su dirección. La app la guarda en la base de datos; aquí no hay base de datos.
//
// Petición: POST multipart con el campo `image` y la cabecera X-Access-Token (la sesión de Supabase del jugador).
// Respuesta: { "ok": true, "url": "https://.../uploads/<jugador>/<32 letras>.jpg" } o { "ok": false, "error": "..." }
require __DIR__ . '/lib.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    fail(405, 'method_not_allowed');
}
$config = config();
$userId = authenticate();

if (!allow('upload-' . $userId, (int) $config['uploads_per_hour'], 3600)) {
    fail(429, 'rate_limited');
}

$file = $_FILES['image'] ?? null;
if (!$file || !is_array($file)) {
    fail(400, 'no_file');
}
if ($file['error'] === UPLOAD_ERR_INI_SIZE || $file['error'] === UPLOAD_ERR_FORM_SIZE) {
    fail(413, 'too_large');
}
if ($file['error'] !== UPLOAD_ERR_OK || !is_uploaded_file($file['tmp_name'])) {
    fail(400, 'upload_failed');
}
if ($file['size'] > (int) $config['max_upload_bytes']) {
    fail(413, 'too_large');
}

// El tipo se saca del contenido, nunca del nombre ni de lo que diga el teléfono
$info = @getimagesize($file['tmp_name']);
if (!$info || !in_array($info[2], [IMAGETYPE_JPEG, IMAGETYPE_PNG, IMAGETYPE_WEBP], true)) {
    fail(415, 'invalid_image');
}
// Una imagen pequeña en bytes puede ser enorme al abrirla: se limita antes de decodificarla
if ($info[0] < 1 || $info[1] < 1 || $info[0] * $info[1] > 40000000) {
    fail(413, 'too_large');
}

$source = null;
if ($info[2] === IMAGETYPE_JPEG) {
    $source = @imagecreatefromjpeg($file['tmp_name']);
} elseif ($info[2] === IMAGETYPE_PNG) {
    $source = @imagecreatefrompng($file['tmp_name']);
} elseif (function_exists('imagecreatefromwebp')) {
    $source = @imagecreatefromwebp($file['tmp_name']);
}
if (!$source) {
    fail(415, 'invalid_image');
}

// La orientación que dejó la cámara en los datos EXIF (que se pierden al volver a dibujar)
if ($info[2] === IMAGETYPE_JPEG && function_exists('exif_read_data')) {
    $exif = @exif_read_data($file['tmp_name']);
    $angle = [3 => 180, 6 => -90, 8 => 90][$exif['Orientation'] ?? 1] ?? 0;
    if ($angle !== 0) {
        $rotated = imagerotate($source, $angle, 0);
        if ($rotated) {
            imagedestroy($source);
            $source = $rotated;
        }
    }
}

$width = imagesx($source);
$height = imagesy($source);
$scale = min(1, (int) $config['max_side'] / max($width, $height));
$newWidth = max(1, (int) round($width * $scale));
$newHeight = max(1, (int) round($height * $scale));

// Sobre fondo blanco: un PNG con transparencia no se queda con el fondo negro del JPEG
$canvas = imagecreatetruecolor($newWidth, $newHeight);
imagefill($canvas, 0, 0, imagecolorallocate($canvas, 255, 255, 255));
imagecopyresampled($canvas, $source, 0, 0, 0, 0, $newWidth, $newHeight, $width, $height);
imagedestroy($source);

$dir = user_dir($userId);
ensure_dir($dir);
if (count(glob($dir . '/*.jpg') ?: []) >= (int) $config['max_files_per_user']) {
    fail(403, 'quota_exceeded');
}
$name = bin2hex(random_bytes(16)) . '.jpg';
$saved = imagejpeg($canvas, $dir . '/' . $name, (int) $config['jpeg_quality']);
imagedestroy($canvas);
if (!$saved) {
    fail(500, 'storage_unavailable');
}

respond(200, ['ok' => true, 'url' => rtrim($config['upload_base_url'], '/') . '/' . $userId . '/' . $name]);
