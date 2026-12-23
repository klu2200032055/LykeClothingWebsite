import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

function createHfAuthCheckPlugin(hfToken: string): Plugin {
  return {
    name: 'lykhe-hf-auth-check',
    configureServer(server) {
      // Safe server-side diagnostic endpoint: NEVER returns the token value or PII.
      server.middlewares.use('/api/hf-auth-check', async (_req, res) => {
        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Cache-Control', 'no-store');

        if (!hfToken) {
          res.statusCode = 200;
          res.end(
            JSON.stringify({
              tokenConfigured: false,
              authenticated: false,
              accountTier: 'unauthenticated',
              whoamiStatus: null,
              message:
                'No server-side HF_TOKEN found in .env. Free ZeroGPU requests run unauthenticated with shared IP limits.',
            })
          );
          return;
        }

        try {
          const check = await fetch('https://huggingface.co/api/whoami-v2', {
            headers: { Authorization: `Bearer ${hfToken}` },
            signal: AbortSignal.timeout(10000),
          });
          if (!check.ok) {
            res.statusCode = 200;
            res.end(
              JSON.stringify({
                tokenConfigured: true,
                authenticated: false,
                accountTier: 'unknown',
                whoamiStatus: check.status,
                message:
                  check.status === 401 || check.status === 403
                    ? `Server-side HF_TOKEN was rejected by Hugging Face (HTTP ${check.status}). Verify or regenerate your token in .env and restart Vite.`
                    : `Could not verify HF_TOKEN right now (HTTP ${check.status}).`,
              })
            );
            return;
          }

          const info = (await check.json().catch(() => ({}))) as { isPro?: boolean };
          const tier = info.isPro ? 'pro' : 'free';
          res.statusCode = 200;
          res.end(
            JSON.stringify({
              tokenConfigured: true,
              authenticated: true,
              accountTier: tier,
              whoamiStatus: 200,
              message: info.isPro
                ? 'Server-side HF_TOKEN authenticated (Pro account — higher ZeroGPU quota, still rate-limited by Hugging Face).'
                : 'Server-side HF_TOKEN authenticated (Free account — higher priority than anonymous IP, but daily ZeroGPU duration is still capped by Hugging Face).',
            })
          );
        } catch (err) {
          res.statusCode = 200;
          res.end(
            JSON.stringify({
              tokenConfigured: true,
              authenticated: false,
              accountTier: 'unknown',
              whoamiStatus: null,
              message:
                err instanceof Error
                  ? `Network error checking HF_TOKEN: ${err.message}`
                  : 'Network error verifying HF_TOKEN with Hugging Face.',
            })
          );
        }
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const hfToken = (env.HF_TOKEN || '').trim();
  const fashnApiKey = (env.FASHN_API_KEY || '').trim();

  const attachAuthHeader = (token: string) => (proxy: any) => {
    proxy.on('proxyReq', (proxyReq: any) => {
      if (token) {
        // Explicitly set Authorization on every proxied request (uploads, POST /call, SSE GET, file downloads)
        proxyReq.setHeader('Authorization', `Bearer ${token}`);
      }
    });
    proxy.on('error', (err: Error, _req: any, res: any) => {
      if (res && !res.headersSent) {
        res.writeHead(502, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            error: 'UPSTREAM_PROXY_ERROR',
            message: `Local Vite proxy could not reach Hugging Face: ${err?.message || 'Upstream connection failed.'}`,
          })
        );
      }
    });
  };

  return {
    plugins: [react(), createHfAuthCheckPlugin(hfToken)],
    server: {
      proxy: {
        // Active FREE provider: Official Hugging Face FASHN VTON 1.5 ZeroGPU Space (Gradio API)
        // Proxied through Vite to eliminate browser CORS and keep HF_TOKEN strictly server-side.
        '/api/hf-vton': {
          target: 'https://fashn-ai-fashn-vton-1-5.hf.space',
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/api\/hf-vton/, ''),
          headers: hfToken ? { Authorization: `Bearer ${hfToken}` } : undefined,
          configure: attachAuthHeader(hfToken),
        },
        // Space metadata status check (sleeping / running / hardware)
        '/api/hf-meta': {
          target: 'https://huggingface.co/api/spaces/fashn-ai/fashn-vton-1.5',
          changeOrigin: true,
          rewrite: () => '',
          headers: hfToken ? { Authorization: `Bearer ${hfToken}` } : undefined,
          configure: attachAuthHeader(hfToken),
        },
        // Inactive future option: Paid FASHN.ai API (kept only for optional future use)
        '/api/fashn': {
          target: 'https://api.fashn.ai/v1',
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/api\/fashn/, ''),
          headers: fashnApiKey ? { Authorization: `Bearer ${fashnApiKey}` } : undefined,
          configure: attachAuthHeader(fashnApiKey),
        },
      },
    },
    build: {
      target: 'es2020',
      rollupOptions: {
        output: {
          manualChunks: {
            'react-vendor': ['react', 'react-dom', 'react-router-dom'],
            'three-vendor': ['three', '@react-three/fiber', '@react-three/drei'],
            'motion-vendor': ['framer-motion', 'gsap'],
            'supabase-vendor': ['@supabase/supabase-js'],
          },
        },
      },
    },
    optimizeDeps: {
      include: ['three', '@react-three/fiber', '@react-three/drei'],
    },
  };
});
