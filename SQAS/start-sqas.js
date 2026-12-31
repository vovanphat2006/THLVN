const fs = require('fs');
const http = require('http');
const net = require('net');
const path = require('path');
const { spawn, exec, execFileSync } = require('child_process');

const ROOT_DIR = __dirname;
const BACKEND_DIR = path.join(ROOT_DIR, 'backend');
const FRONTEND_DIR = path.join(ROOT_DIR, 'frontend');
const ENV_PATH = path.join(ROOT_DIR, '.env');
const ENV_EXAMPLE_PATH = path.join(ROOT_DIR, '.env.example');
const SCHEMA_PATH = path.join(ROOT_DIR, 'database', 'schema.sql');

function readEnvFile(filePath) {
  const result = {};
  if (!fs.existsSync(filePath)) return result;
  const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIndex = trimmed.indexOf('=');
    if (eqIndex === -1) continue;
    result[trimmed.slice(0, eqIndex).trim()] = trimmed.slice(eqIndex + 1).trim();
  }
  return result;
}

function ensureEnvFile() {
  if (!fs.existsSync(ENV_PATH) && fs.existsSync(ENV_EXAMPLE_PATH)) {
    fs.copyFileSync(ENV_EXAMPLE_PATH, ENV_PATH);
    console.log('[SQAS] Đã tự tạo file .env từ .env.example.');
  }
}

function ensureDependencies(dir, label) {
  if (!fs.existsSync(path.join(dir, 'node_modules'))) {
    console.log(`[SQAS] Đang cài đặt thư viện cho ${label} (chỉ chạy lần đầu)...`);
    const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm';
    execFileSync(npmCmd, ['install'], { cwd: dir, stdio: 'inherit' });
  }
}

async function ensureDatabaseSchema(env) {
  const mysql = require(path.join(BACKEND_DIR, 'node_modules', 'mysql2', 'promise'));
  const conn = await mysql.createConnection({
    host: env.DB_HOST || '127.0.0.1',
    port: Number(env.DB_PORT || 3306),
    user: env.DB_USER || 'root',
    password: env.DB_PASSWORD || '',
    multipleStatements: true,
    timezone: '+07:00',
  });
  try {
    const dbName = env.DB_NAME || 'sqas_app';
    const [dbs] = await conn.query('SHOW DATABASES LIKE ?', [dbName]);
    if (!dbs.length && fs.existsSync(SCHEMA_PATH)) {
      console.log(`[SQAS] Đang khởi tạo CSDL ${dbName} từ database/schema.sql...`);
      const sql = fs.readFileSync(SCHEMA_PATH, 'utf8');
      await conn.query(sql);
    } else {
      await conn.query(`USE \`${dbName}\``);
      const [tables] = await conn.query("SHOW TABLES LIKE 'users'");
      if (!tables.length && fs.existsSync(SCHEMA_PATH)) {
        console.log(`[SQAS] Đang tạo bảng CSDL ${dbName}...`);
        const sql = fs.readFileSync(SCHEMA_PATH, 'utf8');
        await conn.query(sql);
      }
    }
  } finally {
    await conn.end();
  }
}

function isPortOpen(host, port, timeoutMs = 350) {
  return new Promise((resolve) => {
    const socket = new net.Socket();
    let settled = false;

    const finish = (open) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolve(open);
    };

    socket.setTimeout(timeoutMs);
    socket.once('connect', () => finish(true));
    socket.once('timeout', () => finish(false));
    socket.once('error', () => finish(false));
    socket.connect(port, host);
  });
}

async function isAnyLocalhostOpen(port) {
  const [v4, v6] = await Promise.all([isPortOpen('127.0.0.1', port), isPortOpen('::1', port)]);
  return v4 || v6;
}

function httpCheck(port, urlPath, matchFn, timeoutMs = 700) {
  return new Promise((resolve) => {
    const req = http.get(`http://127.0.0.1:${port}${urlPath}`, { timeout: timeoutMs }, (res) => {
      let body = '';
      res.on('data', (chunk) => {
        body += chunk.toString();
      });
      res.on('end', () => {
        try {
          resolve(Boolean(matchFn(res.statusCode, body)));
        } catch {
          resolve(false);
        }
      });
    });
    req.on('timeout', () => {
      req.destroy();
      resolve(false);
    });
    req.on('error', () => resolve(false));
  });
}

async function findFreePort(startPort, maxTries = 20) {
  for (let p = startPort; p < startPort + maxTries; p += 1) {
    if (!(await isAnyLocalhostOpen(p))) {
      return p;
    }
  }
  return startPort;
}

function openBrowser(url) {
  if (process.platform === 'darwin') {
    exec(`open "${url}"`);
  } else if (process.platform === 'win32') {
    exec(`start "" "${url}"`);
  } else {
    exec(`xdg-open "${url}"`);
  }
}

function prefixStream(stream, label, target) {
  let buffer = '';
  stream.on('data', (chunk) => {
    buffer += chunk.toString();
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() ?? '';
    for (const line of lines) {
      if (line.trim()) {
        target.write(`${label} ${line}\n`);
      }
    }
  });
  stream.on('end', () => {
    if (buffer.trim()) {
      target.write(`${label} ${buffer}\n`);
    }
  });
}

