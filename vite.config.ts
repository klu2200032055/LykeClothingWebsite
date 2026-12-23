import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');

  return {
    plugins: [react()],
    server: {
      proxy: {
        // Active FREE provider: Official Hugging Face FASHN VTON 1.5 ZeroGPU Space (Gradio API)
        // Proxied through Vite to eliminate browser CORS and keep optional HF_TOKEN server-side.
        '/api/hf-vton': {
          target: 'https://fashn-ai-fashn-vton-1-5.hf.space',
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/api\/hf-vton/, ''),
          headers: env.HF_TOKEN
            ? { Authorization: `Bearer ${env.HF_TOKEN}` }
            : undefined,
        },
        // Inactive future option: Space metadata status check (sleeping / running / hardware)
        '/api/hf-meta': {
          target: 'https://huggingface.co/api/spaces/fashn-ai/fashn-vton-1.5',
          changeOrigin: true,
          rewrite: () => '',
          headers: env.HF_TOKEN
            ? { Authorization: `Bearer ${env.HF_TOKEN}` }
            : undefined,
        },
        // Inactive future option: Paid FASHN.ai API (kept only for optional future use)
        '/api/fashn': {
          target: 'https://api.fashn.ai/v1',
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/api\/fashn/, ''),
          headers: env.FASHN_API_KEY
            ? { Authorization: `Bearer ${env.FASHN_API_KEY}` }
            : undefined,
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
