import dotenv from 'dotenv';
import type { Request, Response } from 'express';
import { createApiApp } from '../backend/app.ts';

dotenv.config();

const app = createApiApp();

export default function handler(req: Request, res: Response) {
  if (req.url) {
    try {
      const parsed = new URL(req.url, 'http://localhost');
      const rewrittenPath = parsed.searchParams.get('__path');
      if (rewrittenPath) {
        parsed.searchParams.delete('__path');
        const remainingQuery = parsed.searchParams.toString();
        req.url = `${rewrittenPath}${remainingQuery ? `?${remainingQuery}` : ''}`;
      }
    } catch {
      // Leave req.url as-is if parsing fails
    }
  }

  return app(req, res);
}