function spawnNodeDirect(name, cwd, scriptArgs, extraEnv = {}) {
  const child = spawn(process.execPath, scriptArgs, {
    cwd,
    env: {
      ...process.env,
      ...extraEnv,
      PATH: `/usr/local/bin:/opt/homebrew/bin:${process.env.PATH || ''}`,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  prefixStream(child.stdout, `[${name}]`, process.stdout);
  prefixStream(child.stderr, `[${name}]`, process.stderr);
  return child;
}

async function waitForHttp(port, urlPath, matchFn, maxWaitMs = 20000) {
  const startedAt = Date.now();
  while (Date.now() - startedAt < maxWaitMs) {
    if (await httpCheck(port, urlPath, matchFn)) return true;
    await new Promise((r) => setTimeout(r, 120));
  }
  return false;
}

async function main() {
  const t0 = Date.now();
  const noOpen = process.argv.includes('--no-open');

  ensureEnvFile();
  ensureDependencies(BACKEND_DIR, 'Backend');
  ensureDependencies(FRONTEND_DIR, 'Frontend');

  const env = readEnvFile(ENV_PATH);
  let backendPort = Number(env.PORT || 5001);
  let frontendPort = 5173;
  const dbHost = env.DB_HOST || '127.0.0.1';
  const dbPort = Number(env.DB_PORT || 3306);

  console.log('=== Khởi động nhanh SQAS (MySQL + Backend + Frontend) ===');

  const mysqlUp = await isPortOpen(dbHost, dbPort);
  if (!mysqlUp) {
    console.log(`[SQAS] MySQL chưa chạy ở ${dbHost}:${dbPort}. Đang khởi động MySQL (XAMPP / Homebrew)...`);
    await new Promise((resolve) => {
      if (process.platform === 'darwin' && fs.existsSync('/Applications/XAMPP/xamppfiles/bin/mysql.server')) {
        exec('/Applications/XAMPP/xamppfiles/bin/mysql.server start', () => resolve());
      } else {
        exec('PATH="/opt/homebrew/bin:/usr/local/bin:$PATH" brew services start mysql', () => resolve());
      }
    });
    const started = Date.now();
    while (Date.now() - started < 8000) {
      if (await isPortOpen(dbHost, dbPort)) break;
      await new Promise((r) => setTimeout(r, 150));
    }
    if (!(await isPortOpen(dbHost, dbPort))) {
      throw new Error(
        `Không thể kết nối MySQL ở ${dbHost}:${dbPort}. Hãy mở XAMPP Control Panel / manager-osx và bấm Start cho MySQL.`
      );
    }
  }

  await ensureDatabaseSchema(env);

  const children = [];

  // Kiểm tra Backend: nếu cổng mặc định đang bận bởi ứng dụng khác -> tự chọn cổng trống kế tiếp
  let backendAlreadySqas = false;
  if (await isAnyLocalhostOpen(backendPort)) {
    backendAlreadySqas = await httpCheck(backendPort, '/api/health', (code, body) => code === 200 && body.includes('SQAS Backend API'));
    if (!backendAlreadySqas) {
      backendPort = await findFreePort(backendPort + 1);
    }
  }

  // Kiểm tra Frontend: nếu cổng 5173 bận bởi ứng dụng khác -> tự chọn cổng trống kế tiếp
  let frontendAlreadySqas = false;
  if (await isAnyLocalhostOpen(frontendPort)) {
    frontendAlreadySqas = await httpCheck(frontendPort, '/', (code, body) => code === 200 && body.includes('SQAS'));
    if (!frontendAlreadySqas) {
      frontendPort = await findFreePort(frontendPort + 1);
    }
  }

  if (backendAlreadySqas) {
    console.log(`[SQAS] Backend SQAS đã chạy sẵn tại http://localhost:${backendPort}`);
  } else {
    children.push(
      spawnNodeDirect('Backend', BACKEND_DIR, ['src/server.js'], {
        PORT: String(backendPort),
        CLIENT_ORIGIN: `http://localhost:${frontendPort}`,
      })
    );
  }

  if (frontendAlreadySqas) {
    console.log(`[SQAS] Frontend SQAS đã chạy sẵn tại http://localhost:${frontendPort}`);
  } else {
    children.push(
      spawnNodeDirect(
        'Frontend',
        FRONTEND_DIR,
        ['node_modules/vite/bin/vite.js', '--host', '--port', String(frontendPort), '--strictPort'],
        {
          VITE_PORT: String(frontendPort),
          VITE_API_PORT: String(backendPort),
        }
      )
    );
  }

  const [beReady, feReady] = await Promise.all([
    waitForHttp(backendPort, '/api/health', (code, body) => code === 200 && body.includes('SQAS Backend API')),
    waitForHttp(frontendPort, '/', (code) => code === 200),
  ]);

  const loginUrl = `http://localhost:${frontendPort}/`;
  const elapsed = ((Date.now() - t0) / 1000).toFixed(2);

  if (beReady && feReady) {
    console.log(`[SQAS] Sẵn sàng trong ${elapsed}s! Địa chỉ: ${loginUrl}`);
    if (!noOpen) {
      openBrowser(loginUrl);
    }
  } else {
    console.log(`[SQAS] Dịch vụ đang khởi động... Hãy mở: ${loginUrl}`);
  }

  if (children.length === 0) {
    return;
  }

  console.log('[SQAS] Giữ cửa sổ Terminal này mở khi sử dụng. Nhấn Ctrl + C để dừng toàn bộ.');

  const shutdown = () => {
    console.log('\n[SQAS] Đang dừng Backend & Frontend...');
    for (const child of children) {
      if (!child.killed) {
        child.kill('SIGTERM');
      }
    }
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error('[SQAS] Lỗi khởi động:', err.message);
  process.exit(1);
});
