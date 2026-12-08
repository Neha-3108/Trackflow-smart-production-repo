import 'dotenv/config';
import express, { type Express } from 'express';
import { initSchema, seedDemoData } from './db.ts';
import { apiRouter } from './routes.ts';

let appInstance: Express | null = null;
let initialized = false;

export function ensureInitialized(): void {
  if (!initialized) {
    initSchema();
    seedDemoData(false);
    initialized = true;
  }
}

export function createApiApp(): Express {
  ensureInitialized();
  if (appInstance) {
    return appInstance;
  }

  const app = express();
  app.use(express.json({ limit: '10mb' }));
  app.use('/api', apiRouter);

  appInstance = app;
  return app;
}
