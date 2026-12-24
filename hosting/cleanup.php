<?php
// Limpieza: borra del disco las imágenes que ya no están en ninguna publicación (se eliminó la publicación o la cuenta, un
// moderador la quitó, se subió la foto pero no llegó a publicarse...). Pregunta a Supabase cuáles siguen en uso
// (función images_in_use de db.sql) con la clave publicable: aquí no hay ningún secreto.
//
// Se ejecuta SOLO desde la terminal o desde una tarea programada (cron) del hosting, por ejemplo cada noche:
//     php /ruta/a/hosting/cleanup.php
// Con --dry-run solo cuenta lo que borraría. Si fuera a borrar casi todo (señal de que upload_base_url no coincide con
// post_image_prefix() de db.sql), se detiene; con --force sigue igualmente.
require __DIR__ . '/lib.php';

if (PHP_SAPI !== 'cli') {
    http_response_code(403);
    exit;
}
$dry = in_array('--dry-run', $argv, true);
$force = in_array('--force', $argv, true);
$config = config();
$base = rtrim($config['upload_base_url'], '/') . '/';
$minAge = time() - (int) $config['cleanup_min_age_hours'] * 3600;

/** @return string[] direcciones que siguen en uso, o null si no se pudo saber */
function in_use(array $urls, array $config): ?array
{
    $curl = curl_init(rtrim($config['supabase_url'], '/') . '/rest/v1/rpc/images_in_use');
    curl_setopt_array($curl, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => 30,
        CURLOPT_POST => true,
        CURLOPT_POSTFIELDS => json_encode(['p_urls' => $urls]),
        CURLOPT_HTTPHEADER => [
            'Content-Type: application/json',
            'apikey: ' . $config['supabase_key'],
            'Authorization: Bearer ' . $config['supabase_key'],
        ],
    ]);
    $body = curl_exec($curl);
    $status = curl_getinfo($curl, CURLINFO_HTTP_CODE);
    curl_close($curl);
    $used = json_decode((string) $body, true);
    return $status === 200 && is_array($used) ? $used : null;
}

// los archivos con edad suficiente, por jugador
$candidates = [];
foreach (glob(UPLOADS_DIR . '/*', GLOB_ONLYDIR) ?: [] as $dir) {
    foreach (glob($dir . '/*.jpg') ?: [] as $path) {
        if (filemtime($path) < $minAge) {
            $candidates[$base . basename($dir) . '/' . basename($path)] = $path;
        }
    }
}
echo count($candidates) . " imágenes con más de {$config['cleanup_min_age_hours']} h.\n";

$unused = [];
foreach (array_chunk(array_keys($candidates), 200) as $chunk) {
    $used = in_use($chunk, $config);
    if ($used === null) {
        // sin respuesta fiable no se borra nada
        fwrite(STDERR, "No se pudo consultar a Supabase: no se borra nada.\n");
        exit(1);
    }
    foreach (array_diff($chunk, $used) as $url) {
        $unused[] = $url;
    }
}

if (!$force && count($candidates) >= 20 && count($unused) > count($candidates) * 0.8) {
    fwrite(STDERR, count($unused) . ' de ' . count($candidates) . " no están en uso: demasiadas. ¿Coincide upload_base_url con post_image_prefix() de db.sql? Para borrarlas igualmente, usa --force.\n");
    exit(1);
}

foreach ($unused as $url) {
    if (!$dry) {
        unlink($candidates[$url]);
    }
}
echo count($unused) . ($dry ? " se borrarían.\n" : " borradas.\n");

// carpetas de jugadores que se han quedado vacías
if (!$dry) {
    foreach (glob(UPLOADS_DIR . '/*', GLOB_ONLYDIR) ?: [] as $dir) {
        @rmdir($dir);
    }
}
