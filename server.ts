import path from 'node:path';
import express from 'express';
import { createApp } from './server/createApp.ts';
import { SqliteStorageBackend } from './server/sqliteStorage.ts';

const PORT = Number(process.env.PORT || 3000);

async function startServer() {
  const { app, store } = createApp(() => new SqliteStorageBackend());
  await store.init();

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://localhost:${PORT} (storage: ${store.mode})`);
  });
}

startServer();
