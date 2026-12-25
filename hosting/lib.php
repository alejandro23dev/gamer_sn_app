<?php
// Funciones comunes de upload.php, upload-video.php, delete.php y cleanup.php. No se sirve por web (ver .htaccess).

const UPLOADS_DIR = __DIR__ . '/uploads';
const DATA_DIR = __DIR__ . '/data';
/** Los videos a medio subir: dentro de data/, que no se ve desde fuera */
const PARTS_DIR = DATA_DIR . '/parts';

function config(): array
{
    static $config = null;
    if ($config === null) {
        $file = __DIR__ . '/config.php';
        if (!is_file($file)) {
            fail(500, 'not_configured');
        }
        $config = require $file;
    }
    return $config;
}

/** Responde en JSON y termina */
function respond(int $status, array $body): void
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    echo json_encode($body);
    exit;
}

function fail(int $status, string $code): void
{
    respond($status, ['ok' => false, 'error' => $code]);
}

/** Comprueba la sesión con Supabase y devuelve el id del jugador. Sin sesión válida, responde 401 */
function authenticate(): string
{
    $token = $_SERVER['HTTP_X_ACCESS_TOKEN'] ?? '';
    if ($token === '' || strlen($token) > 4096) {
        fail(401, 'unauthorized');
    }
    $config = config();
    $curl = curl_init(rtrim($config['supabase_url'], '/') . '/auth/v1/user');
    curl_setopt_array($curl, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => 8,
        CURLOPT_HTTPHEADER => ['apikey: ' . $config['supabase_key'], 'Authorization: Bearer ' . $token],
    ]);
    $body = curl_exec($curl);
    $status = curl_getinfo($curl, CURLINFO_HTTP_CODE);
    curl_close($curl);
    if ($body === false) {
        fail(502, 'auth_unreachable');
    }
    $user = json_decode((string) $body, true);
    $id = is_array($user) ? ($user['id'] ?? '') : '';
    if ($status !== 200 || !is_string($id) || !preg_match('/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/', $id)) {
        fail(401, 'unauthorized');
    }
    return $id;
}

function ensure_dir(string $dir): void
{
    if (!is_dir($dir) && !mkdir($dir, 0755, true) && !is_dir($dir)) {
        fail(500, 'storage_unavailable');
    }
}

/** Cierra data/ al público */
function protect_data(): void
{
    ensure_dir(DATA_DIR);
    if (!is_file(DATA_DIR . '/.htaccess')) {
        file_put_contents(DATA_DIR . '/.htaccess', "<IfModule mod_authz_core.c>\nRequire all denied\n</IfModule>\n<IfModule !mod_authz_core.c>\nDeny from all\n</IfModule>\n");
    }
}

/** Cuenta un uso de $key y dice si cabe en $max cada $window segundos. Se apoya en un archivo con bloqueo */
function allow(string $key, int $max, int $window): bool
{
    protect_data();
    $handle = fopen(DATA_DIR . '/' . preg_replace('/[^a-z0-9-]/i', '', $key) . '.json', 'c+');
    if (!$handle) {
        return false;
    }
    flock($handle, LOCK_EX);
    $times = json_decode((string) stream_get_contents($handle), true);
    $now = time();
    $times = array_values(array_filter(is_array($times) ? $times : [], function ($t) use ($now, $window) {
        return is_int($t) && $t > $now - $window;
    }));
    $allowed = count($times) < $max;
    if ($allowed) {
        $times[] = $now;
    }
    ftruncate($handle, 0);
    rewind($handle);
    fwrite($handle, json_encode($times));
    flock($handle, LOCK_UN);
    fclose($handle);
    return $allowed;
}

/** Carpeta de un jugador: solo su id, ya validado como UUID */
function user_dir(string $userId): string
{
    return UPLOADS_DIR . '/' . $userId;
}
