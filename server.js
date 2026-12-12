const express = require('express');
const mysql = require('mysql2/promise');
const cors = require('cors');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const cloudinary = require('cloudinary').v2;
require('dotenv').config({ path: path.join(__dirname, '.env') });

const app = express();
const PORT = Number(process.env.PORT || 3001);
const IS_PRODUCTION = process.env.NODE_ENV === 'production';
const CLOUDINARY_CLOUD_NAME = String(process.env.CLOUDINARY_CLOUD_NAME || '').trim();
const CLOUDINARY_API_KEY = String(process.env.CLOUDINARY_API_KEY || '').trim();
const CLOUDINARY_API_SECRET = String(process.env.CLOUDINARY_API_SECRET || '').trim();
const CLOUDINARY_FOLDER = String(process.env.CLOUDINARY_FOLDER || '').trim().replace(/^\/+|\/+$/g, '') || 'lativo';
const cloudinarySettings = [CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET];
const isCloudinaryConfigured = cloudinarySettings.every(Boolean);

if (cloudinarySettings.some(Boolean) && !isCloudinaryConfigured) {
  throw new Error('Configura CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY y CLOUDINARY_API_SECRET juntos');
}
if (IS_PRODUCTION && !isCloudinaryConfigured) {
  throw new Error('En producción debes configurar las credenciales de Cloudinary');
}
if (isCloudinaryConfigured) {
  cloudinary.config({
    cloud_name: CLOUDINARY_CLOUD_NAME,
    api_key: CLOUDINARY_API_KEY,
    api_secret: CLOUDINARY_API_SECRET,
    secure: true
  });
}

const FRONTEND_ORIGINS = new Set(
  String(process.env.FRONTEND_ORIGIN || '')
    .split(',')
    .map((origin) => origin.trim().replace(/\/$/, ''))
    .filter(Boolean)
);

if (IS_PRODUCTION && !FRONTEND_ORIGINS.size) {
  throw new Error('En producción debes definir FRONTEND_ORIGIN con el dominio público de la tienda');
}

function isAllowedFrontendOrigin(origin) {
  const normalizedOrigin = String(origin || '').replace(/\/$/, '');
  if (FRONTEND_ORIGINS.has(normalizedOrigin)) return true;
  return !IS_PRODUCTION && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(normalizedOrigin);
}

// Middleware
app.use(cors({
  origin(origin, callback) {
    // Las solicitudes del propio navegador sin cabecera Origin (navegación,
    // monitorización del hosting) no requieren CORS.
    if (!origin) return callback(null, true);
    return callback(null, isAllowedFrontendOrigin(origin));
  },
  credentials: true
}));
app.disable('x-powered-by');
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  if (IS_PRODUCTION) res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  next();
});
app.use(express.json());

// Estructura publicada del proyecto:
//   public/                 -> aplicación cliente
//   uploads/images/media/   -> imágenes, logos, videos, reels y renders
//   uploads/images/models/  -> modelos 3D
// La URL pública se conserva como /images/... para no acoplar la base de
// datos ni los clientes a la estructura física de carpetas.
const publicDirectory = path.join(__dirname, 'public');
const uploadsDirectory = path.join(__dirname, 'uploads');
const imagesDirectory = path.join(uploadsDirectory, 'images');
const modelsDirectory = path.join(imagesDirectory, 'models');
const mediaDirectory = path.join(imagesDirectory, 'media');
fs.mkdirSync(modelsDirectory, { recursive: true });
fs.mkdirSync(mediaDirectory, { recursive: true });

// Servir carpetas estaticas
app.get('/images/media/:filename', (req, res, next) => {
  const filename = path.basename(req.params.filename);
  const filePath = path.join(mediaDirectory, filename);
  if (!fs.existsSync(filePath)) return next();

  const header = Buffer.alloc(12);
  const fileDescriptor = fs.openSync(filePath, 'r');
  try {
    fs.readSync(fileDescriptor, header, 0, header.length, 0);
  } finally {
    fs.closeSync(fileDescriptor);
  }

  let contentType = '';
  if (header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff) contentType = 'image/jpeg';
  else if (header[0] === 0x89 && header.toString('ascii', 1, 4) === 'PNG') contentType = 'image/png';
  else if (header.toString('ascii', 0, 4) === 'RIFF' && header.toString('ascii', 8, 12) === 'WEBP') contentType = 'image/webp';
  else if (header.toString('ascii', 4, 8) === 'ftyp') contentType = 'video/mp4';
  else if (header[0] === 0x1a && header[1] === 0x45 && header[2] === 0xdf && header[3] === 0xa3) contentType = 'video/webm';

  if (!contentType) return next();
  res.type(contentType);
  res.sendFile(filePath);
});
app.get('/admin.html', async (req, res, next) => {
  try {
    if (!await getAdminFromRequest(req)) return res.redirect('/');
    res.sendFile(path.join(publicDirectory, 'admin.html'));
  } catch (error) {
    next(error);
  }
});
app.use(express.static(publicDirectory));
app.use('/images', express.static(imagesDirectory));
// Alias temporal para enlaces antiguos guardados antes de normalizar la BD.
app.use('/uploads/images', express.static(imagesDirectory));

app.get('/api/media/download', (req, res) => {
  const requestedFile = String(req.query.file || '');
  const filePath = getStoredMediaPath(requestedFile);

  if (!filePath || !fs.existsSync(filePath)) {
    return res.status(404).json({ error: 'Archivo no encontrado' });
  }
  res.download(filePath, path.basename(filePath));
});

const modelUpload = multer({
  storage: multer.diskStorage({
    destination: modelsDirectory,
    filename: (req, file, callback) => {
      const safeName = path.basename(file.originalname).toLowerCase().replace(/[^a-z0-9.]+/g, '-');
      callback(null, `${Date.now()}-${safeName}`);
    }
  }),
  limits: { fileSize: 150 * 1024 * 1024 },
  fileFilter: (req, file, callback) => {
    const extension = path.extname(file.originalname).toLowerCase();
    const allowed = ['.glb'];
    if (!allowed.includes(extension)) {
      return callback(new Error(`Archivo no válido: ${file.originalname}. Selecciona un modelo .glb`));
    }
    callback(null, true);
  }
});

const mediaUpload = multer({
  storage: isCloudinaryConfigured ? createCloudinaryStorage() : multer.diskStorage({
    destination: mediaDirectory,
    filename: (req, file, callback) => {
      const originalName = path.basename(file.originalname || 'media');
      const extension = path.extname(originalName).toLowerCase();
      const mimeExtension = (() => {
        const mime = file.mimetype || '';
        if (mime.includes('png')) return '.png';
        if (mime.includes('jpeg')) return '.jpg';
        if (mime.includes('webp')) return '.webp';
        if (mime.includes('avif')) return '.avif';
        if (mime.includes('mp4')) return '.mp4';
        if (mime.includes('webm')) return '.webm';
        if (mime.includes('quicktime')) return '.mov';
        return extension || '';
      })();
      const safeBase = originalName.replace(new RegExp(`${escapeRegExp(extension)}$`, 'i'), '').replace(/[^a-z0-9]+/gi, '-').toLowerCase() || 'media';
      callback(null, `${Date.now()}-${safeBase}${mimeExtension}`);
    }
  }),
  limits: { fileSize: 300 * 1024 * 1024 },
  fileFilter: (req, file, callback) => {
    const extension = path.extname(file.originalname).toLowerCase();
    const allowed = ['.jpg', '.jpeg', '.png', '.webp', '.avif', '.mp4', '.webm', '.mov'];
    const mimeAllowed = ['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'video/mp4', 'video/webm', 'video/quicktime'].includes(file.mimetype || '');
    if (!allowed.includes(extension) && !mimeAllowed) {
      return callback(new Error('Formato no permitido. Usa una imagen o video compatible.'));
    }
    callback(null, true);
  }
});

const logoUpload = multer({
  storage: isCloudinaryConfigured ? createCloudinaryStorage('image') : multer.diskStorage({
    destination: mediaDirectory,
    filename: (req, file, callback) => {
      const originalName = path.basename(file.originalname || 'logo');
      const extension = path.extname(originalName).toLowerCase();
      const safeBase = originalName.replace(new RegExp(`${escapeRegExp(extension)}$`, 'i'), '').replace(/[^a-z0-9]+/gi, '-').toLowerCase() || 'logo';
      callback(null, `${Date.now()}-${safeBase}${extension === '.jpeg' ? '.jpg' : extension}`);
    }
  }),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, callback) => {
    const extension = path.extname(file.originalname).toLowerCase();
    const allowedExtensions = ['.jpg', '.jpeg', '.png', '.webp', '.avif', '.gif'];
    const allowedMimes = ['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/gif'];
    if (!allowedExtensions.includes(extension) || !allowedMimes.includes(file.mimetype || '')) {
      return callback(new Error('El logo debe ser una imagen JPG, PNG, WEBP, AVIF o GIF.'));
    }
    callback(null, true);
  }
});

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function createCloudinaryStorage(forcedResourceType = '') {
  return {
    _handleFile(req, file, callback) {
      const isVideo = forcedResourceType === 'video'
        || (!forcedResourceType && (String(file.mimetype || '').startsWith('video/') || /\.(mp4|webm|mov)$/i.test(file.originalname)));
      const resourceType = forcedResourceType || (isVideo ? 'video' : 'image');
      const originalName = path.basename(file.originalname || 'media');
      const safeBase = path.basename(originalName, path.extname(originalName))
        .replace(/[^a-z0-9]+/gi, '-')
        .replace(/^-+|-+$/g, '')
        .toLowerCase() || 'media';
      const publicId = `${Date.now()}-${safeBase}-${crypto.randomBytes(6).toString('hex')}`;
      const uploadOptions = {
        folder: CLOUDINARY_FOLDER,
        public_id: publicId,
        resource_type: resourceType,
        overwrite: false
      };
      let completed = false;
      const finish = (error, result) => {
        if (completed) return;
        completed = true;
        if (error) return callback(error);
        if (!result?.secure_url || !result.public_id || !result.resource_type) {
          return callback(new Error('Cloudinary no devolvió los datos del archivo subido'));
        }
        callback(null, {
          filename: result.public_id,
          path: result.secure_url,
          url: result.secure_url,
          public_id: result.public_id,
          resource_type: result.resource_type,
          format: result.format,
          size: result.bytes
        });
      };

      try {
        const uploadStream = resourceType === 'video'
          ? cloudinary.uploader.upload_chunked_stream(uploadOptions, finish)
          : cloudinary.uploader.upload_stream(uploadOptions, finish);
        file.cloudinaryUploadStream = uploadStream;
        file.stream.once('error', (error) => {
          file.stream.unpipe(uploadStream);
          if (!uploadStream.destroyed) uploadStream.destroy(error);
          finish(error);
        });
        uploadStream.once('error', (error) => {
          file.stream.unpipe(uploadStream);
          finish(error);
        });
        file.stream.pipe(uploadStream);
      } catch (error) {
        finish(error);
      }
    },
    _removeFile(req, file, callback) {
      if (file.cloudinaryUploadStream && !file.cloudinaryUploadStream.destroyed) {
        file.stream.unpipe(file.cloudinaryUploadStream);
        file.cloudinaryUploadStream.destroy();
      }
      if (!file.public_id) return callback(null);
      cloudinary.uploader.destroy(file.public_id, { resource_type: file.resource_type }, (error) => callback(error));
    }
  };
}

