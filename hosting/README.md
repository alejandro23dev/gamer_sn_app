# Hosting de las fotos

Las fotos de las publicaciones no van a Supabase: la app las manda aquí y en la base de datos solo se guarda su dirección.
La guía completa (con la parte de la base de datos y de la app) está en el [README del proyecto](../README.md#publicaciones).

Requisitos: hosting con PHP 7.4 o superior con las extensiones `gd` y `curl` (`exif` es opcional y endereza las fotos
de la cámara) y HTTPS.

| Archivo | Para qué |
| --- | --- |
| `upload.php` | Recibe una foto de un jugador con sesión, la vuelve a dibujar como JPG y devuelve su dirección |
| `delete.php` | Borra una foto, solo si es de quien la pide |
| `cleanup.php` | Tarea nocturna (cron): borra las fotos que ya no están en ninguna publicación |
| `config.example.php` | Plantilla de `config.php` (que no se sube a GitHub) |
| `lib.php` | Código común |
| `.htaccess`, `uploads/.htaccess` | Cierran al público todo menos `upload.php`, `delete.php` y las imágenes; en `uploads` no se ejecuta nada |
