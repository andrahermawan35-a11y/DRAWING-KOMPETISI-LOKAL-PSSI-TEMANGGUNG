import type { IncomingMessage, ServerResponse } from 'node:http';
import { createApp } from './createApp.ts';

const { app, store } = createApp();

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  await store.init();
  return app(req, res);
}
