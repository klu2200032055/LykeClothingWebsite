# LYKHÉ â€” Architectural Ready-to-Wear, Photorealistic 3D Studio & AI Virtual Try-On

A production-ready fashion e-commerce platform combining a luxury storefront with:
1. **Virtual 3D Fashion Studio (`/virtual-studio`)** â€” strictly real-asset rigged GLB studio (zero cartoonish procedural geometry).
2. **AI Virtual Try-On Studio (`/ai-try-on`)** â€” powered by **FASHN VTON v1.5** (`Apache 2.0`, commercial use permitted) via Supabase Edge Functions and private expiring storage.
3. **AI Style Recommendation Engine (`/style-recommendation`)** â€” live catalog-driven outfit pairings, color harmony, and size-chart suggestions connected directly to both studios.

---

## Asset & Model License Audit

| Component | Source / Tool | License | Commercial Use | Status |
|---|---|---|---|---|
| **AI Virtual Try-On** | [fashn-AI/fashn-vton-1.5](https://github.com/fashn-AI/fashn-vton-1.5) / [HuggingFace](https://huggingface.co/fashn-ai/fashn-vton-1.5) | **Apache 2.0** | Yes | Wired via `supabase/functions/ai-try-on` & `services/vton-server/` |
| **Managed Try-On API** | `https://api.fashn.ai` | Commercial API | Yes (~$0.075/credit, $7.50 min) | Optional alternative to self-hosting |
| **3D Human Models** | Reallusion Character Creator 4 (CC4) / Renderpeople / Humano3D | Commercial license required | Yes (once purchased) | Slot ready (`human_models.model_glb_url`); **no cartoon substitutes** |
| **3D Garments** | CLO3D / Marvelous Designer rigged `.glb` exports | Commercial subscription | Yes | Slot ready (`garment_3d_assets.model_glb_url`); **no primitive boxes/cylinders** |
| **Editorial Photography** | Bundled locally in `public/images/` | Project assets | Yes | 12/12 verified HTTP 200 |

*(Note: Epic MetaHuman is restricted outside Unreal Engine ecosystems, so CC4, Renderpeople, Humano3D, or CLO3D avatars are recommended for standalone WebGL `.glb` delivery.)*

---

## Database & Storage Migrations (Supabase)

Run in order inside the Supabase SQL Editor:
1. `supabase/migrations/001_initial_schema.sql`
2. `supabase/migrations/002_rls_policies.sql`
3. `supabase/migrations/003_storage_buckets.sql`
4. `supabase/migrations/004_virtual_tryon_studio.sql`
5. `supabase/migrations/005_private_tryon_storage.sql`
6. `supabase/seed.sql`

---

## Deploying the Real AI Virtual Try-On Backend (FASHN VTON 1.5)

### Option A: Managed FASHN.ai Cloud API (Recommended Fastest Setup)
```bash
supabase functions deploy ai-try-on
supabase functions deploy ai-try-on-cleanup
supabase secrets set FASHN_API_KEY=your_fashn_api_key
```

### Option B: Self-Hosted GPU Inference Server (Apache 2.0)
- **Hardware Requirement:** NVIDIA CUDA GPU with **>= 8 GB VRAM** (`bfloat16` on Ampere+ GPUs; ~5s on H100).
- Server code is included in `services/vton-server/` (`main.py`, `requirements.txt`, `Dockerfile`).
```bash
cd services/vton-server
docker build -t lykhe-vton-server .
docker run --gpus all -p 8080:8080 -e VTON_SHARED_SECRET=your_secret lykhe-vton-server
```
Then configure Supabase Edge Function secrets:
```bash
supabase secrets set VTON_INFERENCE_URL=https://your-gpu-host/v1/try-on
supabase secrets set VTON_SHARED_SECRET=your_secret
```

**Security Guarantee:** `FASHN_API_KEY`, `VTON_SHARED_SECRET`, `SUPABASE_SERVICE_ROLE_KEY`, and `STRIPE_SECRET_KEY` are strictly server-side secrets and are never exposed in React frontend code.

---

## Local Development & Build

```bash
npm install
cp .env.example .env
npm run dev
npm run typecheck
npm run build
```