// Configuración de la base de datos
const dbConfig = {
  host: process.env.DB_HOST || 'localhost',
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'biggersneaker',
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0
};

const pool = mysql.createPool(dbConfig);
const ADMIN_SESSION_COOKIE = IS_PRODUCTION ? '__Host-admin_session' : 'admin_session';
const ADMIN_SESSION_DAYS = 7;
const ADMIN_LOGIN_MAX_ATTEMPTS = Math.max(3, Math.min(20, Number(process.env.ADMIN_LOGIN_MAX_ATTEMPTS) || 5));
const ADMIN_LOGIN_WINDOW_MS = Math.max(60_000, Math.min(3_600_000, Number(process.env.ADMIN_LOGIN_WINDOW_MS) || 15 * 60 * 1000));
const loginFailures = new Map();
const DUMMY_PASSWORD_HASH = '$2b$12$7mWc4v7iLRgOt0ED4lm/ke2/UJoPZy0qI.brZKn7Vb0oMp9X6NeNe';
const PRODUCT_IMAGE_COLUMNS = ['image_1_url', 'image_2_url', 'image_3_url', 'image_4_url', 'image_5_url'];
const ADDITIONAL_IMAGE_COLUMNS = ['additional_image_1_url', 'additional_image_2_url', 'additional_image_3_url', 'additional_image_4_url', 'additional_image_5_url'];
const STORE_TYPES = {
  shoes: { label: 'Calzado', sizes: ['35', '36', '37', '38', '39', '40', '41', '42'], system: 'COL' },
  shirts: { label: 'Playeras', sizes: ['XS', 'S', 'M', 'L', 'XL', 'XXL'], system: 'TEXTIL' },
  pants: { label: 'Pantalones', sizes: ['28', '30', '32', '34', '36', '38', '40', '42'], system: 'CINTURA' },
  tech: { label: 'Tecnología', sizes: ['unidad'], system: 'UNIDAD' },
  fashion: { label: 'Moda y accesorios', sizes: ['unidad'], system: 'UNIDAD' },
  electronics: { label: 'Electrónica', sizes: ['unidad'], system: 'UNIDAD' },
  computers: { label: 'Computación', sizes: ['unidad'], system: 'UNIDAD' },
  phones: { label: 'Celulares y tablets', sizes: ['unidad'], system: 'UNIDAD' },
  audio: { label: 'Audio', sizes: ['unidad'], system: 'UNIDAD' },
  home: { label: 'Hogar', sizes: ['unidad'], system: 'UNIDAD' },
  furniture: { label: 'Muebles', sizes: ['unidad'], system: 'UNIDAD' },
  appliances: { label: 'Electrodomésticos', sizes: ['unidad'], system: 'UNIDAD' },
  beauty: { label: 'Belleza y cuidado personal', sizes: ['unidad'], system: 'UNIDAD' },
  health: { label: 'Salud', sizes: ['unidad'], system: 'UNIDAD' },
  sports: { label: 'Deportes y fitness', sizes: ['unidad'], system: 'UNIDAD' },
  toys: { label: 'Juguetes y juegos', sizes: ['unidad'], system: 'UNIDAD' },
  baby: { label: 'Bebés y niños', sizes: ['unidad'], system: 'UNIDAD' },
  automotive: { label: 'Automóviles y motocicletas', sizes: ['unidad'], system: 'UNIDAD' },
  tools: { label: 'Herramientas', sizes: ['unidad'], system: 'UNIDAD' },
  pets: { label: 'Mascotas', sizes: ['unidad'], system: 'UNIDAD' },
  groceries: { label: 'Alimentos y bebidas', sizes: ['unidad'], system: 'UNIDAD' },
  books: { label: 'Libros y papelería', sizes: ['unidad'], system: 'UNIDAD' },
  office: { label: 'Oficina', sizes: ['unidad'], system: 'UNIDAD' },
  jewelry: { label: 'Joyería y relojes', sizes: ['unidad'], system: 'UNIDAD' },
  garden: { label: 'Jardín', sizes: ['unidad'], system: 'UNIDAD' },
  travel: { label: 'Viajes', sizes: ['unidad'], system: 'UNIDAD' },
  services: { label: 'Servicios', sizes: ['unidad'], system: 'UNIDAD' },
  other: { label: 'Otros', sizes: ['unidad'], system: 'UNIDAD' }
};

function normalizeStoreType(value) {
  const storeType = String(value || '').trim().toLowerCase();
  return STORE_TYPES[storeType] ? storeType : 'shoes';
}

async function getStoreType() {
  const [rows] = await pool.query(
    'SELECT setting_value FROM app_settings WHERE setting_key = ?',
    ['store_type']
  );
  return normalizeStoreType(rows[0]?.setting_value);
}

function productImagesFromRow(product) {
  return PRODUCT_IMAGE_COLUMNS
    .map((column, index) => product[column] ? {
      id: index + 1,
      image_url: normalizeStoredMediaUrl(product[column]),
      alt_text: `Vista ${index + 1}`,
      display_order: index
    } : null)
    .filter(Boolean);
}

function additionalContentImagesFromRow(product) {
  return ADDITIONAL_IMAGE_COLUMNS
    .map((column, index) => product[column] ? {
      image_url: normalizeStoredMediaUrl(product[column]),
      alt_text: `Contenido adicional ${index + 1}`
    } : null)
    .filter((image) => image?.image_url);
}

function getProductPricePresentation(product) {
  const price = Number(product.price);
  const percentage = Math.min(100, Math.max(0, Math.floor(Number(product.promo_percentage) || 0)));
  const currency = String(product.currency || 'COP').toUpperCase();
  const precision = currency === 'COP' ? 0 : 2;
  const multiplier = 10 ** precision;
  const promotionActive = Boolean(Number(product.promo_enabled))
    && Number(product.promo_duration_seconds) > 0
    && percentage > 0
    && Number.isFinite(price);
  const discountAmount = promotionActive
    ? Math.round(price * (percentage / 100) * multiplier) / multiplier
    : 0;
  const originalPrice = promotionActive
    ? Math.round((price + discountAmount) * multiplier) / multiplier
    : price;

  return {
    promo_active: promotionActive,
    promo_discount_amount: discountAmount,
    promo_original_price: originalPrice
  };
}

async function normalizeLegacyMediaPaths() {
  try {
    for (const column of ['model_3d_url', ...PRODUCT_IMAGE_COLUMNS, ...ADDITIONAL_IMAGE_COLUMNS, 'video_url']) {
      await pool.query(
        `UPDATE products
         SET ${column} = REPLACE(REPLACE(${column}, '/uploads/images/', '/images/'), 'uploads/images/', '/images/')
         WHERE ${column} LIKE '%uploads/images/%'`
      );
      await pool.query(
        `UPDATE products
         SET ${column} = REPLACE(REPLACE(${column}, '/uploads/media/', '/images/media/'), 'uploads/media/', '/images/media/')
         WHERE ${column} LIKE '%uploads/media/%'`
      );
      await pool.query(
        `UPDATE products
         SET ${column} = REPLACE(REPLACE(${column}, '/uploads/models/', '/images/models/'), 'uploads/models/', '/images/models/')
         WHERE ${column} LIKE '%uploads/models/%'`
      );
    }

    console.log('Rutas legacy de media normalizadas a /images');
  } catch (error) {
    console.error('No se pudieron normalizar rutas legacy de media:', error.message);
  }
}

async function ensureMediaSchema() {
  try {
    await pool.query('ALTER TABLE products ADD COLUMN video_url VARCHAR(500) NULL');
    console.log('Columna video_url creada en products');
  } catch (error) {
    if (error.code !== 'ER_DUP_FIELDNAME') throw error;
  }
  for (let index = 1; index <= 5; index += 1) {
    try {
      await pool.query(`ALTER TABLE products ADD COLUMN image_${index}_url VARCHAR(500) NULL`);
    } catch (error) {
      if (error.code !== 'ER_DUP_FIELDNAME') throw error;
    }
  }
  for (const column of ADDITIONAL_IMAGE_COLUMNS) {
    try {
      await pool.query(`ALTER TABLE products ADD COLUMN ${column} VARCHAR(500) NULL`);
    } catch (error) {
      if (error.code !== 'ER_DUP_FIELDNAME') throw error;
    }
  }
  try {
    await pool.query('ALTER TABLE products ADD COLUMN additional_content_text TEXT NULL');
  } catch (error) {
    if (error.code !== 'ER_DUP_FIELDNAME') throw error;
  }
}

async function ensureProductPromoSchema() {
  const columns = [
    ['promo_duration_seconds', 'INT NOT NULL DEFAULT 0'],
    ['promo_percentage', 'INT NOT NULL DEFAULT 0'],
    ['promo_enabled', 'TINYINT(1) NOT NULL DEFAULT 0'],
    ['promo_started_at', 'DATETIME NULL'],
    ['free_shipping', 'TINYINT(1) NOT NULL DEFAULT 0']
  ];
  for (const [column, definition] of columns) {
    try {
      await pool.query(`ALTER TABLE products ADD COLUMN ${column} ${definition}`);
    } catch (error) {
      if (error.code !== 'ER_DUP_FIELDNAME') throw error;
    }
  }
}

async function ensureProductCategorySchema() {
  try {
    await pool.query('ALTER TABLE products ADD COLUMN category VARCHAR(40) NOT NULL DEFAULT \'shoes\'');
  } catch (error) {
    if (error.code !== 'ER_DUP_FIELDNAME') throw error;
  }
}

async function ensureProductProviderSchema() {
  const columns = [
    ['provider_name', 'VARCHAR(160) NULL'],
    ['provider_product_url', 'VARCHAR(1000) NULL'],
    ['provider_whatsapp', 'VARCHAR(30) NULL']
  ];
  for (const [column, definition] of columns) {
    try {
      await pool.query(`ALTER TABLE products ADD COLUMN ${column} ${definition}`);
    } catch (error) {
      if (error.code !== 'ER_DUP_FIELDNAME') throw error;
    }
  }
}

async function ensureSizesSchema() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS sizes (
      id INT AUTO_INCREMENT PRIMARY KEY,
      product_id INT NOT NULL,
      size_value VARCHAR(10) NOT NULL,
      size_system VARCHAR(20) DEFAULT 'COL',
      stock INT DEFAULT 0,
      sku VARCHAR(100),
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE,
      UNIQUE KEY unique_size (product_id, size_value),
      INDEX idx_product_id (product_id)
    )
  `);
}

async function ensureSettingsSchema() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS app_settings (
      setting_key VARCHAR(100) PRIMARY KEY,
      setting_value VARCHAR(500) NOT NULL,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    )
  `);
  await pool.query(
    'INSERT INTO app_settings (setting_key, setting_value) VALUES (?, ?) ON DUPLICATE KEY UPDATE setting_key = setting_key',
    ['whatsapp_number', '573000000000']
  );
  await pool.query(
    `INSERT INTO app_settings (setting_key, setting_value) VALUES
      ('store_name', ''),
      ('store_logo_url', ''),
      ('store_currency', 'COP'),
      ('store_type', 'shoes'),
      ('promo_duration_minutes', '167'),
      ('promo_duration_seconds', '10020'),
      ('promo_percentage', '30'),
      ('promo_enabled', '1'),
      ('promo_started_at', ?)
     ON DUPLICATE KEY UPDATE setting_key = setting_key`,
    [new Date().toISOString()]
  );
}

