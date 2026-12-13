# Historical art credits

Original author: **Wildfire Games**, https://wildfiregames.com/

Source: https://github.com/0ad/0ad at commit `61a3b9507d974084e6badb88a0826bd89a6d5b8b`.

License: **Creative Commons Attribution-ShareAlike 3.0**, https://creativecommons.org/licenses/by-sa/3.0/. The original license notice is included in `LICENSE.txt`. All the art files in this directory, including converted and resized derivatives, retain this license. This directory contains no Civilization VII assets.

The manifest records all selected source files and their SHA-256 checksums. Only files from the upstream `binaries/data/mods/public/art` directory are used. Optional effects and some decorative props are omitted. COLLADA scenes are converted to indexed GLB, scene transforms are applied, horizontal dimensions are normalized, and UVs/normals are preserved. The additional unit assemblies resolve source variants, bake one authored idle pose with weighted skinning, and preserve equipment at its socket. Loaded siege ammunition is resized for the adapted launcher. Runtime animation clips are not exported. PNG/DDS textures are converted to WebP and limited to 1024 pixels (512 pixels for separate ambient-occlusion atlases). Materials are adapted for Three.js, including ambient occlusion, normal mapping and foliage alpha cutouts.

Reproduce from the project root with Python, NumPy and Pillow:

```
git clone --depth 1 --filter=blob:none --no-checkout https://github.com/0ad/0ad.git /tmp/0ad-art
# Fetch the pinned revision if upstream HEAD has changed.
python scripts/curate-art.py /tmp/0ad-art
python scripts/convert-art.py /tmp/empires-art-build.json
npm run test:art-pipeline
```

The scripts fetch only the selected art blobs using Git. Nothing is fetched from third-party sites while playing; all assets are served by this project. No game-dev CLI or Blender installation is required.

Normal/ambient-occlusion maps and opaque surface textures are encoded as RGB. Only foliage cutouts retain transparency. This preserves color data in sources whose alpha channel stores material information; encoding that channel as transparency can cause WebP to discard the underlying normal vectors.
