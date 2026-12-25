<?php
// Copia este archivo como config.php y rellénalo. config.php NO se sube a GitHub (ver .gitignore) y el
// servidor no lo sirve por web (ver .htaccess).
return [
    // La dirección de tu proyecto en Supabase y su clave PUBLICABLE (la misma EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY de la app).
    // Nunca pongas aquí la clave secreta (service_role).
    'supabase_url' => 'https://TU-PROYECTO.supabase.co',
    'supabase_key' => 'sb_publishable_...',

    // Dónde se ven las imágenes subidas, con la barra final. Tiene que ser IGUAL que post_image_prefix() en db.sql
    'upload_base_url' => 'https://TU-DOMINIO.com/players/uploads/',

    // Lo máximo que acepta recibir (la app ya manda la foto reducida: suele pesar menos de 1 MB). PHP también tiene su
    // propio tope (upload_max_filesize y post_max_size en php.ini): el menor de los dos manda
    'max_upload_bytes' => 8 * 1024 * 1024,
    // Lado más largo de la imagen guardada, en píxeles, y calidad del JPEG (0-100)
    'max_side' => 1600,
    'jpeg_quality' => 82,
    // Cuántas imágenes puede subir un jugador por hora y cuántas puede tener guardadas a la vez
    'uploads_per_hour' => 15,
    'max_files_per_user' => 500,

    // Videos: lo que puede pesar uno (la app los manda comprimidos, a 720p), lo que puede durar (con algo de margen: la app deja
    // 60), cuántos puede subir un jugador por hora y cuántos puede tener guardados
    'max_video_bytes' => 60 * 1024 * 1024,
    'max_video_seconds' => 65,
    'videos_per_hour' => 6,
    'max_videos_per_user' => 50,

    // cleanup.php solo toca archivos con más horas que estas (por si se acaba de subir una y aún no se ha publicado)
    'cleanup_min_age_hours' => 24,
];
