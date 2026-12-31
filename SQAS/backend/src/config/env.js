const path = require('path');
const dotenv = require('dotenv');

// Load .env from project root (SQAS/.env) or backend/.env
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const rawRotation = Number(process.env.QR_ROTATION_SECONDS || 45);
const qrRotationSeconds =
  Number.isFinite(rawRotation) && rawRotation >= 30 && rawRotation <= 60
    ? Math.floor(rawRotation)
    : 45;

process.env.TZ = process.env.TZ || 'Asia/Ho_Chi_Minh';

module.exports = {
  port: Number(process.env.PORT || 5000),
  nodeEnv: process.env.NODE_ENV || 'development',
  tz: process.env.TZ,
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  db: {
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'sqas_app',
    connectionLimit: Number(process.env.DB_CONNECTION_LIMIT || 50),
  },
  jwt: {
    secret: process.env.JWT_SECRET || 'sqas_fallback_jwt_secret_change_in_env',
    expiresIn: process.env.JWT_EXPIRES_IN || '8h',
  },
  qr: {
    hmacSecret: process.env.QR_HMAC_SECRET || 'sqas_fallback_qr_secret_change_in_env',
    rotationSeconds: qrRotationSeconds,
  },
  paths: {
    uploadDir: path.resolve(__dirname, '../../', process.env.UPLOAD_DIR || 'uploads'),
    backupDir: path.resolve(__dirname, '../../', process.env.BACKUP_DIR || 'backups'),
  },
};
