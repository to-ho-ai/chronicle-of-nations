import re, sys, json, os
SRC = sys.argv[1]; OUT = sys.argv[2]
TER = {'a': 'i', 'i': 'i', 'd': 'd', 'f': 'f', 'g': 'g', 'h': 'h', 'j': 'j', 'm': 'm', 'p': 'p', 's': 's', 't': 't', ' ': 'o', ':': 'o', '+': 'o'}
EXTRA2OURS = {'Gold': 'gold', 'Iron': 'iron', 'Game': 'game', 'Furs': 'furs', 'Coal': 'coal', 'Fish': 'fish', 'Fruit': 'fruit', 'Gems': 'gems',
              'Buffalo': 'buffalo', 'Wheat': 'wheat', 'Oasis': 'oasis', 'Peat': 'peat', 'Pheasant': 'game', 'Resources': 'horses', 'Silk': 'silk',
              'Spice': 'spices', 'Whales': 'whales', 'Wine': 'wine', 'Oil': 'oil'}
NATIONS = {'Romans': ['Roman'], 'Egyptians': ['Egyptian'], 'Chinese': ['Chinese', 'Han'], 'Persians': ['Persian'], 'Malians': ['Malian', 'Mali'],
           'English': ['English'], 'Japanese': ['Japanese'], 'Aztecs': ['Aztec'], 'Greeks': ['Greek'], 'Mongols': ['Mongol'],
           'Vikings': ['Viking', 'Norwegian', 'Danish'], 'Zulus': ['Zulu'], 'Ottomans': ['Ottoman', 'Turkish'], 'Russians': ['Russian'],
           'Incas': ['Inca', 'Peruvian'], 'Arabs': ['Arab', 'Saudi'], 'French': ['French'], 'Germans': ['German'], 'Spanish': ['Spanish', 'Castilian'],
           'Indians': ['Indian', 'Mauryan'], 'Koreans': ['Korean'], 'Babylonians': ['Babylonian', 'Assyrian', 'Iraqi'], 'Americans': ['American', 'Iroquois'],
           'Ethiopians': ['Ethiopian']}
out = {}
for name, fn in [('small', 'earth-small.sav'), ('large', 'earth-large.sav')]:
    txt = open(os.path.join(SRC, fn), encoding='utf-8').read()
    W = int(re.search(r'"xsize",(\d+)', txt).group(1)); H = int(re.search(r'"ysize",(\d+)', txt).group(1))
    rows = [re.search(r'^t%04d="(.*)"$' % y, txt, re.M).group(1) for y in range(H)]
    ev = re.search(r'extras_vector=(.*)', txt).group(1); ev = re.findall(r'"([^"]+)"', ev)
    nl = (len(ev) + 3) // 4
    layers = []
    for L in range(nl):
        layers.append([re.search(r'^e%02d_%04d="(.*)"$' % (L, y), txt, re.M).group(1) for y in range(H)])
    def extras(x, y):
        res = []
        for i, e in enumerate(ev):
            v = int(layers[i // 4][y][x], 16)
            if v & (1 << (i % 4)): res.append(e)
        return res
    ter = [[TER[c] for c in r] for r in rows]
    # remove the polar ice strip on the outermost rows so continents don't join over the pole
    for y in [0, H - 1]:
        for x in range(W):
            ter[y][x] = 'o'
    # find the Pacific seam: the column with the least land (rows 3..H-4) in the Pacific band
    land = lambda x: sum(1 for y in range(3, H - 3) if ter[y][x] not in ('o',) and ter[y][x] != 'i')
    cols = [(land(x), x) for x in range(W)]
    pac = [c for c in cols if int(W * 0.55) <= c[1] <= int(W * 0.9)]
    seam = min(pac)[1]
    shift = W - seam  # new x = (x + shift) % W   -> seam column becomes column 0
    def nx(x): return (x + shift) % W
    T = [['o'] * W for _ in range(H)]; river = [[0] * W for _ in range(H)]; sp = {}
    for y in range(H):
        for x in range(W):
            T[y][nx(x)] = ter[y][x]
            if y in (0, H - 1): continue
            ex = extras(x, y)
            if 'River' in ex and ter[y][x] != 'o': river[y][nx(x)] = 1
            for e in ex:
                if e in EXTRA2OURS: sp['%d,%d' % (nx(x), y)] = EXTRA2OURS[e]
    # start positions
    sp_txt = txt[txt.index('startpos={'):]
    sp_txt = sp_txt[:sp_txt.index('}')]
    starts = {}
    lines = [(int(m.group(1)), int(m.group(2)), m.group(3).split('#')) for m in re.finditer(r'^(\d+),(\d+),\w+,"([^"]*)"', sp_txt, re.M)]
    for civ, keys in NATIONS.items():
        for k in keys:
            hit = [l for l in lines if k in l[2]]
            if hit: starts[civ] = [nx(hit[0][0]), hit[0][1]]; break
    if 'Babylonians' not in starts and 'Persians' in starts:
        px, py = starts['Persians']; starts['Babylonians'] = [(px - 4) % W, py + 1]
    def good(x, y): return 0 <= x < W and 0 <= y < H and T[y][x] in 'gpd' 
    for civ, (x, y) in list(starts.items()):
        if not good(x, y):
            best = None
            for r in range(1, 5):
                for dy in range(-r, r + 1):
                    for dx in range(-r, r + 1):
                        if good(x + dx, y + dy) and best is None: best = [x + dx, y + dy]
                if best: break
            if best: starts[civ] = best
    print({k: v + [T[v[1]][v[0]]] for k, v in starts.items()})
    out[name] = {'w': W, 'h': H, 'rows': [''.join(r) for r in T], 'river': ''.join(''.join(str(v) for v in r) for r in river), 'sp': sp, 'starts': starts, 'seam': seam}
    print(name, W, H, 'seam col', seam, 'land', land(seam), 'starts', len(starts), 'missing', [c for c in NATIONS if c not in starts], 'resources', len(sp), 'river tiles', sum(map(sum, river)))
    for r in T[::max(1, H // 24)]: print(''.join(r).replace('o', '.'))
js = '/* Earth maps from the Freeciv scenarios earth-small and earth-large (GPL v2+).\n   Map: Daniel Gudlat, Daniel Markstedt. Start positions: Jason Dorje Short, Mateusz Stefek, Mathieu Roy, David Fernandez, Rhue.\n   Terrain codes: o ocean, g grassland, p plains, d desert, t tundra, f forest, h hills, m mountains, j jungle, s swamp, i glacier. */\nvar EARTH = ' + json.dumps(out, separators=(',', ':')) + ';\n'
open(OUT, 'w').write(js)
print('bytes', len(js))
