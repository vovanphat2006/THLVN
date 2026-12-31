const http = require('http');
const app = require('./app');
const env = require('./config/env');
const db = require('./config/db');
const { ensureSchema } = require('./config/ensureSchema');
const { ensureDemoData } = require('./config/seedDemo');
const { initWebSocket } = require('./services/wsHub');

const server = http.createServer(app);
initWebSocket(server);

async function start() {
  try {
    await db.query('SELECT 1');
    await ensureSchema();
    const [userCountRow] = await db.query('SELECT COUNT(*) AS cnt FROM users');
    if (process.env.AUTO_SEED_DEMO === 'true' || Number(userCountRow?.cnt || 0) === 0) {
      await ensureDemoData();
    }
    server.listen(env.port, () => {
      console.log(`[SQAS] Server đang chạy tại http://localhost:${env.port} (QR đổi mỗi ${env.qr.rotationSeconds}s)`);
    });
  } catch (err) {
    console.error('[SQAS] Không thể kết nối MySQL:', err.message);
    process.exit(1);
  }
}

start();