async function ensureAdminAuthSchema() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS admin_users (
      id INT AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(120) NOT NULL,
      email VARCHAR(160) NOT NULL UNIQUE,
      password_hash VARCHAR(255) NOT NULL,
      role VARCHAR(40) NOT NULL DEFAULT 'admin',
      active TINYINT(1) NOT NULL DEFAULT 1,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      last_login_at DATETIME NULL
    )
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS admin_sessions (
      token_hash CHAR(64) PRIMARY KEY,
      user_id INT NOT NULL,
      expires_at DATETIME NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES admin_users(id) ON DELETE CASCADE,
      INDEX idx_admin_sessions_expiry (expires_at),
      INDEX idx_admin_sessions_user (user_id)
    )
  `);

  const email = String(process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const password = String(process.env.ADMIN_PASSWORD || '');
  if (!email || !password) {
    console.warn('Autenticación admin: define ADMIN_EMAIL y ADMIN_PASSWORD para crear el primer administrador.');
    return;
  }
  if (password.length < 12) {
    throw new Error('ADMIN_PASSWORD debe tener al menos 12 caracteres');
  }
  const [existingUsers] = await pool.query('SELECT id FROM admin_users WHERE email = ?', [email]);
  if (!existingUsers.length) {
    const passwordHash = await bcrypt.hash(password, 12);
    await pool.query(
      'INSERT INTO admin_users (name, email, password_hash) VALUES (?, ?, ?)',
      [String(process.env.ADMIN_NAME || 'Administrador').trim().slice(0, 120) || 'Administrador', email, passwordHash]
    );
    console.log(`Administrador inicial creado: ${email}`);
  }
}

async function ensureOrdersSchema() {
  try {
    await pool.query('ALTER TABLE orders ADD COLUMN shipping_address VARCHAR(240) NULL AFTER customer_phone');
    console.log('Columna shipping_address creada en orders');
  } catch (error) {
    if (error.code !== 'ER_DUP_FIELDNAME') throw error;
  }
  try {
    await pool.query('ALTER TABLE orders ADD COLUMN customer_email VARCHAR(160) NULL AFTER shipping_address');
    console.log('Columna customer_email creada en orders');
  } catch (error) {
    if (error.code !== 'ER_DUP_FIELDNAME') throw error;
  }
  try {
    await pool.query('ALTER TABLE orders ADD COLUMN city VARCHAR(80) NULL AFTER customer_email');
    console.log('Columna city creada en orders');
  } catch (error) {
    if (error.code !== 'ER_DUP_FIELDNAME') throw error;
  }
  try {
    await pool.query('ALTER TABLE orders ADD COLUMN stock_applied TINYINT(1) NOT NULL DEFAULT 0 AFTER total_price');
    console.log('Columna stock_applied creada en orders');
  } catch (error) {
    if (error.code !== 'ER_DUP_FIELDNAME') throw error;
  }
}

async function ensureReviewsSchema() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS product_reviews (
      id INT AUTO_INCREMENT PRIMARY KEY,
      product_id INT NOT NULL,
      reviewer_name VARCHAR(100) NOT NULL,
      reviewer_email VARCHAR(160) NULL,
      rating TINYINT UNSIGNED NOT NULL,
      comment TEXT NOT NULL,
      status ENUM('pending', 'approved', 'rejected') NOT NULL DEFAULT 'pending',
      admin_note VARCHAR(500) NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE,
      INDEX idx_reviews_product_status (product_id, status, created_at),
      INDEX idx_reviews_status_created (status, created_at)
    )
  `);
}

// Cola persistente para que un fallo puntual del sistema de archivos no deje
// multimedia huérfana después de eliminar un producto.
async function ensureMediaCleanupSchema() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS media_cleanup_queue (
      media_url VARCHAR(500) PRIMARY KEY,
      attempts INT NOT NULL DEFAULT 0,
      last_error TEXT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    )
  `);
}

function normalizeWhatsAppNumber(value) {
  return String(value || '').replace(/\D/g, '');
}

function createProductSlug(name) {
  return String(name || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

function normalizeProviderInput(body) {
  const providerName = String(body.provider_name || '').trim();
  const rawUrl = String(body.provider_product_url || '').trim();
  const rawWhatsApp = String(body.provider_whatsapp || '').trim();
  const providerWhatsApp = normalizeWhatsAppNumber(rawWhatsApp);

  if (providerName.length > 160) return { error: 'El nombre del proveedor no puede superar 160 caracteres' };
  if (rawUrl.length > 1000) return { error: 'La URL del proveedor no puede superar 1000 caracteres' };
  if (rawWhatsApp && !/^\d{8,15}$/.test(providerWhatsApp)) {
    return { error: 'El WhatsApp del proveedor debe tener entre 8 y 15 dígitos e incluir el código de país' };
  }
  if ((rawUrl || providerWhatsApp) && !providerName) {
    return { error: 'Escribe el nombre del proveedor antes de guardar su enlace o WhatsApp' };
  }

  let providerProductUrl = '';
  if (rawUrl) {
    try {
      const url = new URL(rawUrl);
      if (!['http:', 'https:'].includes(url.protocol)) throw new Error('invalid protocol');
      providerProductUrl = url.toString();
    } catch {
      return { error: 'La URL del proveedor debe ser válida y comenzar con http:// o https://' };
    }
  }

  return { value: { providerName, providerProductUrl, providerWhatsApp } };
}

async function getProductDeletionImpact(connection, productId, { lockProduct = false } = {}) {
  const [products] = await connection.query(
    `SELECT id, name FROM products WHERE id = ?${lockProduct ? ' FOR UPDATE' : ''}`,
    [productId]
  );
  const product = products[0];
  if (!product) return null;

  const [[orders]] = await connection.query(
    'SELECT COUNT(*) AS total FROM orders WHERE product_id = ?',
    [product.id]
  );
  const [[reviews]] = await connection.query(
    'SELECT COUNT(*) AS total FROM product_reviews WHERE product_id = ?',
    [product.id]
  );

  return {
    productId: Number(product.id),
    productName: product.name,
    orderCount: Number(orders.total) || 0,
    reviewCount: Number(reviews.total) || 0
  };
}

function normalizeProductInput(body) {
  const name = String(body.name || '').trim();
  const generatedSlug = createProductSlug(name);
  const slug = String(body.slug || generatedSlug).trim().toLowerCase();
  const productId = String(body.product_id || slug).trim();
  const currency = String(body.currency || 'COP').trim().toUpperCase();
  const rawPriceInput = String(body.price ?? '').trim().replace(/\s/g, '');
  const rawPrice = currency === 'COP'
    ? rawPriceInput.replace(/[.,]/g, '')
    : rawPriceInput.replace(',', '.').replace(/[^\d.]/g, '');
  const parsedPrice = Number(rawPrice);
  const price = parsedPrice;
  const model3dUrl = normalizeStoredMediaUrl(body.model_3d_url);
  const imageUrls = PRODUCT_IMAGE_COLUMNS.map((column) => normalizeStoredMediaUrl(body[column]));
  const videoUrl = normalizeStoredMediaUrl(body.video_url);
  const additionalImageUrls = ADDITIONAL_IMAGE_COLUMNS.map((column) => normalizeStoredMediaUrl(body[column]));
  const additionalContentText = String(body.additional_content_text || '').trim().slice(0, 4000);
  const promoDurationSeconds = Math.floor(Number(body.promoDurationSeconds) || 0);
  const promoPercentage = Math.floor(Number(body.promoPercentage) || 0);
  const promoEnabled = body.promoEnabled === true || body.promoEnabled === 'true' || body.promoEnabled === 1 || body.promoEnabled === '1';
  const freeShipping = body.freeShipping === true || body.freeShipping === 'true' || body.freeShipping === 1 || body.freeShipping === '1';
  const category = STORE_TYPES[String(body.category || body.storeType || 'shoes').trim().toLowerCase()]
    ? String(body.category || body.storeType || 'shoes').trim().toLowerCase()
    : 'shoes';
  const provider = normalizeProviderInput(body);

  if (!productId || !name || !slug || !['COP', 'USD', 'EUR'].includes(currency) || !Number.isFinite(price) || price < 0) {
    return { error: 'Nombre y precio son obligatorios' };
  }
  if (!imageUrls.some(Boolean)) {
    return { error: 'Debes guardar al menos una imagen del producto' };
  }
  if (!Number.isSafeInteger(promoDurationSeconds) || promoDurationSeconds < 0 || promoDurationSeconds > 2592000) {
    return { error: 'La promoción del producto debe durar entre 1 segundo y 30 días, o estar desactivada' };
  }
  if (promoEnabled && promoDurationSeconds < 1) {
    return { error: 'Define una duración válida para activar la promoción del producto' };
  }
  if (provider.error) return provider;
  if (!Number.isSafeInteger(promoPercentage) || promoPercentage < 0 || promoPercentage > 100) {
    return { error: 'El descuento del producto debe estar entre 0% y 100%' };
  }

  return {
    value: {
      productId,
      name,
      slug,
      description: String(body.description || '').trim(),
      price,
      currency,
      model3dUrl: model3dUrl || '',
      imageUrls,
      videoUrl: videoUrl || '',
      additionalImageUrls,
      additionalContentText,
      ...provider.value,
      active: body.active === undefined ? 1 : (body.active ? 1 : 0)
      , category
      , promoDurationSeconds
      , promoPercentage
      , promoEnabled: promoEnabled ? 1 : 0
      , freeShipping: freeShipping ? 1 : 0
      , promoStartedAt: promoEnabled ? new Date() : null
    }
  };
}

function normalizeProductSizes(sizes) {
  if (!Array.isArray(sizes)) return [];
  return sizes.map((size) => ({
    sizeValue: String(size.size_value || '').trim(),
    stock: Math.floor(Number(size.stock))
  })).filter((size) =>
    size.sizeValue.length <= 10 &&
    Number.isSafeInteger(size.stock) &&
    size.stock >= 0
  );
}

async function replaceProductSizes(connection, productId, sizes) {
  const normalizedSizes = normalizeProductSizes(sizes);
  await connection.query('DELETE FROM sizes WHERE product_id = ?', [productId]);
  for (const size of normalizedSizes) {
    await connection.query(
      'INSERT INTO sizes (product_id, size_value, size_system, stock) VALUES (?, ?, ?, ?)',
      [productId, size.sizeValue, 'COL', size.stock]
    );
  }
}

function normalizeStoredMediaUrl(url) {
  if (!url) return '';

  const candidate = String(url).trim().replace(/\\/g, '/');
  if (/^https:\/\/res\.cloudinary\.com\//i.test(candidate)) return candidate;
  const withoutOrigin = candidate.replace(/^https?:\/\/[^/]+/i, '');
  const normalized = withoutOrigin.replace(/^\/+/, '');

  if (!normalized) return '';

  if (normalized.startsWith('uploads/images/models/')) {
    return `/${normalized.replace(/^uploads\/images\//, 'images/')}`;
  }

  if (normalized.startsWith('uploads/images/media/')) {
    return `/${normalized.replace(/^uploads\/images\//, 'images/')}`;
  }

  if (normalized.startsWith('uploads/models/')) {
    return `/${normalized.replace(/^uploads\//, 'images/')}`;
  }

  if (normalized.startsWith('uploads/media/')) {
    return `/${normalized.replace(/^uploads\//, 'images/')}`;
  }

  if (normalized.startsWith('images/models/') || normalized.startsWith('/images/models/')) {
    return `/${normalized.replace(/^\/+/, '')}`;
  }

  if (normalized.startsWith('images/media/') || normalized.startsWith('/images/media/')) {
    return `/${normalized.replace(/^\/+/, '')}`;
  }

  if (normalized.startsWith('images/')) {
    return `/${normalized}`;
  }

  return `/${normalized}`;
}

