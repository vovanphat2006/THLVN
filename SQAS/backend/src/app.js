const path = require('path');
const fs = require('fs');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const env = require('./config/env');
const errorHandler = require('./middlewares/errorHandler');

const authRoutes = require('./routes/authRoutes');
const notificationRoutes = require('./routes/notificationRoutes');
const studentRoutes = require('./routes/studentRoutes');
const lecturerRoutes = require('./routes/lecturerRoutes');
const adminRoutes = require('./routes/adminRoutes');

const app = express();

app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    contentSecurityPolicy: false,
  })
);
app.use(
  cors({
    origin: env.clientOrigin === '*' ? true : env.clientOrigin.split(',').map((s) => s.trim()),
    credentials: true,
  })
);
app.use(express.json({ limit: '5mb' }));
app.use(express.urlencoded({ extended: true }));
if (env.nodeEnv !== 'test') {
  app.use(morgan('dev'));
}

app.get('/api/health', (_req, res) => {
  res.json({
    success: true,
    service: 'SQAS Backend API',
    qrRotationSeconds: env.qr.rotationSeconds,
    timezone: env.tz,
    serverTime: new Date().toISOString(),
  });
});

app.use('/api/auth', authRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/student', studentRoutes);
app.use('/api/lecturer', lecturerRoutes);
app.use('/api/admin', adminRoutes);

app.use('/api/*', (_req, res) => {
  res.status(404).json({ success: false, message: 'Không tìm thấy endpoint API.' });
});

const frontendDistDir = path.resolve(__dirname, '../../frontend/dist');
const shouldServeFrontend =
  env.nodeEnv !== 'test' &&
  (process.env.SERVE_FRONTEND === 'true' || env.nodeEnv === 'production') &&
  fs.existsSync(path.join(frontendDistDir, 'index.html'));

if (shouldServeFrontend) {
  app.use(express.static(frontendDistDir));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(frontendDistDir, 'index.html'));
  });
}

app.use(errorHandler);

module.exports = app;
