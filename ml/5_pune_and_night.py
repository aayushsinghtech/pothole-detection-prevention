# Adds Pune phone photos (QR4Change) and night photos (Bengkulu) to the training mix.
# Expects ./pune (QR4Change photos) and ./night (a clone of the Bengkulu repository).
import collections, csv, glob, json, os
from PIL import Image
HELD_OUT = {'HOLE_012', 'HOLE_013', 'HOLE_016', 'HOLE_018', 'none'}
def put(src, boxes, split, name, copies):
    for k in ('images', 'labels'): os.makedirs(f'set/{k}/{split}', exist_ok=True)
    im = Image.open(src).convert('RGB'); im.thumbnail((960, 960))
    for r in range(copies):
        im.save(f'set/images/{split}/{name}_{r}.jpg', quality=92)
        open(f'set/labels/{split}/{name}_{r}.txt', 'w').write('\n'.join('0 %.4f %.4f %.4f %.4f' % ((a + c) / 2, (b + d) / 2, c - a, d - b) for a, b, c, d in boxes))
for i, r in enumerate(json.load(open('pune_labels.json'))):
    test = r['split'] == 'test'; put('pune/' + r['photo'], r['boxes'], 'pune_test' if test else 'pune_train', f'p{i}', 1 if test else 4)
# Photos of the same hole stay together, so no hole is in both halves.
group = {}
def root(x):
    group.setdefault(x, x)
    while group[x] != x: x = group[x]
    return x
for r in csv.DictReader(open('night/validation_gt.csv')): group[root('i' + r['real_image'])] = root(r['pothole_id'])
for p in sorted(glob.glob('night/images/*')):
    n = os.path.basename(p); b = os.path.splitext(n)[0]; g = root('i' + n) if 'i' + n in group else 'none'; test = g in HELD_OUT; boxes = []
    for q in open(f'night/labels/{b}.txt'):
        if q.strip(): _, x, y, w, h = map(float, q.split()[:5]); boxes.append([x - w / 2, y - h / 2, x + w / 2, y + h / 2])
    put(p, boxes, 'night_test' if test else 'night_train', b.replace('.', '_'), 1 if test else 4)
