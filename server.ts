import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { createApp } from './server/app.ts';
import * as dataStore from './server/dataStore.ts';
import {
  buildProductOgMeta,
  injectOgMetaIntoHtml,
  resolvePublicOrigin,
} from './server/ogMeta.ts';

const PORT = Number(process.env.PORT) || 3000;
const app = createApp();
const httpServer = http.createServer(app);

async function startServer(): Promise<void> {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const enableHmr = process.env.ENABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: enableHmr ? { server: httpServer } : false,
        ws: enableHmr ? undefined : false,
        watch: enableHmr ? {} : null,
      },
      appType: 'spa',
    });

    if (!enableHmr) {
      app.get('/@vite/client', async (_req, res, next) => {
        try {
          const result = await vite.transformRequest('/@vite/client');
          if (!result) {
            next();
            return;
          }
          const patched = result.code.replace(
            /transport\.connect\(createHMRHandler\(handleMessage\)\);?/g,
            'void 0;'
          );
          res.status(200).type('application/javascript').send(patched);
        } catch (err) {
          next(err);
        }
      });
    }

    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', async (req, res, next) => {
      if (req.path.startsWith('/api/') || req.path.startsWith('/uploads/')) {
        next();
        return;
      }
      const indexPath = path.resolve(distDir, 'index.html');
      if (!fs.existsSync(indexPath)) {
        res.status(404).send('Build output not found.');
        return;
      }
      const productQuery = Number(req.query.product);
      if (Number.isInteger(productQuery) && productQuery > 0) {
        try {
          await dataStore.syncBeforeRead();
          const [product, settings] = await Promise.all([
            dataStore.getProductById(productQuery, true),
            dataStore.getPublicSettings(),
          ]);
          if (product) {
            const hostHeader = String(req.headers['x-forwarded-host'] || req.headers.host || '');
            const protoHeader = String(req.headers['x-forwarded-proto'] || req.protocol || 'https')
              .split(',')[0]
              .trim();
            const origin = resolvePublicOrigin(protoHeader, hostHeader);
            const html = fs.readFileSync(indexPath, 'utf8');
            res
              .status(200)
              .type('html')
              .send(injectOgMetaIntoHtml(html, buildProductOgMeta(product, settings, origin)));
            return;
          }
        } catch {
          // fall through to standard index.html
        }
      }
      res.sendFile(indexPath);
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`GENIE BAZAR server listening on http://localhost:${PORT}`);
  });
}

startServer();