function getCloudinaryAsset(url) {
  if (!isCloudinaryConfigured) return null;

  let parsedUrl;
  try {
    parsedUrl = new URL(String(url || ''));
  } catch {
    return null;
  }
  if (parsedUrl.protocol !== 'https:' || parsedUrl.hostname !== 'res.cloudinary.com') return null;

  const segments = parsedUrl.pathname.split('/').filter(Boolean);
  if (segments[0] !== CLOUDINARY_CLOUD_NAME) return null;
  const resourceType = segments[1];
  if (!['image', 'video', 'raw'].includes(resourceType)) return null;

  const uploadIndex = segments.indexOf('upload');
  if (uploadIndex < 0) return null;
  const versionIndex = segments.findIndex((segment, index) => index > uploadIndex && /^v\d+$/.test(segment));
  if (versionIndex < 0) return null;

  const publicIdSegments = segments.slice(versionIndex + 1);
  if (!publicIdSegments.length) return null;
  const lastSegment = publicIdSegments[publicIdSegments.length - 1];
  publicIdSegments[publicIdSegments.length - 1] = lastSegment.replace(/\.[^.]+$/, '');
  const publicId = publicIdSegments.join('/');
  if (!publicId) return null;

  return { publicId, resourceType };
}

function isValidStoreLogoUrl(url) {
  if (url.startsWith('/images/media/')) {
    return /\.(jpg|jpeg|png|webp|avif|gif)$/i.test(url);
  }

  const cloudinaryAsset = getCloudinaryAsset(url);
  return cloudinaryAsset?.resourceType === 'image'
    && /\.(jpg|jpeg|png|webp|avif|gif)$/i.test(new URL(url).pathname);
}

function getProductMediaUrls(product) {
  return [...new Set([
    product.model_3d_url,
    ...PRODUCT_IMAGE_COLUMNS.map((column) => product[column]),
    ...ADDITIONAL_IMAGE_COLUMNS.map((column) => product[column]),
    product.video_url
  ].map(normalizeStoredMediaUrl).filter(Boolean))];
}

function getStoredMediaPath(url) {
  const normalized = normalizeStoredMediaUrl(url);
  if (!normalized) return null;
  const relativePath = normalized.replace(/^\/+/, '');
  if (!relativePath.startsWith('images/')) return null;

  const filePath = path.resolve(uploadsDirectory, relativePath);
  const allowedRoots = [modelsDirectory, mediaDirectory];
  return allowedRoots.some((root) => filePath.startsWith(`${path.resolve(root)}${path.sep}`)) ? filePath : null;
}

async function isMediaUrlStillReferenced(mediaUrl) {
  const [products] = await pool.query(
    `SELECT model_3d_url, ${PRODUCT_IMAGE_COLUMNS.join(', ')}, ${ADDITIONAL_IMAGE_COLUMNS.join(', ')}, video_url FROM products`
  );
  if (products.some((product) => getProductMediaUrls(product).includes(mediaUrl))) return true;

  const [settings] = await pool.query(
    'SELECT setting_value FROM app_settings WHERE setting_key = ?',
    ['store_logo_url']
  );
  return settings.some((setting) => normalizeStoredMediaUrl(setting.setting_value) === mediaUrl);
}

async function queueUnreferencedProductMedia(connection, product) {
  const mediaUrls = getProductMediaUrls(product);
  const [remainingProducts] = await connection.query(
    `SELECT model_3d_url, ${PRODUCT_IMAGE_COLUMNS.join(', ')}, ${ADDITIONAL_IMAGE_COLUMNS.join(', ')}, video_url FROM products`
  );
  const referencedUrls = new Set(remainingProducts.flatMap(getProductMediaUrls));
  const [settings] = await connection.query(
    'SELECT setting_value FROM app_settings WHERE setting_key = ?',
    ['store_logo_url']
  );
  settings.forEach((setting) => {
    const logoUrl = normalizeStoredMediaUrl(setting.setting_value);
    if (logoUrl) referencedUrls.add(logoUrl);
  });
  const orphanedUrls = mediaUrls.filter((url) => (
    !referencedUrls.has(url) && (getStoredMediaPath(url) || getCloudinaryAsset(url))
  ));

  for (const mediaUrl of orphanedUrls) {
    await connection.query(
      `INSERT INTO media_cleanup_queue (media_url) VALUES (?)
       ON DUPLICATE KEY UPDATE last_error = NULL`,
      [mediaUrl]
    );
  }

  return {
    queued: orphanedUrls.length,
    shared: mediaUrls.length - orphanedUrls.length,
    urls: orphanedUrls
  };
}

async function processMediaCleanupQueue(targetUrls = null) {
  const normalizedTargets = Array.isArray(targetUrls)
    ? [...new Set(targetUrls.map(normalizeStoredMediaUrl).filter(Boolean))]
    : [];
  const [entries] = normalizedTargets.length
    ? await pool.query('SELECT media_url FROM media_cleanup_queue WHERE media_url IN (?)', [normalizedTargets])
    : await pool.query('SELECT media_url FROM media_cleanup_queue ORDER BY created_at ASC LIMIT 100');
  const result = { removed: 0, pending: 0, skippedShared: 0 };

  for (const entry of entries) {
    const mediaUrl = normalizeStoredMediaUrl(entry.media_url);
    if (await isMediaUrlStillReferenced(mediaUrl)) {
      await pool.query('DELETE FROM media_cleanup_queue WHERE media_url = ?', [entry.media_url]);
      result.skippedShared += 1;
      continue;
    }

    const cloudinaryAsset = getCloudinaryAsset(mediaUrl);
    const filePath = getStoredMediaPath(mediaUrl);
    if (!cloudinaryAsset && !filePath) {
      await pool.query('DELETE FROM media_cleanup_queue WHERE media_url = ?', [entry.media_url]);
      continue;
    }

    try {
      if (cloudinaryAsset) {
        const deletion = await cloudinary.uploader.destroy(cloudinaryAsset.publicId, {
          resource_type: cloudinaryAsset.resourceType,
          invalidate: true
        });
        if (!['ok', 'not found'].includes(deletion.result)) {
          throw new Error(`Cloudinary respondió: ${deletion.result || 'resultado desconocido'}`);
        }
      } else {
        await fs.promises.unlink(filePath);
      }
      result.removed += 1;
    } catch (error) {
      if (error.code !== 'ENOENT') {
        await pool.query(
          'UPDATE media_cleanup_queue SET attempts = attempts + 1, last_error = ? WHERE media_url = ?',
          [error.message.slice(0, 1000), entry.media_url]
        );
        result.pending += 1;
        continue;
      }
    }
    await pool.query('DELETE FROM media_cleanup_queue WHERE media_url = ?', [entry.media_url]);
  }

  return result;
}

async function removeUnusedStoreLogo(url) {
  const mediaUrl = normalizeStoredMediaUrl(url);
  const filePath = getStoredMediaPath(mediaUrl);
  const cloudinaryAsset = getCloudinaryAsset(mediaUrl);
  if (!mediaUrl || (!filePath && !cloudinaryAsset)) return;

  const [settingReferences] = await pool.query(
    'SELECT setting_key FROM app_settings WHERE setting_value = ?',
    [mediaUrl]
  );
  if (settingReferences.length || await isMediaUrlStillReferenced(mediaUrl)) return;

  try {
    if (cloudinaryAsset) {
      const deletion = await cloudinary.uploader.destroy(cloudinaryAsset.publicId, {
        resource_type: cloudinaryAsset.resourceType,
        invalidate: true
      });
      if (!['ok', 'not found'].includes(deletion.result)) {
        throw new Error(`Cloudinary respondió: ${deletion.result || 'resultado desconocido'}`);
      }
    } else {
      await fs.promises.unlink(filePath);
    }
  } catch (error) {
    if (error.code !== 'ENOENT') console.error('No se pudo eliminar el logo anterior:', error.message);
  }
}

function parseCookies(request) {
  return Object.fromEntries(String(request.headers.cookie || '')
    .split(';')
    .map((part) => part.trim().split('='))
    .filter(([name, value]) => name && value)
    .map(([name, ...value]) => [name, decodeURIComponent(value.join('='))]));
}

function hashAdminSessionToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function isBcryptHash(value) {
  return /^\$2[aby]\$\d{2}\$/.test(String(value || ''));
}

async function verifyAdminPassword(password, storedPasswordHash) {
  const storedValue = String(storedPasswordHash || '');
  if (isBcryptHash(storedValue)) return bcrypt.compare(password, storedValue);

  // Compatibilidad de una sola vez con instalaciones antiguas que guardaban
  // la contraseña sin hash. Tras una validación correcta se reemplaza por bcrypt.
  const candidate = Buffer.from(password);
  const legacyValue = Buffer.from(storedValue);
  return candidate.length === legacyValue.length && crypto.timingSafeEqual(candidate, legacyValue);
}

function setAdminSessionCookie(response, token, maxAgeSeconds = ADMIN_SESSION_DAYS * 24 * 60 * 60) {
  const secure = IS_PRODUCTION ? '; Secure' : '';
  response.setHeader(
    'Set-Cookie',
    `${ADMIN_SESSION_COOKIE}=${encodeURIComponent(token)}; Max-Age=${maxAgeSeconds}; Path=/; HttpOnly; SameSite=Lax${secure}`
  );
}

function getLoginRateLimit(email) {
  const failure = loginFailures.get(email);
  if (!failure) return null;
  const now = Date.now();
  if (now >= failure.resetAt) {
    loginFailures.delete(email);
    return null;
  }
  if (failure.count < ADMIN_LOGIN_MAX_ATTEMPTS) return null;
  return Math.ceil((failure.resetAt - now) / 1000);
}

