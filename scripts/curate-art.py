"""Vendor a pinned, explicitly selected subset of Wildfire Games art.

Usage: python scripts/curate-art.py /path/to/0ad-git-checkout
Then: python scripts/convert-art.py /tmp/empires-art-build.json
Only CC-BY-SA art is read. No game code is copied. Requires Pillow for browser texture conversion.
"""
import hashlib
import json
from pathlib import Path, PurePosixPath
import subprocess
import sys
import xml.etree.ElementTree as ET
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
SOURCE = Path(sys.argv[1])
REVISION = '61a3b9507d974084e6badb88a0826bd89a6d5b8b'
PREFIX = 'binaries/data/mods/public/art/'
OUT = ROOT / 'public/assets/0ad'
CACHE = Path('/tmp/empires-art-source')
records = {}
used_textures = set()

def fetch(path):
    if PurePosixPath(path).is_absolute() or '..' in PurePosixPath(path).parts:
        raise ValueError(f'Art source path escapes its source directory: {path}')
    target = CACHE / path
    if not target.exists():
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(subprocess.check_output(['git', '-C', str(SOURCE), 'show', f'{REVISION}:{PREFIX}{path}']))
    data = target.read_bytes()
    records[path] = {'path': PREFIX + path, 'sha256': hashlib.sha256(data).hexdigest()}
    return target

def texture(path, alpha=False):
    source = fetch('textures/' + ('' if path.startswith(('terrain/', 'animated/')) else 'skins/') + path)
    name = path.replace('/', '__').rsplit('.', 1)[0] + ('__cutout' if alpha else '') + '.webp'
    target = OUT / 'textures' / name
    used_textures.add(name)
    mode = 'RGBA' if alpha else 'RGB'
    cached_mode = None
    if target.exists():
        with Image.open(target) as cached: cached_mode = cached.mode
    if cached_mode != mode:
        # Normal-map alpha is material data, not transparency. WebP may discard
        # RGB under transparent pixels, so only actual foliage cutouts keep alpha.
        im = Image.open(source).convert(mode)
        maximum = 512 if '/ao/' in path or '_AO' in path else 1024
        im.thumbnail((maximum, maximum), Image.Resampling.LANCZOS)
        im.save(target, quality=93 if 'norm' in path else 90, method=4)
    return 'textures/' + name

def actor_parts(actor, index=0, depth=0):
    root = ET.parse(fetch('actors/' + actor)).getroot()
    variants = root.findall('./group/variant')
    meshes = [v for v in variants if v.find('mesh') is not None]
    if not meshes: return []
    chosen = meshes[min(index, len(meshes)-1)]
    active = [g.find('variant') for g in root.findall('group') if g.find('variant') is not None and g.find('variant/mesh') is None]
    active.append(chosen)
    textures = {t.get('name'): t.get('file') for v in active for t in v.findall('./textures/texture')}
    if 'baseTex' not in textures: raise RuntimeError(f'Missing texture: {actor}')
    alpha = actor.startswith('flora/') or '/flora/' in actor
    part = {'mesh': str(fetch('meshes/' + chosen.findtext('mesh'))), 'texture': texture(textures['baseTex'], alpha),
            'alpha': alpha, 'actor': actor}
    # Original alpha is a player-color mask for structures, not transparency.
    if textures.get('normTex') not in (None, 'default_norm.png'):
        part['normal'] = texture(textures['normTex'])
    if textures.get('aoTex'): part['ao'] = texture(textures['aoTex'])
    result = [part]
    if depth < 2 and actor.startswith('structures/'):
        for p in chosen.findall('./props/prop'):
            name = p.get('actor', '')
            if p.get('attachpoint') == 'root' and name.startswith('props/structures/') and not any(x in name for x in ('decals/', 'construction/', 'garrison', 'particle/')):
                result.extend(actor_parts(name, depth=depth+1))
    return result

def expanded_variant(variant):
    base = []
    if variant.get('file'):
        inherited = ET.parse(fetch('variants/' + variant.get('file'))).getroot()
        base.extend(expanded_variant(inherited))
    return [*base, variant]

def figure_parts(actor):
    """Resolve one authored idle variant and retain its attachment hierarchy."""
    parts = []
    def visit(name, parent=None, attachment='root', inherited_pose=None, depth=0):
        if depth > 6:
            raise RuntimeError(f'Attachment cycle/depth exceeded: {name}')
        root = ET.parse(fetch('actors/' + name)).getroot()
        if root.tag == 'qualitylevels':
            root = next(a for a in reversed([*root.findall('actor'), *root.findall('inline')]) if a.find('group') is not None)
        active = [v for group in root.findall('group') for v in expanded_variant(group.find('variant'))]
        meshes = [v.findtext('mesh') for v in active if v.find('mesh') is not None]
        if not meshes:
            raise RuntimeError(f'No selected mesh for {name}')
        textures = {t.get('name'): t.get('file') for v in active for t in v.findall('./textures/texture')}
        if 'baseTex' not in textures:
            raise RuntimeError(f'Missing texture for {name}')
        idle = next((a for v in active for a in v.findall('./animations/animation') if a.get('name', '').lower() == 'idle'), None)
        pose = str(fetch('animation/' + idle.get('file'))) if idle is not None else inherited_pose if attachment == 'root' else None
        part = {'actor': name, 'mesh': str(fetch('meshes/' + meshes[-1])), 'texture': texture(textures['baseTex']),
                'alpha': False, 'posed': True, 'pose': pose, 'parent': parent, 'attachment': attachment}
        if attachment == 'loaded-projectile':
            part['scale'] = 0.22
        if textures.get('normTex') not in (None, 'default_norm.png'):
            part['normal'] = texture(textures['normTex'])
        if textures.get('aoTex'):
            part['ao'] = texture(textures['aoTex'])
        index = len(parts)
        parts.append(part)
        props = {p.get('attachpoint'): p.get('actor', '') for v in active for p in v.findall('./props/prop')}
        for socket, child in props.items():
            if not child or socket == 'projectile' or any(tag in child for tag in ('particle/', 'decals/', 'garrison', '_water.', '_wake.')):
                continue
            visit(child, index, socket, pose, depth+1)
    visit(actor)
    return parts

