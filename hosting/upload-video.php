<?php
// Recibe el video de una publicación a trozos (así no depende del tope de subida de PHP y, si se corta, sigue por donde iba).
// Antes, la app sube su portada con upload.php: el video se guarda a su lado con el mismo nombre (<32 letras>.mp4), y quien
// borra la portada borra también el video.
//
// Petición: POST upload-video.php?name=<32 letras de la portada>&offset=<bytes ya subidos>&total=<bytes del video>, con el
// trozo tal cual en el cuerpo y la cabecera X-Access-Token (la sesión de Supabase del jugador).
// Respuesta: { "ok": true, "received": <bytes que ya están aquí> } y, con el último trozo, también "url".
require __DIR__ . '/lib.php';

const MAX_CHUNK = 4 * 1024 * 1024;

/**
 * Recorre las cajas de un MP4 entre $from y $to. Devuelve [tipo, inicio, inicio del contenido, fin] de cada una, o null si el
 * archivo está mal formado.
 */
function boxes($handle, int $from, int $to): ?array
{
    $list = [];
    while ($from + 8 <= $to && count($list) < 5000) {
        fseek($handle, $from);
        $head = fread($handle, 16);
        if (strlen($head) < 8) {
            return null;
        }
        $size = unpack('N', $head)[1];
        $start = $from + 8;
        if ($size === 1) {
            if (strlen($head) < 16) {
                return null;
            }
            $size = unpack('J', substr($head, 8))[1];
            $start = $from + 16;
        } elseif ($size === 0) {
            $size = $to - $from;
        }
        if ($size < $start - $from || $size > $to - $from) {
            return null;
        }
        $list[] = [substr($head, 4, 4), $from, $start, $from + $size];
        $from += $size;
    }
    return $list;
}

function find_box(array $boxes, string $type): ?array
{
    foreach ($boxes as $box) {
        if ($box[0] === $type) {
            return $box;
        }
    }
    return null;
}

/** Convierte en relleno las cajas de datos (ubicación, modelo del teléfono...). Mide lo mismo: el video no se mueve de sitio */
function wipe($handle, array $boxes): void
{
    foreach ($boxes as [$type, $from, $start, $end]) {
        if (!in_array($type, ['udta', 'meta', 'uuid'], true)) {
            continue;
        }
        fseek($handle, $from + 4);
        fwrite($handle, 'free');
        fseek($handle, $start);
        for ($left = $end - $start; $left > 0; $left -= 65536) {
            fwrite($handle, str_repeat("\0", min($left, 65536)));
        }
    }
}

/** Comprueba que es un MP4 de verdad, con video y que no pase de $maxSeconds, y le quita los datos personales */
function clean_video(string $path, int $maxSeconds): ?string
{
    $handle = fopen($path, 'r+b');
    if (!$handle) {
        return 'storage_unavailable';
    }
    try {
        $top = boxes($handle, 0, filesize($path));
        if (!$top || $top[0][0] !== 'ftyp') {
            return 'invalid_video';
        }
        $moov = find_box($top, 'moov');
        if (!$moov || !find_box($top, 'mdat')) {
            return 'invalid_video';
        }
        $inside = boxes($handle, $moov[2], $moov[3]);
        $header = $inside ? find_box($inside, 'mvhd') : null;
        if (!$header) {
            return 'invalid_video';
        }
        // la duración, en la cabecera: con números de 32 o de 64 bits según su versión
        fseek($handle, $header[2]);
        $data = fread($handle, 32);
        if (strlen($data) < 32) {
            return 'invalid_video';
        }
        $long = ord($data[0]) === 1;
        $scale = unpack('N', substr($data, $long ? 20 : 12, 4))[1];
        $length = $long ? unpack('J', substr($data, 24, 8))[1] : unpack('N', substr($data, 16, 4))[1];
        if ($scale < 1 || $length < 1) {
            return 'invalid_video';
        }
        if ($length / $scale > $maxSeconds) {
            return 'video_too_long';
        }
        $video = false;
        foreach ($inside as [$type, , $start, $end]) {
            if ($type !== 'trak') {
                continue;
            }
            $track = boxes($handle, $start, $end);
            $media = $track ? find_box($track, 'mdia') : null;
            $parts = $media ? boxes($handle, $media[2], $media[3]) : null;
            $kind = $parts ? find_box($parts, 'hdlr') : null;
            if (!$kind) {
                return 'invalid_video';
            }
            fseek($handle, $kind[2] + 8);
            $video = $video || fread($handle, 4) === 'vide';
            wipe($handle, $track);
        }
        if (!$video) {
            return 'invalid_video';
        }
        wipe($handle, $inside);
        wipe($handle, $top);
        return null;
    } finally {
        fclose($handle);
    }
}

/** Suma $size a las posiciones de los trozos del video que quedan detrás del índice al adelantarlo. null: está mal formado */
function shift_offsets(string $data, int $from, int $to, int $first, int $moov, int $size): ?string
{
    while ($from + 8 <= $to) {
        $length = unpack('N', substr($data, $from, 4))[1];
        $type = substr($data, $from + 4, 4);
        // dentro del índice no hay cajas de más de 4 GB (tamaño 1) ni sin final (tamaño 0)
        if ($length < 8 || $length > $to - $from) {
            return null;
        }
        $end = $from + $length;
        if (in_array($type, ['trak', 'mdia', 'minf', 'stbl'], true)) {
            $data = shift_offsets($data, $from + 8, $end, $first, $moov, $size);
            if ($data === null) {
                return null;
            }
        } elseif ($type === 'stco' || $type === 'co64') {
            [$width, $format] = $type === 'stco' ? [4, 'N'] : [8, 'J'];
            $count = $length >= 16 ? unpack('N', substr($data, $from + 12, 4))[1] : -1;
            if ($count < 0 || 16 + $count * $width > $length) {
                return null;
            }
            $table = '';
            foreach ($count ? unpack($format . '*', substr($data, $from + 16, $count * $width)) : [] as $offset) {
                $table .= pack($format, $offset >= $first && $offset < $moov ? $offset + $size : $offset);
            }
            $data = substr_replace($data, $table, $from + 16, $count * $width);
        }
        $from = $end;
    }
    return $data;
}