function recordLoginFailure(email) {
  const now = Date.now();
  const current = loginFailures.get(email);
  const failure = !current || now >= current.resetAt
    ? { count: 1, resetAt: now + ADMIN_LOGIN_WINDOW_MS }
    : { count: current.count + 1, resetAt: current.resetAt };
  loginFailures.set(email, failure);
}

async function getAdminFromRequest(request) {
  const token = parseCookies(request)[ADMIN_SESSION_COOKIE];
  if (!token) return null;
  const tokenHash = hashAdminSessionToken(token);
  const [rows] = await pool.query(
    `SELECT u.id, u.name, u.email, u.role
     FROM admin_sessions s
     INNER JOIN admin_users u ON u.id = s.user_id
     WHERE s.token_hash = ? AND s.expires_at > NOW() AND u.active = 1`,
    [tokenHash]
  );
  return rows[0] || null;
}

async function requireAdminSession(request, response, next) {
  try {
    const admin = await getAdminFromRequest(request);
    if (!admin) return response.status(401).json({ error: 'Debes iniciar sesión como administrador' });
    request.admin = admin;
    next();
  } catch (error) {
    console.error('Error validando sesión administrativa:', error);
    response.status(500).json({ error: 'No se pudo validar la sesión administrativa' });
  }
}

app.post('/api/admin/auth/login', async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  if (!email || !password) return res.status(400).json({ error: 'Ingresa correo y contraseña' });
  const retryAfterSeconds = getLoginRateLimit(email);
  if (retryAfterSeconds) {
    res.setHeader('Retry-After', String(retryAfterSeconds));
    return res.status(429).json({ error: 'Demasiados intentos. Espera unos minutos antes de volver a intentar.' });
  }

  try {
    const [users] = await pool.query(
      'SELECT id, name, email, role, password_hash FROM admin_users WHERE email = ? AND active = 1 LIMIT 1',
      [email]
    );
    const user = users[0];
    const passwordIsValid = await verifyAdminPassword(password, user?.password_hash || DUMMY_PASSWORD_HASH);
    if (!user || !passwordIsValid) {
      recordLoginFailure(email);
      return res.status(401).json({ error: 'Correo o contraseña incorrectos' });
    }

    loginFailures.delete(email);

    if (!isBcryptHash(user.password_hash)) {
      await pool.query(
        'UPDATE admin_users SET password_hash = ? WHERE id = ?',
        [await bcrypt.hash(password, 12), user.id]
      );
      console.log(`Contraseña administrativa migrada de forma segura: ${user.email}`);
    }

    const token = crypto.randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + ADMIN_SESSION_DAYS * 24 * 60 * 60 * 1000);
    await pool.query(
      'INSERT INTO admin_sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)',
      [hashAdminSessionToken(token), user.id, expiresAt]
    );
    await pool.query('UPDATE admin_users SET last_login_at = NOW() WHERE id = ?', [user.id]);
    await pool.query('DELETE FROM admin_sessions WHERE expires_at <= NOW()');
    setAdminSessionCookie(res, token);
    res.json({ authenticated: true, admin: { id: user.id, name: user.name, email: user.email, role: user.role } });
  } catch (error) {
    console.error('Error iniciando sesión administrativa:', error);
    res.status(500).json({ error: 'No se pudo iniciar sesión' });
  }
});

app.get('/api/admin/auth/me', async (req, res) => {
  try {
    const admin = await getAdminFromRequest(req);
    if (!admin) return res.status(401).json({ authenticated: false });
    res.json({ authenticated: true, admin });
  } catch (error) {
    console.error('Error consultando sesión administrativa:', error);
    res.status(500).json({ error: 'No se pudo consultar la sesión' });
  }
});

app.post('/api/admin/auth/logout', async (req, res) => {
  try {
    const token = parseCookies(req)[ADMIN_SESSION_COOKIE];
    if (token) await pool.query('DELETE FROM admin_sessions WHERE token_hash = ?', [hashAdminSessionToken(token)]);
    setAdminSessionCookie(res, '', 0);
    res.json({ authenticated: false });
  } catch (error) {
    console.error('Error cerrando sesión administrativa:', error);
    res.status(500).json({ error: 'No se pudo cerrar sesión' });
  }
});

app.use('/api/admin', (req, res, next) => {
  if (req.path.startsWith('/auth/')) return next();
  return requireAdminSession(req, res, next);
});

app.post('/api/admin/users', async (req, res) => {
  const name = String(req.body.name || '').trim();
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  if (name.length < 2 || name.length > 120) return res.status(400).json({ error: 'El nombre debe tener entre 2 y 120 caracteres' });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || email.length > 160) return res.status(400).json({ error: 'Ingresa un correo electrónico válido' });
  if (password.length < 12 || password.length > 200) return res.status(400).json({ error: 'La contraseña debe tener entre 12 y 200 caracteres' });

  try {
    const passwordHash = await bcrypt.hash(password, 12);
    await pool.query(
      'INSERT INTO admin_users (name, email, password_hash) VALUES (?, ?, ?)',
      [name, email, passwordHash]
    );
    res.status(201).json({ success: true, admin: { name, email, role: 'admin' } });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'Ya existe un administrador con ese correo' });
    console.error('Error creando administrador:', error);
    res.status(500).json({ error: 'No se pudo crear el administrador' });
  }
});

// ==================== ADMINISTRACION DE PRODUCTOS ====================
app.post('/api/admin/upload-model', (req, res) => {
  modelUpload.single('model')(req, res, (error) => {
    if (error) {
      const message = error.code === 'LIMIT_FILE_SIZE'
        ? 'El modelo supera el límite de 150 MB'
        : error.message;
      return res.status(400).json({ error: message });
    }
    if (!req.file) return res.status(400).json({ error: 'Debes seleccionar un archivo .glb' });
    res.status(201).json({ url: `/images/models/${req.file.filename}`, filename: req.file.originalname });
  });
});

app.post('/api/admin/upload-media', (req, res) => {
  mediaUpload.single('media')(req, res, (error) => {
    if (error) {
      if (error.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({ error: 'El archivo supera el límite de 300 MB' });
      }
      if (error instanceof multer.MulterError || error.message.startsWith('Formato no permitido')) {
        return res.status(400).json({ error: error.message });
      }
      console.error('Error subiendo contenido multimedia:', error.message);
      return res.status(isCloudinaryConfigured ? 502 : 500).json({
        error: isCloudinaryConfigured
          ? 'No se pudo subir el archivo a Cloudinary'
          : error.message
      });
    }
    const uploadedFile = req.file;
    if (!uploadedFile) {
      console.error('Subida media sin archivo:', req.headers['content-type']);
      return res.status(400).json({ error: 'Debes seleccionar una imagen o video' });
    }
    const extension = path.extname(uploadedFile.originalname).toLowerCase();
    const type = uploadedFile.resource_type === 'video' || ['.mp4', '.webm', '.mov'].includes(extension)
      ? 'video'
      : 'image';
    const url = uploadedFile.url || `/images/media/${uploadedFile.filename}`;
    res.status(201).json({ url, type, filename: uploadedFile.originalname });
  });
});

app.post('/api/admin/upload-store-logo', (req, res) => {
  logoUpload.single('logo')(req, res, (error) => {
    if (error) {
      if (error.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({ error: 'El logo supera el límite de 10 MB' });
      }
      if (error instanceof multer.MulterError || error.message.startsWith('El logo debe ser')) {
        return res.status(400).json({ error: error.message });
      }
      console.error('Error subiendo logo de tienda:', error.message);
      return res.status(isCloudinaryConfigured ? 502 : 500).json({
        error: isCloudinaryConfigured
          ? 'No se pudo subir el logo a Cloudinary'
          : error.message
      });
    }
    if (!req.file) return res.status(400).json({ error: 'Selecciona una imagen para el logo' });
    res.status(201).json({
      url: req.file.url || `/images/media/${req.file.filename}`,
      filename: req.file.originalname
    });
  });
});

app.get('/api/admin/products', async (req, res) => {
  try {
    const [products] = await pool.query('SELECT * FROM products ORDER BY created_at DESC');
    const productsWithSizes = await Promise.all(products.map(async (product) => {
      const [sizes] = await pool.query(
        'SELECT id, size_value, size_system, stock, sku FROM sizes WHERE product_id = ? ORDER BY CAST(size_value AS UNSIGNED)',
        [product.id]
      );
      const normalizedMedia = Object.fromEntries([
        'model_3d_url',
        ...PRODUCT_IMAGE_COLUMNS,
        ...ADDITIONAL_IMAGE_COLUMNS,
        'video_url'
      ].map((column) => [column, normalizeStoredMediaUrl(product[column]) || null]));
      return { ...product, ...normalizedMedia, sizes };
    }));
    res.json(productsWithSizes);
  } catch (error) {
    console.error('Error obteniendo productos para admin:', error);
    res.status(500).json({ error: 'No se pudieron obtener los productos', details: error.message });
  }
});

app.get('/api/settings/whatsapp', async (req, res) => {
  try {
    const [rows] = await pool.query(
      'SELECT setting_value FROM app_settings WHERE setting_key = ?',
      ['whatsapp_number']
    );
    res.json({ number: rows[0]?.setting_value || '573000000000' });
  } catch (error) {
    console.error('Error obteniendo configuración de WhatsApp:', error);
    res.status(500).json({ error: 'No se pudo obtener el número de WhatsApp' });
  }
});

app.put('/api/admin/settings/whatsapp', async (req, res) => {
  const number = normalizeWhatsAppNumber(req.body.number);
  if (!/^\d{8,15}$/.test(number)) {
    return res.status(400).json({ error: 'Ingresa un número válido con código de país, entre 8 y 15 dígitos' });
  }

  try {
    await pool.query(
      `INSERT INTO app_settings (setting_key, setting_value)
       VALUES (?, ?)
       ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)`,
      ['whatsapp_number', number]
    );
    res.json({ success: true, number });
  } catch (error) {
    console.error('Error guardando configuración de WhatsApp:', error);
    res.status(500).json({ error: 'No se pudo guardar el número de WhatsApp', details: error.message });
  }
});

