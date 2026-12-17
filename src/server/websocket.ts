import type { Server as HttpServer } from 'node:http';
import { WebSocket, WebSocketServer } from 'ws';
import { extractSessionCookie, resolveUserFromToken } from './auth.ts';

interface ClientMeta {
  userId: string;
  rooms: Set<string>;
}

const clients = new Map<WebSocket, ClientMeta>();

export function setupWebSocketServer(server: HttpServer): void {
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (request, socket, head) => {
    try {
      const url = new URL(request.url || '/', 'http://localhost');
      if (url.pathname !== '/ws') {
        return;
      }
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
    } catch {
      socket.destroy();
    }
  });

  wss.on('connection', async (ws, req) => {
    ws.on('error', () => {
      clients.delete(ws);
    });
    const url = new URL(req.url || '/ws', 'http://localhost');
    const token = url.searchParams.get('token') || extractSessionCookie(req.headers.cookie);
    let userId = '';

    if (token) {
      const user = await resolveUserFromToken(token);
      if (user) userId = user.id;
    }

    if (!userId) {
      ws.close(4001, 'Unauthorized');
      return;
    }

    clients.set(ws, { userId, rooms: new Set([`user:${userId}`]) });

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString()) as { type?: string; conversationId?: string };
        const meta = clients.get(ws);
        if (!meta) return;
        if (msg.type === 'conversation:join' && msg.conversationId) {
          meta.rooms.add(`conv:${msg.conversationId}`);
        } else if (msg.type === 'conversation:leave' && msg.conversationId) {
          meta.rooms.delete(`conv:${msg.conversationId}`);
        }
      } catch {
        // Ignore malformed client frames
      }
    });

    ws.on('close', () => {
      clients.delete(ws);
    });
  });
}

export function broadcastToConversation(conversationId: string, event: string, payload: unknown): void {
  const room = `conv:${conversationId}`;
  const frame = JSON.stringify({ event, payload });
  for (const [ws, meta] of clients.entries()) {
    if (ws.readyState === WebSocket.OPEN && meta.rooms.has(room)) {
      ws.send(frame);
    }
  }
}

export function broadcastToUser(userId: string, event: string, payload: unknown): void {
  const room = `user:${userId}`;
  const frame = JSON.stringify({ event, payload });
  for (const [ws, meta] of clients.entries()) {
    if (ws.readyState === WebSocket.OPEN && meta.rooms.has(room)) {
      ws.send(frame);
    }
  }
}
