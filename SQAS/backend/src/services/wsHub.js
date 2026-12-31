const { WebSocketServer } = require('ws');
const jwt = require('jsonwebtoken');
const env = require('../config/env');

// Map<sessionIdString, Set<WebSocket>>
const sessionRooms = new Map();

function initWebSocket(server) {
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws, req) => {
    ws.isAlive = true;
    ws.subscribedSessions = new Set();

    try {
      const url = new URL(req.url, 'http://localhost');
      const token = url.searchParams.get('token');
      if (!token) {
        ws.close(4001, 'Unauthorized');
        return;
      }
      const decoded = jwt.verify(token, env.jwt.secret);
      ws.user = { id: decoded.userId, role: decoded.role };
    } catch {
      ws.close(4001, 'Invalid token');
      return;
    }

    ws.on('pong', () => {
      ws.isAlive = true;
    });

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString());
        if (msg.type === 'subscribe' && msg.sessionId) {
          const sid = String(msg.sessionId);
          if (!sessionRooms.has(sid)) {
            sessionRooms.set(sid, new Set());
          }
          sessionRooms.get(sid).add(ws);
          ws.subscribedSessions.add(sid);
          ws.send(JSON.stringify({ type: 'subscribed', sessionId: Number(sid) }));
        } else if (msg.type === 'unsubscribe' && msg.sessionId) {
          const sid = String(msg.sessionId);
          if (sessionRooms.has(sid)) {
            sessionRooms.get(sid).delete(ws);
          }
          ws.subscribedSessions.delete(sid);
        }
      } catch {
        // Ignore malformed WS messages
      }
    });

    ws.on('close', () => {
      for (const sid of ws.subscribedSessions) {
        const room = sessionRooms.get(sid);
        if (room) {
          room.delete(ws);
          if (room.size === 0) {
            sessionRooms.delete(sid);
          }
        }
      }
    });
  });

  const heartbeat = setInterval(() => {
    wss.clients.forEach((ws) => {
      if (!ws.isAlive) {
        return ws.terminate();
      }
      ws.isAlive = false;
      ws.ping();
    });
  }, 25000);
  heartbeat.unref();

  server.on('close', () => {
    clearInterval(heartbeat);
    wss.close();
  });

  wss.on('close', () => {
    clearInterval(heartbeat);
  });

  return wss;
}

function broadcastSessionUpdate(sessionId, payload) {
  const sid = String(sessionId);
  const room = sessionRooms.get(sid);
  if (!room || room.size === 0) return;

  const data = JSON.stringify({
    type: 'attendance:updated',
    sessionId: Number(sessionId),
    ...payload,
  });

  for (const client of room) {
    if (client.readyState === 1) {
      client.send(data);
    }
  }
}

module.exports = {
  initWebSocket,
  broadcastSessionUpdate,
};