app.get('/api/settings/store', async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT setting_key, setting_value FROM app_settings
      WHERE setting_key IN ('store_name', 'store_logo_url', 'store_currency', 'store_type', 'promo_duration_minutes', 'promo_duration_seconds', 'promo_percentage', 'promo_enabled', 'promo_started_at')`
    );
    const settings = Object.fromEntries(rows.map((row) => [row.setting_key, row.setting_value]));
    res.json({
      storeName: settings.store_name || '',
      storeLogoUrl: normalizeStoredMediaUrl(settings.store_logo_url),
      currency: ['COP', 'USD', 'EUR'].includes(settings.store_currency) ? settings.store_currency : 'COP',
      storeType: normalizeStoreType(settings.store_type),
      promoDurationMinutes: Math.max(1, Number(settings.promo_duration_minutes) || 167),
      promoDurationSeconds: Math.max(1, Number(settings.promo_duration_seconds) || (Number(settings.promo_duration_minutes) || 167) * 60),
      promoPercentage: Math.min(100, Math.max(0, Number(settings.promo_percentage) || 30)),
      promoEnabled: settings.promo_enabled !== '0',
      promoStartedAt: settings.promo_started_at || new Date().toISOString()
    });
  } catch (error) {
    console.error('Error obteniendo configuración de tienda:', error);
    res.status(500).json({ error: 'No se pudo obtener la configuración de la tienda' });
  }
});

app.put('/api/admin/settings/store', async (req, res) => {
  const storeName = String(req.body.storeName || '').trim();
  const requestedCurrency = String(req.body.currency || '').trim().toUpperCase();
  const storeType = normalizeStoreType(req.body.storeType);
  const storeLogoUrl = normalizeStoredMediaUrl(req.body.storeLogoUrl);
  if (storeName && (storeName.length < 2 || storeName.length > 80)) {
    return res.status(400).json({ error: 'Si defines un nombre, debe tener entre 2 y 80 caracteres' });
  }
  if (storeLogoUrl && !isValidStoreLogoUrl(storeLogoUrl)) {
    return res.status(400).json({ error: 'La URL del logo no es válida' });
  }
  try {
    const [settingRows] = await pool.query(
      'SELECT setting_key, setting_value FROM app_settings WHERE setting_key IN (?, ?)',
      ['store_currency', 'store_logo_url']
    );
    const savedSettings = Object.fromEntries(settingRows.map((row) => [row.setting_key, row.setting_value]));
    const savedCurrency = savedSettings.store_currency;
    const previousLogoUrl = normalizeStoredMediaUrl(savedSettings.store_logo_url);
    const currency = ['COP', 'USD', 'EUR'].includes(requestedCurrency)
      ? requestedCurrency
      : ['COP', 'USD', 'EUR'].includes(savedCurrency) ? savedCurrency : 'COP';
    await pool.query(
      `INSERT INTO app_settings (setting_key, setting_value) VALUES
        ('store_name', ?), ('store_logo_url', ?), ('store_currency', ?), ('store_type', ?)
       ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)`,
      [storeName, storeLogoUrl, currency, storeType]
    );
    if (previousLogoUrl && previousLogoUrl !== storeLogoUrl) {
      await removeUnusedStoreLogo(previousLogoUrl);
    }
    res.json({ success: true, storeName, storeLogoUrl, currency, storeType });
  } catch (error) {
    console.error('Error guardando configuración de tienda:', error);
    res.status(500).json({ error: 'No se pudo guardar la configuración de la tienda', details: error.message });
  }
});

app.put('/api/admin/products/:productId/sizes', async (req, res) => {
  const sizes = Array.isArray(req.body.sizes) ? req.body.sizes : [];
  const requestedStoreType = String(req.body.storeType || '').trim().toLowerCase();
  const storeType = STORE_TYPES[requestedStoreType] ? requestedStoreType : await getStoreType();
  const allowedSizes = new Set(STORE_TYPES[storeType].sizes);
  const invalidSize = sizes.some((size) => !allowedSizes.has(String(size.size_value || '').trim()));
  if (invalidSize) {
    return res.status(400).json({ error: `Las opciones de stock no corresponden al tipo de tienda ${STORE_TYPES[storeType].label}` });
  }
  const normalizedSizes = [...new Map(sizes
    .map((size) => ({
      sizeValue: String(size.size_value || '').trim(),
      stock: Math.floor(Number(size.stock))
    }))
    .filter((size) => allowedSizes.has(size.sizeValue) && Number.isSafeInteger(size.stock) && size.stock >= 0)
    .map((size) => [size.sizeValue, size])).values()];

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [products] = await connection.query('SELECT id FROM products WHERE id = ? FOR UPDATE', [req.params.productId]);
    if (!products.length) {
      await connection.rollback();
      return res.status(404).json({ error: 'Producto no encontrado' });
    }
    const [existingSizes] = await connection.query(
      'SELECT id, size_value FROM sizes WHERE product_id = ? FOR UPDATE',
      [req.params.productId]
    );
    const incomingSizeValues = new Set(normalizedSizes.map((size) => size.sizeValue));
    for (const existingSize of existingSizes) {
      if (!incomingSizeValues.has(String(existingSize.size_value))) {
        await connection.query('UPDATE sizes SET stock = 0 WHERE id = ?', [existingSize.id]);
      }
    }
    for (const size of normalizedSizes) {
      const existingSize = existingSizes.find((item) => String(item.size_value) === size.sizeValue);
      if (existingSize) {
        await connection.query('UPDATE sizes SET stock = ? WHERE id = ?', [size.stock, existingSize.id]);
      } else {
        await connection.query(
          'INSERT INTO sizes (product_id, size_value, size_system, stock) VALUES (?, ?, ?, ?)',
          [req.params.productId, size.sizeValue, STORE_TYPES[storeType].system, size.stock]
        );
      }
    }
    await connection.commit();
    res.json({ success: true, sizes: normalizedSizes });
  } catch (error) {
    await connection.rollback();
    console.error('Error guardando tallas:', error);
    res.status(500).json({ error: 'No se pudieron guardar las tallas', details: error.message });
  } finally {
    connection.release();
  }
});

app.post('/api/admin/products', async (req, res) => {
  const parsed = normalizeProductInput(req.body);
  if (parsed.error) return res.status(400).json({ error: parsed.error });

  const connection = await pool.getConnection();
  let committed = false;
  try {
    await connection.beginTransaction();
    const product = parsed.value;
    const [result] = await connection.query(
      `INSERT INTO products
       (product_id, name, slug, description, price, currency, model_3d_url,
        image_1_url, image_2_url, image_3_url, image_4_url, image_5_url, video_url, additional_image_1_url, additional_image_2_url, additional_image_3_url, additional_image_4_url, additional_image_5_url, additional_content_text, provider_name, provider_product_url, provider_whatsapp, active, category,
          promo_duration_seconds, promo_percentage, promo_enabled, free_shipping, promo_started_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)` ,
      [product.productId, product.name, product.slug, product.description,
        product.price, product.currency, product.model3dUrl, ...product.imageUrls, product.videoUrl, ...product.additionalImageUrls, product.additionalContentText, product.providerName, product.providerProductUrl, product.providerWhatsApp, product.active,
        product.category, product.promoDurationSeconds, product.promoPercentage, product.promoEnabled, product.freeShipping, product.promoStartedAt]
    );
    await connection.commit();
    committed = true;
    const [rows] = await connection.query('SELECT * FROM products WHERE id = ?', [result.insertId]);
    res.status(201).json(rows[0]);
  } catch (error) {
    if (!committed) await connection.rollback();
    console.error('Error creando producto:', error);
    const status = error.code === 'ER_DUP_ENTRY' ? 409 : 500;
    res.status(status).json({ error: status === 409 ? 'El product_id o slug ya existe' : 'No se pudo crear el producto', details: error.message });
  } finally {
    connection.release();
  }
});

app.patch('/api/admin/products/:id', async (req, res) => {
  // En una edición, la URL pública y el identificador se derivan siempre
  // del nombre actual, sin depender de valores ocultos o desactualizados.
  const slug = createProductSlug(req.body.name);
  const product = normalizeProductInput({ ...req.body, slug, product_id: slug });
  if (product.error) return res.status(400).json({ error: product.error });

  try {
    const value = product.value;
    const [result] = await pool.query(
      `UPDATE products SET product_id = ?, name = ?, slug = ?, description = ?,
       price = ?, currency = ?, model_3d_url = ?, image_1_url = ?, image_2_url = ?,
       image_3_url = ?, image_4_url = ?, image_5_url = ?, video_url = ?, additional_image_1_url = ?, additional_image_2_url = ?, additional_image_3_url = ?, additional_image_4_url = ?, additional_image_5_url = ?, additional_content_text = ?, provider_name = ?, provider_product_url = ?, provider_whatsapp = ?, active = ?, category = ?,
        promo_duration_seconds = ?, promo_percentage = ?, promo_enabled = ?, free_shipping = ?, promo_started_at = ? WHERE id = ?`,
      [value.productId, value.name, value.slug, value.description, value.price,
        value.currency, value.model3dUrl, ...value.imageUrls, value.videoUrl, ...value.additionalImageUrls, value.additionalContentText, value.providerName, value.providerProductUrl, value.providerWhatsApp, value.active, value.category,
        value.promoDurationSeconds, value.promoPercentage, value.promoEnabled, value.freeShipping, value.promoStartedAt, req.params.id]
    );
    if (!result.affectedRows) return res.status(404).json({ error: 'Producto no encontrado' });
    const [rows] = await pool.query('SELECT * FROM products WHERE id = ?', [req.params.id]);
    res.json(rows[0]);
  } catch (error) {
    console.error('Error actualizando producto:', error);
    const status = error.code === 'ER_DUP_ENTRY' ? 409 : 500;
    res.status(status).json({ error: status === 409 ? 'El product_id o slug ya existe' : 'No se pudo actualizar el producto', details: error.message });
  }
});

app.get('/api/admin/products/:id/provider', async (req, res) => {
  try {
    const [products] = await pool.query(
      'SELECT id, provider_name, provider_product_url, provider_whatsapp FROM products WHERE id = ?',
      [req.params.id]
    );
    if (!products.length) return res.status(404).json({ error: 'Producto no encontrado' });
    res.json(products[0]);
  } catch (error) {
    console.error('Error obteniendo proveedor del producto:', error);
    res.status(500).json({ error: 'No se pudo obtener el proveedor del producto', details: error.message });
  }
});

app.patch('/api/admin/products/:id/provider', async (req, res) => {
  const provider = normalizeProviderInput(req.body);
  if (provider.error) return res.status(400).json({ error: provider.error });
  try {
    const value = provider.value;
    const [result] = await pool.query(
      'UPDATE products SET provider_name = ?, provider_product_url = ?, provider_whatsapp = ? WHERE id = ?',
      [value.providerName, value.providerProductUrl, value.providerWhatsApp, req.params.id]
    );
    if (!result.affectedRows) return res.status(404).json({ error: 'Producto no encontrado' });
    const [products] = await pool.query(
      'SELECT id, provider_name, provider_product_url, provider_whatsapp FROM products WHERE id = ?',
      [req.params.id]
    );
    res.json(products[0]);
  } catch (error) {
    console.error('Error actualizando proveedor del producto:', error);
    res.status(500).json({ error: 'No se pudo actualizar el proveedor del producto', details: error.message });
  }
});

app.delete('/api/admin/products/:id', async (req, res) => {
  try {
    const [result] = await pool.query('UPDATE products SET active = 0 WHERE id = ?', [req.params.id]);
    if (!result.affectedRows) return res.status(404).json({ error: 'Producto no encontrado' });
    res.json({ success: true });
  } catch (error) {
    console.error('Error desactivando producto:', error);
    res.status(500).json({ error: 'No se pudo desactivar el producto', details: error.message });
  }
});

app.get('/api/admin/products/:id/deletion-impact', async (req, res) => {
  try {
    const impact = await getProductDeletionImpact(pool, req.params.id);
    if (!impact) return res.status(404).json({ error: 'Producto no encontrado' });
    res.json(impact);
  } catch (error) {
    console.error('Error comprobando el impacto de eliminación:', error);
    res.status(500).json({ error: 'No se pudo comprobar el impacto de la eliminación', details: error.message });
  }
});

app.delete('/api/admin/products/:id/permanent', async (req, res) => {
  const connection = await pool.getConnection();
  let committed = false;
  try {
    await connection.beginTransaction();
    const impact = await getProductDeletionImpact(connection, req.params.id, { lockProduct: true });
    if (!impact) {
      await connection.rollback();
      return res.status(404).json({ error: 'Producto no encontrado' });
    }
    const [products] = await connection.query('SELECT * FROM products WHERE id = ?', [req.params.id]);
    // La eliminación definitiva también retira los registros dependientes.
    // Los pedidos deben ir primero porque pueden referenciar una talla.
    const [deletedOrders] = await connection.query('DELETE FROM orders WHERE product_id = ?', [req.params.id]);
    const [deletedReviews] = await connection.query('DELETE FROM product_reviews WHERE product_id = ?', [req.params.id]);
    await connection.query('DELETE FROM sizes WHERE product_id = ?', [req.params.id]);
    const [result] = await connection.query('DELETE FROM products WHERE id = ?', [req.params.id]);
    if (!result.affectedRows) throw new Error('El producto no pudo eliminarse');
    const cleanup = await queueUnreferencedProductMedia(connection, products[0]);
    await connection.commit();
    committed = true;
    const cleanupResult = await processMediaCleanupQueue(cleanup.urls);
    res.json({
      success: true,
      filesQueued: cleanup.queued,
      sharedFilesPreserved: cleanup.shared,
      filesRemoved: cleanupResult.removed,
      filesPendingCleanup: cleanupResult.pending,
      ordersRemoved: deletedOrders.affectedRows,
      reviewsRemoved: deletedReviews.affectedRows
    });
  } catch (error) {
    if (!committed) await connection.rollback();
    console.error('Error eliminando producto permanentemente:', error);
    const errorMessage = error.code === 'ER_ROW_IS_REFERENCED_2'
      ? 'No se pudo eliminar porque existen datos relacionados que no se pudieron retirar.'
      : 'No se pudo eliminar el producto';
    res.status(500).json({ error: errorMessage, details: error.message });
  } finally {
    connection.release();
  }
});

app.patch('/api/admin/products/:id/status', async (req, res) => {
  const active = req.body.active === true || req.body.active === 1;
  try {
    const [result] = await pool.query('UPDATE products SET active = ? WHERE id = ?', [active ? 1 : 0, req.params.id]);
    if (!result.affectedRows) return res.status(404).json({ error: 'Producto no encontrado' });
    const [rows] = await pool.query('SELECT * FROM products WHERE id = ?', [req.params.id]);
    res.json(rows[0]);
  } catch (error) {
    console.error('Error cambiando estado del producto:', error);
    res.status(500).json({ error: 'No se pudo cambiar el estado del producto', details: error.message });
  }
});

// ==================== ENDPOINTS ====================

// 1. Obtener todos los productos activos
app.get('/api/products', async (req, res) => {
  try {
    const connection = await pool.getConnection();
    const [products] = await connection.query('SELECT * FROM products WHERE active = 1');
    connection.release();
    res.json(products.map((product) => {
      const { provider_name, provider_product_url, provider_whatsapp, ...publicProduct } = product;
      const normalizedProduct = {
        ...publicProduct,
        model_3d_url: normalizeStoredMediaUrl(publicProduct.model_3d_url),
        ...Object.fromEntries(PRODUCT_IMAGE_COLUMNS.map((column) => [column, normalizeStoredMediaUrl(publicProduct[column]) || null])),
        video_url: normalizeStoredMediaUrl(publicProduct.video_url) || null
      };

      return {
        ...normalizedProduct,
        ...getProductPricePresentation(normalizedProduct),
        images: productImagesFromRow(normalizedProduct),
        additional_content_images: additionalContentImagesFromRow(normalizedProduct)
      };
    }));
  } catch (error) {
    console.error('Error:', error);
    res.status(500).json({ error: 'Error al obtener productos' });
  }
});

// 2. Obtener un producto específico por slug
app.get('/api/reviews', async (req, res) => {
  try {
    const [reviews] = await pool.query(
      `SELECT r.id, r.reviewer_name, r.rating, r.comment, r.created_at,
              p.name AS product_name, p.slug AS product_slug
       FROM product_reviews r
       INNER JOIN products p ON p.id = r.product_id
       WHERE r.status = 'approved' AND p.active = 1
       ORDER BY r.created_at DESC, r.id DESC`
    );
    res.json(reviews.map((review) => ({
      id: review.id,
      reviewer_name: review.reviewer_name,
      rating: Number(review.rating),
      comment: review.comment,
      created_at: review.created_at,
      product_name: review.product_name,
      product_slug: review.product_slug
    })));
  } catch (error) {
    console.error('Error obteniendo las opiniones públicas:', error);
    res.status(500).json({ error: 'No se pudieron obtener las opiniones' });
  }
});

app.get('/api/products/:slug', async (req, res) => {
  try {
    const { slug } = req.params;
    const connection = await pool.getConnection();
    
    // Obtener producto
    const [products] = await connection.query(
      'SELECT * FROM products WHERE slug = ? AND active = 1',
      [slug]
    );

    if (products.length === 0) {
      connection.release();
      return res.status(404).json({ error: 'Producto no encontrado' });
    }

    const { provider_name, provider_product_url, provider_whatsapp, ...publicProduct } = products[0];
    const product = {
      ...publicProduct,
      model_3d_url: normalizeStoredMediaUrl(publicProduct.model_3d_url),
      ...Object.fromEntries(PRODUCT_IMAGE_COLUMNS.map((column) => [column, normalizeStoredMediaUrl(publicProduct[column]) || null]))
    };
    // Obtener tamaños
    const [sizes] = await connection.query(
      'SELECT id, size_value, stock FROM sizes WHERE product_id = ? ORDER BY CAST(size_value AS UNSIGNED)',
      [product.id]
    );
    const [reviews] = await connection.query(
      `SELECT id, reviewer_name, rating, comment, created_at
       FROM product_reviews
       WHERE product_id = ? AND status = 'approved'
       ORDER BY created_at DESC, id DESC`,
      [product.id]
    );

    connection.release();

    res.json({
      ...product,
      ...getProductPricePresentation(product),
      video_url: normalizeStoredMediaUrl(product.video_url) || null,
      images: productImagesFromRow(product),
      additional_content_text: product.additional_content_text || '',
      additional_content_images: additionalContentImagesFromRow(product),
      sizes,
      review_summary: {
        count: reviews.length,
        average: reviews.length
          ? Number((reviews.reduce((total, review) => total + Number(review.rating), 0) / reviews.length).toFixed(1))
          : 0
      },
      reviews: reviews.map((review) => ({
        id: review.id,
        reviewer_name: review.reviewer_name,
        rating: Number(review.rating),
        comment: review.comment,
        created_at: review.created_at
      }))
    });
  } catch (error) {
    console.error('Error:', error);
    res.status(500).json({ error: 'Error al obtener producto', details: error.message });
  }
});

app.post('/api/products/:slug/reviews', async (req, res) => {
  const connection = await pool.getConnection();
  try {
    const reviewerName = String(req.body.reviewer_name || '').trim();
    const reviewerEmail = String(req.body.reviewer_email || '').trim().toLowerCase();
    const comment = String(req.body.comment || '').trim();
    const rating = Math.floor(Number(req.body.rating));
    if (reviewerName.length < 2 || reviewerName.length > 100) {
      return res.status(400).json({ error: 'El nombre debe tener entre 2 y 100 caracteres' });
    }
    if (reviewerEmail && (reviewerEmail.length > 160 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(reviewerEmail))) {
      return res.status(400).json({ error: 'El correo electrónico no es válido' });
    }
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      return res.status(400).json({ error: 'La calificación debe estar entre 1 y 5 estrellas' });
    }
    if (comment.length < 10 || comment.length > 2000) {
      return res.status(400).json({ error: 'El comentario debe tener entre 10 y 2000 caracteres' });
    }
    const [products] = await connection.query(
      'SELECT id FROM products WHERE slug = ? AND active = 1',
      [req.params.slug]
    );
    if (!products.length) return res.status(404).json({ error: 'Producto no encontrado' });
    await connection.query(
      `INSERT INTO product_reviews
       (product_id, reviewer_name, reviewer_email, rating, comment, status)
       VALUES (?, ?, ?, ?, ?, 'pending')`,
      [products[0].id, reviewerName, reviewerEmail || null, rating, comment]
    );
    res.status(201).json({
      success: true,
      message: 'Tu comentario quedó pendiente de revisión.'
    });
  } catch (error) {
    console.error('Error creando reseña:', error);
    res.status(500).json({ error: 'No se pudo enviar el comentario' });
  } finally {
    connection.release();
  }
});

app.get('/api/admin/reviews', async (req, res) => {
  try {
    const requestedStatus = String(req.query.status || '').trim();
    const params = [];
    const conditions = [];
    if (['pending', 'approved', 'rejected'].includes(requestedStatus)) {
      conditions.push('r.status = ?');
      params.push(requestedStatus);
    }
    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const [reviews] = await pool.query(
      `SELECT r.*, p.name AS product_name, p.slug AS product_slug
       FROM product_reviews r
       INNER JOIN products p ON p.id = r.product_id
       ${whereClause}
       ORDER BY r.created_at DESC, r.id DESC`,
      params
    );
    res.json(reviews);
  } catch (error) {
    console.error('Error obteniendo reseñas:', error);
    res.status(500).json({ error: 'No se pudieron obtener los comentarios' });
  }
});

app.patch('/api/admin/reviews/:id/status', async (req, res) => {
  const status = String(req.body.status || '').trim();
  if (!['pending', 'approved', 'rejected'].includes(status)) {
    return res.status(400).json({ error: 'Estado de comentario no válido' });
  }
  try {
    const [result] = await pool.query(
      'UPDATE product_reviews SET status = ? WHERE id = ?',
      [status, req.params.id]
    );
    if (!result.affectedRows) return res.status(404).json({ error: 'Comentario no encontrado' });
    res.json({ success: true, status });
  } catch (error) {
    console.error('Error actualizando reseña:', error);
    res.status(500).json({ error: 'No se pudo actualizar el comentario' });
  }
});

app.delete('/api/admin/reviews/:id', async (req, res) => {
  try {
    const [result] = await pool.query('DELETE FROM product_reviews WHERE id = ?', [req.params.id]);
    if (!result.affectedRows) return res.status(404).json({ error: 'Comentario no encontrado' });
    res.json({ success: true });
  } catch (error) {
    console.error('Error eliminando reseña:', error);
    res.status(500).json({ error: 'No se pudo eliminar el comentario' });
  }
});

// 3. Crear orden (para WhatsApp)
app.post('/api/orders', async (req, res) => {
  try {
    const { product_id, size_id, quantity, customer_name, customer_phone, shipping_address, customer_email, city, total_price } = req.body;
    const normalizedName = String(customer_name || '').trim();
    const normalizedPhone = String(customer_phone || '').trim();
    const normalizedEmail = String(customer_email || '').trim().toLowerCase();
    const normalizedCity = String(city || '').trim();
    const normalizedAddress = String(shipping_address || '').trim();
    const normalizedQuantity = Math.floor(Number(quantity));
    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
    const cityPattern = /^[A-Za-zÁÉÍÓÚáéíóúÑñÜü][A-Za-zÁÉÍÓÚáéíóúÑñÜü .'-]{1,79}$/;
    if (normalizedName.length < 2 || !normalizedPhone || !normalizedEmail || !normalizedCity || normalizedAddress.length < 8) {
      return res.status(400).json({ error: 'Nombre, teléfono, correo, ciudad y dirección de envío son obligatorios' });
    }
    if (!/^\d{10}$/.test(normalizedPhone)) {
      return res.status(400).json({ error: 'El teléfono debe tener exactamente 10 dígitos' });
    }
    if (normalizedEmail.length > 160 || !emailPattern.test(normalizedEmail)) {
      return res.status(400).json({ error: 'Ingresa un correo electrónico válido' });
    }
    if (!cityPattern.test(normalizedCity)) {
      return res.status(400).json({ error: 'Ingresa una ciudad válida' });
    }
    if (!Number.isSafeInteger(normalizedQuantity) || normalizedQuantity < 1 || normalizedQuantity > 12) {
      return res.status(400).json({ error: 'La cantidad del pedido no es válida' });
    }
    if (!size_id) {
      return res.status(400).json({ error: 'Selecciona una talla antes de pedir' });
    }
    
    const connection = await pool.getConnection();
    const [sequenceRows] = await connection.query(
      `SELECT MAX(CAST(order_number AS UNSIGNED)) AS last_order_number
       FROM orders
       WHERE order_number REGEXP '^[0-9]{6}$'`
    );
    const lastOrderNumber = Number(sequenceRows[0]?.last_order_number) || 1199;
    const nextOrderNumber = Math.max(1200, lastOrderNumber + 1);
     const order_number = String(nextOrderNumber).padStart(6, '0');

    const [sizeRows] = await connection.query(
      'SELECT id FROM sizes WHERE id = ? AND product_id = ?',
      [size_id, product_id]
    );
    if (!sizeRows.length) {
      connection.release();
      return res.status(400).json({ error: 'La talla seleccionada no pertenece a este producto' });
    }

    await connection.query(
      `INSERT INTO orders (order_number, product_id, size_id, quantity, customer_name, customer_phone, shipping_address, customer_email, city, total_price, status) 
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')`,
      [order_number, product_id, size_id, normalizedQuantity, normalizedName, normalizedPhone, normalizedAddress, normalizedEmail, normalizedCity, total_price]
    );

    connection.release();

    res.json({ success: true, order_number });
  } catch (error) {
    console.error('Error:', error);
    res.status(500).json({ error: 'Error al crear orden' });
  }
});

