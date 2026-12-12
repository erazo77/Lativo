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
```

El dominio debe usar HTTPS y redirigir `lativo.shop` a `https://www.lativo.shop`.
No publiques `.env`, `node_modules` ni una base de datos. MySQL debe aceptar conexiones solo desde el servidor de la aplicación.
