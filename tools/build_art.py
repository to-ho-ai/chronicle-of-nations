"""Build Chronicle of Nations' art atlas from Freeciv's Amplio2 tileset.
Usage: python3 -I build_art.py <freeciv/data dir> <output dir>
Only reads PNG and .spec text; crops the sprites the game uses into one atlas + JSON index."""
import sys, re, json, os
from PIL import Image

DATA, OUT = sys.argv[1], sys.argv[2]

def parse_spec(path):
    """Return {tag: (png_path, x, y, w, h)} for all grid sections in a .spec file."""
    txt = open(path, encoding='utf-8', errors='replace').read()
    gfx = re.search(r'^gfx\s*=\s*"([^"]+)"', txt, re.M).group(1)
    png = os.path.join(DATA, gfx + '.png')
    out = {}
    for sec in re.finditer(r'^\[(grid_[^\]]*)\](.*?)(?=^\[|\Z)', txt, re.S | re.M):
        body = sec.group(2)
        def num(k, d=0):
            m = re.search(r'^\s*' + k + r'\s*=\s*(-?\d+)', body, re.M)
            return int(m.group(1)) if m else d
        x0, y0, dx, dy, pb = num('x_top_left'), num('y_top_left'), num('dx'), num('dy'), num('pixel_border')
        tm = re.search(r'tiles\s*=\s*\{(.*?)\}', body, re.S)
        if not tm: continue
        for line in tm.group(1).splitlines():
            line = line.split(';')[0]
            m = re.match(r'\s*(\d+)\s*,\s*(\d+)\s*,\s*(.*)$', line)
            if not m: continue
            r, c = int(m.group(1)), int(m.group(2))
            for tag in re.findall(r'"([^"]+)"', m.group(3)):
                out[tag] = (png, x0 + c * (dx + pb), y0 + r * (dy + pb), dx, dy)
    return out

specs = {}
for f in ['terrain1', 'terrain2', 'hills', 'mountains', 'ocean', 'extra_units', 'units', 'worker_unit', 'cities', 'activities', 'bases', 'water']:
    specs.update(parse_spec(os.path.join(DATA, 'amplio2', f + '.spec')))

want = {}   # our name -> freeciv tag
for t in ['desert', 'plains', 'grassland', 'forest', 'hills', 'mountains', 'tundra', 'jungle', 'swamp', 'arctic']:
    want['base.' + t] = 't.l0.%s1' % t
for kind in ['forest', 'hills', 'mountains', 'jungle']:
    for n in range(16):
        tag = 't.l1.%s_n%de%ds%dw%d' % (kind, n & 1, (n >> 1) & 1, (n >> 2) & 1, (n >> 3) & 1)
        want['l1.%s.%d' % (kind, n)] = tag
L = 'dsl'
for a in L:
    for b in L:
        for c in L:
            for d in L:
                want['cg.%s%s%s%s' % (a, b, c, d)] = 't.l0.cellgroup_%s_%s_%s_%s' % (a, b, c, d)
want['dither'] = 't.dither_tile'
for ours, fc in {'wheat': 'wheat', 'horses': 'horses', 'fish': 'fish', 'game.forest': 'forest_game', 'game.tundra': 'tundra_game', 'oasis': 'oasis', 'gold': 'gold', 'iron': 'iron', 'whales': 'whales', 'fruit': 'fruit', 'buffalo': 'buffalo', 'peat': 'peat', 'coal': 'coal', 'oil': 'oil', 'oil.glacier': 'arctic_oil', 'gems': 'gems', 'silk': 'silk', 'spices': 'spice', 'wine': 'wine', 'furs': 'furs'}.items():
    want['sp.' + ours] = 'ts.%s:0' % fc
want['imp.farm'] = 'tx.irrigation:0'
want['imp.mine'] = 'tx.mine:0'
want['imp.hut'] = 'tx.village:0'
for d in ['isolated', 'n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw']:
    want['road.' + d] = 'road.road_%s:0' % d
want['fortified'] = 'unit.fortified'
RULES_JS = open(os.path.join(OUT, '..', 'js', 'rules.js'), encoding='utf-8').read()
ARTS = sorted(set(re.findall(r"\bart:\s*'([a-z_]+)'", RULES_JS)))
for art in ARTS:
    want['unit.' + art] = 'u.%s_Idle:0' % art
for d in ['isolated', 'n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw']:
    want['rail.' + d] = 'road.rail_%s:0' % d
for n in range(16):
    want['river.%d' % n] = 'road.river_s_n%de%ds%dw%d:0' % (n & 1, (n >> 1) & 1, (n >> 2) & 1, (n >> 3) & 1)
for d in ['n', 'e', 's', 'w']:
    want['river.out.' + d] = 'road.river_outlet_%s:0' % d
want['imp.pollution'] = 'tx.pollution:0'
want['base.fortress_bg'] = 'base.fortress_bg:0'
want['base.fortress_fg'] = 'base.fortress_fg:0'
want['base.airbase'] = 'base.airbase_mg:0'
for style in ['celtic', 'european', 'classical', 'babylonian', 'asian', 'tropical', 'industrial', 'electricage', 'modern']:
    for i in range(5):
        want['city.%s.%d' % (style, i)] = 'city.%s_city_%d:0' % (style, i)
        want['wall.%s.%d' % (style, i)] = 'city.%s_wall_%d:0' % (style, i)

def lookup(tag):
    if tag in specs: return specs[tag]
    base = tag.split(':')[0]
    for k in specs:
        if k.split(':')[0] == base: return specs[k]
    return None

images, missing = {}, []
sprites = {}
for name, tag in want.items():
    src = lookup(tag)
    if not src: missing.append((name, tag)); continue
    png, x, y, w, h = src
    if png not in images: images[png] = Image.open(png).convert('RGBA')
    sprites[name] = images[png].crop((x, y, x + w, y + h))
FLAGS = dict(re.findall(r"name:\s*'([^']+)',[^\n]*?flag:\s*'([a-z_]+)'", RULES_JS))
FLAGS['Barbarians'] = 'barbarian'
for civ, f in FLAGS.items():
    sprites['flag.' + civ] = Image.open(os.path.join(DATA, 'flags', f + '.png')).convert('RGBA')

# shelf-pack into one atlas
order = sorted(sprites, key=lambda k: (-sprites[k].size[1], k))
W, x, y, rowh, index = 1536, 0, 0, 0, {}
for k in order:
    w, h = sprites[k].size
    if x + w > W: x, y, rowh = 0, y + rowh + 1, 0
    index[k] = [x, y, w, h]; x += w + 1; rowh = max(rowh, h)
H = y + rowh
atlas = Image.new('RGBA', (W, H), (0, 0, 0, 0))
for k, (x, y, w, h) in index.items(): atlas.paste(sprites[k], (x, y))
atlas.save(os.path.join(OUT, 'amplio2.png'), optimize=True)
json.dump({'tile': [96, 48], 'sprites': index}, open(os.path.join(OUT, 'amplio2.json'), 'w'), separators=(',', ':'))
print('sprites', len(index), 'atlas', W, H, 'missing', missing)