selection = []
def model(id, actor, index=0): selection.append({'id': id, 'parts': actor_parts(actor, index)})
for style, folder, house_count in [('roman','romans',4),('han','han',4),('desert','ptolemies',3)]:
    for i in range(house_count): model(f'{style}-house-{i}', f'structures/{folder}/house.xml', i)
    centre = 'civil_centre' if style == 'han' else 'civic_centre'
    model(f'{style}-center', f'structures/{folder}/{centre}.xml')
    model(f'{style}-temple', f'structures/{folder}/temple.xml')
    model(f'{style}-market', f'structures/{folder}/market.xml')
for name in ['wall_long','wall_tower','wall_gate']:
    for style, folder in [('roman','romans'),('han','han')]:
        model(f'{style}-{name}', f'structures/{folder}/{name}.xml')
model('roman-amphitheater', 'structures/romans/amphitheater_pompeii.xml')
model('han-pagoda', 'structures/han/pagoda.xml')
for i in range(2): model(f'pine-{i}', 'flora/trees/pine.xml', 15+i)
for i in range(2): model(f'oak-{i}', 'flora/trees/oak.xml', i)
model('palm', 'flora/trees/palm_cretan_date.xml')
for i, actor in enumerate(['stone_granite_greek_large', 'stone_granite_greek_boulder', 'stone_granite_greek_med']): model(f'rock-{i+1}', f'geology/{actor}.xml')
model('wheat', 'props/flora/farming_wheat_harvest_a.xml')
model('grass', 'props/flora/grass_field_lush_short.xml')
model('soldier', 'campaigns/units/mace_soldier.xml')
model('commander', 'campaigns/units/mace_alexander.xml')
model('galley', 'structures/romans/bireme.xml')
for id, actor in {
    'scout': 'units/athenians/infantry_javelinist_b.xml',
    'archer': 'units/athenians/infantry_archer_b.xml',
    'cavalry': 'units/athenians/cavalry_javelinist_b_m.xml',
    'catapult': 'units/athenians/siege_rock.xml',
    'merchant-cart': 'units/athenians/trader.xml',
    'transport': 'structures/romans/merchantman.xml',
    'sailing-warship': 'structures/athenians/trireme.xml',
}.items():
    selection.append({'id': id, 'parts': figure_parts(actor)})

terrain = {}
for id, path in {
  'grass': 'aegean_anatolia/grass_dirt_01.png',
  'grass-normal': 'aegean_anatolia/grass_dirt_01_norm.png',
  'dry-grass': 'aegean_anatolia/grass_dirt_03.png',
  'dirt': 'aegean_anatolia/dirt_01.png',
  'sand': 'aegean_anatolia/sand_01.png',
  'cliff': 'aegean_anatolia/cliff_01.png',
  'cliff-normal': 'aegean_anatolia/cliff_01_norm.png',
}.items(): terrain[id] = texture('terrain/types/' + path)
terrain['water-normal'] = texture('animated/water/lake/normal0001.png')
for path in (OUT / 'textures').iterdir():
    if path.name not in used_textures: path.unlink()

license_file = fetch('LICENSE.txt')
(OUT / 'LICENSE.txt').write_bytes(license_file.read_bytes())
manifest = {
  'author': 'Wildfire Games', 'authorUrl': 'https://wildfiregames.com/',
  'license': 'CC-BY-SA-3.0', 'licenseUrl': 'https://creativecommons.org/licenses/by-sa/3.0/',
  'repository': 'https://github.com/0ad/0ad', 'revision': REVISION,
  'modifications': 'Selected actor meshes converted from COLLADA to normalized, static GLB. Unit idle poses and weighted skin are baked; equipment is placed at source sockets. Loaded siege ammunition is resized. Textures converted to WebP with opaque material data and foliage transparency, limited to 1024px (512px for separate AO atlases). Optional effects omitted. Materials adapted for Three.js. Derivatives retain CC-BY-SA-3.0.',
  'models': {m['id']: {'file': f"models/{m['id']}.glb", 'actors': sorted(set(p['actor'] for p in m['parts']))} for m in selection},
  'terrain': terrain, 'sources': list(records.values()),
}
(OUT / 'manifest.json').write_text(json.dumps(manifest, indent=2) + '\n')
Path('/tmp/empires-art-build.json').write_text(json.dumps({'output': str(OUT), 'models': selection}))
print(f'Curated {len(selection)} models, {len(terrain)} terrain maps, {len(records)} source files.')