app.post('/api/orders/cart', async (req, res) => {
  const items = Array.isArray(req.body.items) ? req.body.items : [];
  const normalizedName = String(req.body.customer_name || '').trim();
  const normalizedPhone = String(req.body.customer_phone || '').trim();
  const normalizedEmail = String(req.body.customer_email || '').trim().toLowerCase();
  const normalizedCity = String(req.body.city || '').trim();
  const normalizedAddress = String(req.body.shipping_address || '').trim();
  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  const cityPattern = /^[A-Za-zÁÉÍÓÚáéíóúÑñÜü][A-Za-zÁÉÍÓÚáéíóúÑñÜü .'-]{1,79}$/;

  if (!items.length || items.length > 30) {
    return res.status(400).json({ error: 'El carrito debe tener entre 1 y 30 productos' });
  }
  if (normalizedName.length < 2 || !/^\d{10}$/.test(normalizedPhone) || !emailPattern.test(normalizedEmail) || normalizedEmail.length > 160 || !cityPattern.test(normalizedCity) || normalizedAddress.length < 8) {
    return res.status(400).json({ error: 'Los datos de entrega no son válidos' });
  }

  const normalizedItems = items.map((item) => ({
    productId: Number(item.product_id),
    sizeId: Number(item.size_id),
    quantity: Math.floor(Number(item.quantity))
  }));
  if (normalizedItems.some((item) => !Number.isSafeInteger(item.productId) || !Number.isSafeInteger(item.sizeId) || !Number.isSafeInteger(item.quantity) || item.quantity < 1 || item.quantity > 12)) {
    return res.status(400).json({ error: 'Hay productos con cantidades o precios inválidos' });
  }

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [sequenceRows] = await connection.query(
      `SELECT MAX(CAST(order_number AS UNSIGNED)) AS last_order_number
       FROM orders
       WHERE order_number REGEXP '^[0-9]{6}$' FOR UPDATE`
    );
    let nextOrderNumber = Math.max(1200, (Number(sequenceRows[0]?.last_order_number) || 1199) + 1);
    const orderNumbers = [];

    for (const item of normalizedItems) {
      const [productRows] = await connection.query(
        `SELECT p.id, p.price, s.id AS size_id, s.stock
         FROM products p INNER JOIN sizes s ON s.product_id = p.id
         WHERE p.id = ? AND p.active = 1 AND s.id = ? FOR UPDATE`,
        [item.productId, item.sizeId]
      );
      const product = productRows[0];
      if (!product) throw new Error('Uno de los productos o tallas ya no está disponible');
      if (Number(product.stock) < item.quantity) throw new Error('No hay suficiente stock para uno de los productos seleccionados');

      const orderNumber = String(nextOrderNumber).padStart(6, '0');
      nextOrderNumber += 1;
      await connection.query(
        `INSERT INTO orders (order_number, product_id, size_id, quantity, customer_name, customer_phone, shipping_address, customer_email, city, total_price, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')`,
        [orderNumber, item.productId, item.sizeId, item.quantity, normalizedName, normalizedPhone, normalizedAddress, normalizedEmail, normalizedCity, Number(product.price) * item.quantity]
      );
      orderNumbers.push(orderNumber);
    }

    await connection.commit();
    res.json({ success: true, order_numbers: orderNumbers });
  } catch (error) {
    await connection.rollback();
    console.error('Error creando pedido del carrito:', error);
    res.status(409).json({ error: error.message || 'No se pudo crear el pedido del carrito' });
  } finally {
    connection.release();
  }
});

