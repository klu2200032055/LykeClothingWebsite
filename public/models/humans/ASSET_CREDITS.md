# LYKHÉ — 3D Human Model Asset Credits & Licence Verification

Both local human 3D models installed in this directory are **100% free, verified CC0 1.0 Universal (Public Domain)** assets. Commercial use, modification, and redistribution are explicitly permitted with **no attribution required**, no sign-up, and no watermarks.

---

## 1. Elena — Adult Female Fashion Model (`elena.glb`)

- **Original Asset Name:** Realistic Young Woman
- **Source Page:** https://mint.gg/free-3d-models/realistic-young-woman
- **Direct Download URL:** https://mint.gg/free-3d-models/download/realistic-young-woman.glb
- **Collection:** https://mint.gg/free-3d-models/collection/realistic-humans
- **Creator / Publisher:** Mint (`mint.gg`)
- **Licence:** **CC0 1.0 Universal (Public Domain Dedication)** — https://creativecommons.org/publicdomain/zero/1.0/
- **Commercial Use:** Permitted (copy, modify, distribute, and ship commercially)
- **Attribution Required:** No
- **Local File:** `public/models/humans/elena.glb`
- **File Size:** `1,329,952 bytes` (~1.27 MB)
- **Format:** Binary glTF 2.0 (`pygltflib@v1.16.5`)
- **Geometry:** 1 mesh, **19,840 triangles**
- **Materials & Embedded PBR Textures:** 1 PBR material with **3 embedded JPEG maps** (`baseColorTexture` 226 KB, `metallicRoughnessTexture` 185 KB, `normalTexture` 256 KB)
- **Initial Clothing:** White tailored V-neck blouse, black slim trousers, minimalist black flats
- **Rig / Skeleton:** **Static mesh (`0 bones`, `0 skins`, `0 animation clips`)**
- **Raw Bounding Box Height:** `1.904` units (normalized automatically to `1.77 m` standing at `y = 0` inside `RealHumanStage3D.tsx`)
- **Modifications Made:** None (unmodified original binary)

---

## 2. Julien — Adult Male Fashion Model (`julien.glb`)

- **Original Asset Name:** Realistic Young Man
- **Source Page:** https://mint.gg/free-3d-models/realistic-young-man
- **Direct Download URL:** https://mint.gg/free-3d-models/download/realistic-young-man.glb
- **Collection:** https://mint.gg/free-3d-models/collection/realistic-humans
- **Creator / Publisher:** Mint (`mint.gg`)
- **Licence:** **CC0 1.0 Universal (Public Domain Dedication)** — https://creativecommons.org/publicdomain/zero/1.0/
- **Commercial Use:** Permitted (copy, modify, distribute, and ship commercially)
- **Attribution Required:** No
- **Local File:** `public/models/humans/julien.glb`
- **File Size:** `1,646,628 bytes` (~1.57 MB)
- **Format:** Binary glTF 2.0 (`pygltflib@v1.16.5`)
- **Geometry:** 1 mesh, **19,988 triangles**
- **Materials & Embedded PBR Textures:** 1 PBR material with **3 embedded JPEG maps** (`baseColorTexture` 314 KB, `metallicRoughnessTexture` 198 KB, `normalTexture` 454 KB)
- **Initial Clothing:** Slate grey crewneck t-shirt, blue denim jeans, white minimalist sneakers
- **Rig / Skeleton:** **Static mesh (`0 bones`, `0 skins`, `0 animation clips`)**
- **Raw Bounding Box Height:** `1.891` units (normalized automatically to `1.86 m` standing at `y = 0` inside `RealHumanStage3D.tsx`)
- **Modifications Made:** None (unmodified original binary)

---

## Why Mint.gg CC0 Was Selected Over Vinish.dev Rigged Alternatives

During side-by-side binary and visual inspection, **Vinish.dev** (`CC BY 4.0`, `casual-woman.glb` / `casual-man.glb`) offered a 17-joint skeleton + `Idle`/`Walk`/`Run` clips, **but** had lower geometry (`~13.5k` tris), **zero normal maps**, and flat stylized textures (`5–12 KB`). **Mint.gg** provided far higher visual realism, full PBR normal/roughness/albedo maps (`185–454 KB` each), natural adult facial features, contemporary basic clothing matching LYKHÉ's aesthetic, and **CC0 1.0 Public Domain** licensing.

### Upgrading to Rigged Animation (Optional Future Step)
Because `elena.glb` and `julien.glb` are static CC0 meshes, they can legally be auto-rigged anytime using **Adobe Mixamo** (free) or **Blender Rigify** (free) and re-exported as glTF 2.0 `.glb` — the Virtual Studio's `RealHumanStage3D.tsx` automatically detects any added skeleton, enables animation clip playback, and binds compatible skinned CLO3D/Mixamo garment `.glb`s.
