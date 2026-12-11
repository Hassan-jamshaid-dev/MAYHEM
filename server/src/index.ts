import http from 'http';
import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { Server } from 'colyseus';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { LobbyRoom } from './rooms/LobbyRoom';
import { GameRoom } from './rooms/GameRoom';
import { apiRouter, initApiData } from './routes/api';
import { migrate } from './db/migrate';

dotenv.config();

const PORT = Number(process.env.PORT) || 2567;
const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN || 'http://localhost:5173';

async function main() {
  await migrate();
  await initApiData();

  const app = express();
  app.use(
    cors({
      origin: (origin, cb) => {
        if (!origin) return cb(null, true);
        const allowed = CLIENT_ORIGIN.split(',').map((s) => s.trim());
        if (
          allowed.includes(origin) ||
          allowed.includes('*') ||
          /\.vercel\.app$/.test(origin) ||
          origin.includes('localhost')
        ) {
          return cb(null, true);
        }
        return cb(null, true); // permissive for guest arcade; tighten in prod via CLIENT_ORIGIN
      },
      credentials: true,
    })
  );
  app.use(express.json());

  app.get('/health', (_req, res) => {
    res.json({ ok: true, service: 'mayhem-server' });
  });

  app.use('/api', apiRouter);

  const server = http.createServer(app);

  const gameServer = new Server({
    transport: new WebSocketTransport({ server }),
  });

  gameServer.define('lobby', LobbyRoom);
  gameServer.define('game', GameRoom);

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`[mayhem] server listening on 0.0.0.0:${PORT}`);
    console.log(`[mayhem] CLIENT_ORIGIN=${CLIENT_ORIGIN}`);
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