const ORDER_STATUSES = ['pending', 'confirmed', 'shipped', 'completed', 'cancelled'];
const STOCK_DEDUCTED_STATUSES = new Set(['confirmed', 'shipped', 'completed']);

async function syncOrderStock(connection, order, nextStatus) {
  const shouldApplyStock = STOCK_DEDUCTED_STATUSES.has(nextStatus);
  const stockWasApplied = Boolean(order.stock_applied);

  if (shouldApplyStock === stockWasApplied) return;
  if (!order.size_id) {
    throw new Error('Este pedido no tiene una talla asociada y no puede actualizar el stock');
  }

  const [sizeRows] = await connection.query(
    'SELECT id, stock, size_value FROM sizes WHERE id = ? FOR UPDATE',
    [order.size_id]
  );
  const size = sizeRows[0];
  if (!size) throw new Error('La talla de este pedido ya no existe');

  const quantity = Math.max(1, Number(order.quantity) || 1);
  if (shouldApplyStock) {
    if (Number(size.stock) < quantity) {
      throw new Error(`Stock insuficiente para la talla ${size.size_value}. Disponible: ${size.stock}`);
    }
    await connection.query('UPDATE sizes SET stock = stock - ? WHERE id = ?', [quantity, size.id]);
  } else {
    await connection.query('UPDATE sizes SET stock = stock + ? WHERE id = ?', [quantity, size.id]);
  }

  await connection.query('UPDATE orders SET stock_applied = ? WHERE id = ?', [shouldApplyStock ? 1 : 0, order.id]);
}

app.get('/api/admin/orders', async (req, res) => {
  try {
    const requestedStatus = String(req.query.status || '').trim();
    const params = [];
    const conditions = [];
    if (requestedStatus && ORDER_STATUSES.includes(requestedStatus)) {
      conditions.push('o.status = ?');
      params.push(requestedStatus);
    }
    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const [orders] = await pool.query(
            `SELECT o.*, COALESCE(p.name, CONCAT('Producto #', o.product_id)) AS product_name,
              p.slug AS product_slug, s.size_value
       FROM orders o
       LEFT JOIN products p ON p.id = o.product_id OR p.product_id = o.product_id
             LEFT JOIN sizes s ON s.id = o.size_id
       ${whereClause}
       ORDER BY o.created_at DESC, o.id DESC`,
      params
    );
    res.json(orders);
  } catch (error) {
    console.error('Error obteniendo pedidos para admin:', error);
    res.status(500).json({ error: 'No se pudieron obtener los pedidos', details: error.message });
  }
});

app.patch('/api/admin/orders/:id/status', async (req, res) => {
  const nextStatus = String(req.body.status || '').trim();
  if (!ORDER_STATUSES.includes(nextStatus)) {
    return res.status(400).json({ error: 'Estado de pedido no válido' });
  }
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [orderRows] = await connection.query('SELECT * FROM orders WHERE id = ? FOR UPDATE', [req.params.id]);
    const order = orderRows[0];
    if (!order) {
      await connection.rollback();
      return res.status(404).json({ error: 'Pedido no encontrado' });
    }

    await syncOrderStock(connection, order, nextStatus);
    await connection.query('UPDATE orders SET status = ? WHERE id = ?', [nextStatus, order.id]);
    await connection.commit();
    res.json({ success: true, status: nextStatus, stock_applied: STOCK_DEDUCTED_STATUSES.has(nextStatus) });
  } catch (error) {
    await connection.rollback();
    console.error('Error actualizando estado del pedido:', error);
    const statusCode = /stock insuficiente|no tiene una talla|talla.*no existe/i.test(error.message) ? 409 : 500;
    res.status(statusCode).json({ error: error.message || 'No se pudo actualizar el pedido', details: error.message });
  } finally {
    connection.release();
  }
});

// 5. Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'API funcionando correctamente' });
});

// Iniciar servidor
async function startServer() {
  try {
    await ensureMediaSchema();
    await ensureProductPromoSchema();
    await ensureProductCategorySchema();
    await ensureProductProviderSchema();
    await ensureSizesSchema();
    await ensureSettingsSchema();
    await ensureAdminAuthSchema();
    await ensureOrdersSchema();
    await ensureReviewsSchema();
    await ensureMediaCleanupSchema();
    await normalizeLegacyMediaPaths();
    const cleanupResult = await processMediaCleanupQueue();
    if (cleanupResult.removed || cleanupResult.pending) {
      console.log(`Limpieza de multimedia: ${cleanupResult.removed} eliminados, ${cleanupResult.pending} pendientes`);
    }
    app.listen(PORT, () => {
      console.log(`🚀 Servidor BIGGERSNEAKER corriendo en http://localhost:${PORT}`);
      console.log(`API disponible en http://localhost:${PORT}/api`);
    });
  } catch (error) {
    console.error('No se pudo preparar la base de datos:', error.message);
    process.exitCode = 1;
  }
}

startServer();
