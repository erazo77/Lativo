# Publicar Lativo

Configura estas variables directamente en el panel del hosting; no subas el archivo `.env`:

```env
NODE_ENV=production
FRONTEND_ORIGIN=https://www.lativo.shop
DB_HOST=<host-privado-de-mysql>
DB_USER=<usuario-exclusivo-de-la-app>
DB_PASSWORD=<contrasena-segura>
DB_NAME=biggersneaker
PORT=<puerto-del-hosting>
ADMIN_LOGIN_MAX_ATTEMPTS=5
ADMIN_LOGIN_WINDOW_MS=900000
CLOUDINARY_CLOUD_NAME=<cloud_name>
CLOUDINARY_API_KEY=<api_key>
CLOUDINARY_API_SECRET=<api_secret>
CLOUDINARY_FOLDER=lativo
```

El dominio debe usar HTTPS y redirigir `lativo.shop` a `https://www.lativo.shop`.
No publiques `.env`, `node_modules` ni una base de datos. MySQL debe aceptar conexiones solo desde el servidor de la aplicación.

En producción, las credenciales de Cloudinary son obligatorias. Las nuevas imágenes, videos y logos se guardan en la carpeta `lativo`; los modelos 3D `.glb` siguen guardándose en `uploads/images/models/`.
Los archivos multimedia que ya estén guardados localmente no se migran automáticamente: conserva `uploads/` en un disco persistente hasta migrarlos a Cloudinary.
