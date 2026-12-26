# Az illesztett fotókamerák átadása a képernyőkép-készítőnek: out/fulke/cams.json  (Blender Pythonnal, a két illesztés után)
import sys, os, json; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np, fit2023 as F
O = '/Users/mac/Desktop/hev/out/fulke/'; r = {}
for n, f, h in (('p23', 'fit2023b.npy', 960), ('p11', 'fit2011.npy', 2189)):
    p = np.load(O+f); R = F.rot(*p[3:6]); r[n] = dict(pos=[p[0], p[1]-.014, p[2]], rot=R.tolist(), fov=float(np.degrees(2*np.arctan(h/2/p[6]))))
json.dump(r, open(O+'cams.json', 'w'))
