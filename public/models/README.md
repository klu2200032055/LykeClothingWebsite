# LYKHÉ Licensed 3D Asset Directory

No `.glb`, `.gltf`, `.bin`, `.hdr`, or `.exr` files are currently installed in this repository.
**Do NOT commit copyrighted source models if your licence prohibits public GitHub redistribution.**

## Option 1 — Local Development Placement
Place your optimized glTF 2.0 (`.glb`) files here (or keep them in Supabase Storage for production):

- **Human Models** (`public/models/humans/`):
  - `female-model.glb` — Adult female fashion model (rigged humanoid, height ~177 cm, upright +Y axis, facing +Z, 2K–4K PBR textures, under 50 MB)
  - `male-model.glb` — Adult male fashion model (rigged humanoid, height ~186 cm, upright +Y axis, facing +Z, 2K–4K PBR textures, under 50 MB)

- **Garment Models** (`public/models/garments/`):
  - Name matching each product slug (e.g. `valois-belted-cashmere-coat.glb`, `sorbonne-double-breasted-overcoat.glb`, `kildare-ribbed-cashmere-turtleneck.glb`)
  - **Recommended:** Exported from **CLO3D / Marvelous Designer**, Draco compressed, rigged with matching bone names/hierarchy to the human model (`SkinnedMesh`) for body-following movement.
  - Static meshes load cleanly as **rigid placement only** — the studio explicitly reports when a garment lacks skin weights.

## Option 2 — Supabase Storage Upload (Recommended for Production)
1. Configure `.env` with `VITE_SUPABASE_URL` & `VITE_SUPABASE_ANON_KEY`.
2. Run migrations `004_virtual_tryon_studio.sql`, `005_private_tryon_storage.sql`, and `006_3d_asset_integrity.sql`.
3. Sign in as an admin and upload your validated `.glb` files in **`/admin` → 3D Assets**.
4. If your licence forbids public download URLs, set `fashion-3d-assets` bucket `public = false` and check **Require Signed URL** on each asset record.