/**
 * Pone el índice (moov) delante del video: los móviles lo suelen dejar al final, y entonces el reproductor tiene que ir a buscarlo antes de
 * enseñar nada. Mide lo mismo. Si no puede, el archivo se queda como estaba, que también se ve
 */
function fast_start(string $path): void
{
    $handle = fopen($path, 'rb');
    if (!$handle) {
        return;
    }
    $copy = $path . '.fast.part'; // si se corta, lo borra cleanup.php
    $out = null;
    $done = false;
    try {
        $total = filesize($path);
        $top = boxes($handle, 0, $total);
        $moov = $top ? find_box($top, 'moov') : null;
        $mdat = $top ? find_box($top, 'mdat') : null;
        // ya está delante, va por fragmentos o es demasiado grande para la memoria
        if (!$moov || !$mdat || $moov[1] < $mdat[1] || find_box($top, 'moof') || $moov[3] - $moov[1] > 8 * 1024 * 1024) {
            return;
        }
        [, $from, $start, $end] = $moov;
        $size = $end - $from;
        fseek($handle, $from);
        $index = stream_get_contents($handle, $size);
        if (strlen($index) !== $size) {
            return;
        }
        $index = shift_offsets($index, $start - $from, $size, $mdat[1], $from, $size);
        $out = $index === null ? null : fopen($copy, 'wb');
        if (!$out) {
            return;
        }
        $piece = function (int $a, int $b) use ($handle, $out): bool {
            fseek($handle, $a);
            return $b === $a || stream_copy_to_stream($handle, $out, $b - $a) === $b - $a;
        };
        $done = $piece(0, $mdat[1]) && fwrite($out, $index) === $size && $piece($mdat[1], $from) && $piece($end, $total) && fflush($out);
    } finally {
        fclose($handle);
        if ($out) {
            fclose($out);
            if (!$done || !rename($copy, $path)) {
                @unlink($copy);
            }
        }
    }
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    fail(405, 'method_not_allowed');
}
$config = config();
$userId = authenticate();

// los valores por defecto sirven para un config.php de antes de que hubiera videos
$maxBytes = (int) ($config['max_video_bytes'] ?? 60 * 1024 * 1024);
$name = (string) ($_GET['name'] ?? '');
$offset = filter_var($_GET['offset'] ?? '', FILTER_VALIDATE_INT, ['options' => ['min_range' => 0]]);
$total = filter_var($_GET['total'] ?? '', FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
if (!preg_match('/^[a-f0-9]{32}$/', $name) || $offset === false || $total === false) {
    fail(400, 'invalid_request');
}
if ($total > $maxBytes) {
    fail(413, 'video_too_large');
}

$dir = user_dir($userId);
$final = $dir . '/' . $name . '.mp4';
$url = rtrim($config['upload_base_url'], '/') . '/' . $userId . '/' . $name . '.mp4';
if (!is_file($dir . '/' . $name . '.jpg')) {
    fail(400, 'no_cover');
}
if (is_file($final)) {
    // ya estaba entero: se perdió la última respuesta
    respond(200, ['ok' => true, 'received' => $total, 'url' => $url]);
}

ensure_dir(PARTS_DIR);
protect_data();
$path = PARTS_DIR . '/' . $userId . '-' . $name . '.part';
if (!is_file($path)) {
    if ($offset !== 0) {
        fail(409, 'restart');
    }
    if (count(glob($dir . '/*.mp4') ?: []) >= (int) ($config['max_videos_per_user'] ?? 50)) {
        fail(403, 'video_quota_exceeded');
    }
    if (!allow('video-' . $userId, (int) ($config['videos_per_hour'] ?? 6), 3600)) {
        fail(429, 'video_rate_limited');
    }
}

$chunk = file_get_contents('php://input', false, null, 0, MAX_CHUNK + 1);
if ($chunk === false || $chunk === '') {
    fail(400, 'no_file');
}
if (strlen($chunk) > MAX_CHUNK) {
    fail(413, 'chunk_too_large');
}

$part = fopen($path, 'c+b');
if (!$part) {
    fail(500, 'storage_unavailable');
}
flock($part, LOCK_EX);
$received = fstat($part)['size'];
// si este trozo ya estaba (o falta uno anterior) no se escribe: la app sigue desde donde se le dice
if ($offset === $received) {
    if ($received + strlen($chunk) > $total) {
        fail(400, 'invalid_request');
    }
    fseek($part, 0, SEEK_END);
    if (fwrite($part, $chunk) !== strlen($chunk) || !fflush($part)) {
        ftruncate($part, $received);
        fail(507, 'storage_unavailable');
    }
    $received += strlen($chunk);
}
if ($received < $total) {
    respond(200, ['ok' => true, 'received' => $received]);
}
flock($part, LOCK_UN);
fclose($part);

$problem = $received === $total ? clean_video($path, (int) ($config['max_video_seconds'] ?? 65)) : 'invalid_video';
if ($problem !== null) {
    @unlink($path);
    fail($problem === 'storage_unavailable' ? 500 : 415, $problem);
}
fast_start($path);
if (!rename($path, $final)) {
    fail(500, 'storage_unavailable');
}
@chmod($final, 0644);
respond(200, ['ok' => true, 'received' => $total, 'url' => $url]);
