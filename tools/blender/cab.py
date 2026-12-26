# Az MXA vezetőfülkéje. Futtatás (Mac terminál, projektgyökér):
#   node tools/cab/atlas.mjs && /opt/homebrew/bin/blender -b -P tools/blender/cab.py [-- --nobake | --samples 128]
# Kimenet: public/models/cab.json (csontok, állások, műszerek, meta), public/models/cab.bin (csúcsok), public/tex/cab/light.webp (fénytérkép).
# A méretek forrása: tools/cab/fit2023.py és fit2011.py (kamera-visszafejtés a két fotóról), a homlok: src/vehicle/dims.ts.
import bpy, sys, os, json, subprocess, math
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.abspath(HERE + '/../..'); sys.path.insert(0, HERE)
import importlib, cab_lib; importlib.reload(cab_lib)
from cab_lib import *
import cab_out
ARGS = sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
D = json.loads(subprocess.check_output(['node', '--input-type=module', '-e', f"import('{ROOT}/src/vehicle/dims.ts').then(d=>console.log(JSON.stringify(d)))"]))
CAB, FR, MXA = D['CAB'], D['FRONT'], D['MXA']; AT = json.load(open(ROOT + '/tools/cab/atlas.json')); C = {k: v['uv'] for k, v in AT['cells'].items()}; CW = {k: (v['w']/1000, v['h']/1000) for k, v in AT['cells'].items()}

# ---- fő méretek
SHEET = 0.045
def zout(y): return CAB['frontZ'] + FR['rake']*max(0, y-FR['rakeY0'])        # homlok külső síkja
def zin(y): return zout(y) + SHEET
RAKE = math.degrees(math.atan(FR['rake']))
YD = 1.710                       # pult síkja
LX0, LX1, LZ1 = -1.30, -0.575, -8.222       # bal pultrész
MX1, MZ1, SZ = -0.290, -8.170, -8.620       # középső rész jobb széle, eleje; a döntött lapok hátsó töréséle
RX1, RZ1 = 0.283, -8.326                    # jobb pultrész
SL = 0.2692
WX, CEIL, FLOOR = 1.30, 2.90, MXA['floor']; REAR, PAN = CAB['rearZ'], -7.65
SW = dict(z0=-8.64, z1=-7.94, y0=1.73, y1=2.70)   # oldalablak (a koordinátor által közölt külső méret)
def P(z): return YD - SL*(z - SZ)
TILT = math.degrees(math.atan(SL))
def lid(x, z, h=0): return T(x, P(z), z) @ R(TILT, 'X') @ T(0, h, 0)

s = lambda r, g, b: (r/255, g/255, b/255)
# név: (szín sRGB, érdesség, fémesség, fajta)  fajta: 0 sima/atlasz, 1 festett lemez (kopás), 2 bőr/gumi, 3 lámpa, 4 műszerlap/mutató
MATS = {
 'blue': (s(14, 122, 214), .36, 0, 1), 'blue2': (s(12, 96, 186), .42, 0, 1), 'bluedk': (s(22, 72, 130), .45, 0, 1), 'greyblue': (s(96, 122, 146), .5, 0, 1), 'grey': (s(150, 158, 164), .5, 0, 1),
 'ceil': (s(196, 200, 196), .6, 0, 1), 'black': (s(30, 30, 31), .45, 0, 0), 'blackgl': (s(16, 16, 17), .22, 0, 0), 'rubber': (s(20, 20, 20), .8, 0, 2), 'leather': (s(42, 42, 46), .58, 0, 2), 'foam': (s(176, 84, 24), .9, 0, 2),
 'floor': (s(26, 27, 28), .85, 0, 2), 'ivory': (s(226, 216, 190), .28, 0, 0), 'ivoryw': (s(206, 203, 188), .42, 0, 1), 'steel': (s(168, 168, 165), .35, 1, 0), 'chrome': (s(205, 206, 208), .16, 1, 0), 'alu': (s(150, 151, 150), .42, 1, 0), 'brass': (s(150, 132, 82), .4, 1, 0),
 'castiron': (s(74, 72, 68), .50, .08, 1), 'greypipe': (s(126, 128, 124), .48, 0, 1), 'red': (s(188, 24, 14), .38, 0, 1), 'redbtn': (s(222, 62, 34), .35, 0, 0), 'wood': (s(178, 134, 78), .6, 0, 0), 'woodd': (s(120, 78, 40), .65, 0, 0), 'maroon': (s(66, 20, 16), .45, 0, 0), 'wear': (s(168, 142, 108), .88, 0, 2),
 'atlas': (s(255, 255, 255), .5, 0, 0), 'atlasm': (s(255, 255, 255), .42, .55, 0), 'dial': (s(255, 255, 255), .55, 0, 4), 'needle': (s(236, 96, 30), .5, 0, 4), 'needlew': (s(240, 238, 225), .5, 0, 4), 'blind': (s(44, 48, 74), .5, 0, 2), 'white': (s(222, 222, 216), .5, 0, 0), 'lampbody': (s(210, 212, 205), .4, 0, 0), 'boxgrey': (s(104, 106, 104), .5, .3, 0), 'darkin': (s(14, 17, 22), .85, 0, 0), 'cord': (s(10, 10, 10), .5, 0, 0), 'green': (s(70, 104, 74), .5, 0, 1),
}
B = Builder(MATS, C); A = B.add
KNOBX = []

# ---- apró, ismétlődő elemek ----
def screw(m, r=.0042, mat='steel', ang=None):
    a = (hash((round(m[0][3], 3), round(m[2][3], 3))) % 180) if ang is None else ang
    B.push(m @ R(a, 'Y')); A(lathe([(r, 0), (r*.95, r*.35), (r*.55, r*.62), (0, r*.7)], 10, cap0=False), mat); A(box(r*1.75, r*.12, r*.28, c=(0, r*.7, 0)), 'black'); B.pop()
def label(cell, m, scr=True, th=.0014, mat='atlas', scale=1.0):
    w, h = CW[cell]; w *= scale; h *= scale; B.push(m); A(box(w, th, h, c=(0, th/2, 0)), 'boxgrey'); A(card(w, h, C[cell], th+.0002), mat)
    if scr:
        for sx in (-1, 1): screw(T(sx*(w/2-.0042), th, 0), .0026)
    B.pop()
def kk(cell, m, ctl=None, vals=None, size=.058, big=1.0, rest=0):
    """Ganz KK forgókapcsoló: lap + fekete kar. vals: elfordulás (fok, + = balra) állásonként"""
    B.push(m); A(box(size, .009, size, .0014, 1, c=(0, .0045, 0)), 'black'); A(card(size-.0016, size-.0016, C[cell], .0092), 'atlas'); k = big
    if ctl: B.begin('ctl_'+ctl, T(0, .009, 0), type='rot', axis=[0, 1, 0], vals=vals)
    else: B.push(T(0, .009, 0) @ R(rest, 'Y'))
    A(lathe([(.0165*k, 0), (.0165*k, .008), (.0145*k, .0115), (.012*k, .012)], 24, cap0=False), 'black')
    w = .0065*k; A(prism([(-w, .011*k), (-w*1.25, 0), (-w*.95, -.031*k), (w*.95, -.031*k), (w*1.25, 0), (w, .011*k)], .0245*k, .003, 2, taper=.12), 'black', T(0, .004, 0))
    A(box(.0014, .0006, .013*k, c=(0, .0287*k, -.021*k)), 'white'); screw(T(0, .0278*k, .002), .0026, 'steel')
    if ctl: B.end()
    else: B.pop()
    B.pop()
def paddle(k=1.0):
    A(box(.0145, .042, .0095, .0014, 1, c=(0, .017, 0)), 'black', color=s(52, 51, 48)); A(box(.0125, .0016, .0078, c=(0, .0382, 0)), 'boxgrey')
def toggle(cell, m, ctl=None, vals=(15, -15), rest=15, lamp=None, lampcol=None, flat=False):
    w, h = CW[cell]; B.push(m); A(box(w, .0016, h, .0004, 1, c=(0, .0008, 0)), 'brass' if not flat else 'boxgrey'); A(card(w-.0004, h-.0004, C[cell], .0018), 'atlasm')
    for z in (-h*.38, h*.40): screw(T(-.001 if z < 0 else .001, .0016, z), .0038, 'steel')
    if ctl: B.begin('ctl_'+ctl, T(0, .0015, 0), type='rot', axis=[1, 0, 0], vals=list(vals))
    else: B.push(T(0, .0015, 0) @ R(rest, 'X'))
    paddle()
    if ctl: B.end()
    else: B.pop()
    if lamp is not None: led(T(-w*.33, .0016, -h*.38), lamp, lampcol)
    B.pop()
def led(m, idx, col): B.push(m); A(lathe([(.0045, 0), (.0045, .0022), (.0036, .0028)], 12, cap0=False), 'steel'); A(dome(.0034, .003, 10, 3, .0024), 'white', lamp=idx, color=s(*col), kind=3); B.pop()
LAMPS = {}
def lamp(m, name, col, r=.0125):
    idx = LAMPS.setdefault(name, len(LAMPS)); B.push(m); A(lathe([(r*1.36, 0), (r*1.36, .003), (r*1.2, .0065), (r*1.04, .007)], 20, cap0=False), 'black')
    A(lathe([(r, .004), (r*.97, .010), (r*.8, .0165), (r*.45, .0205), (0, .0215)], 18, cap0=False), 'white', lamp=idx, color=s(*col), kind=3); B.pop()
def slotscrew(x, z): screw(T(x, YD, z), .0065, 'steel')
def gauge(m, cell, bone, name=None, plate_mat='brass', w=.074, h=.136, hh=.017):
    """álló skálás műszer; a mutató a lap mentén csúszik (0 → +0,046 … −0,046 m)"""
    B.push(m); o = rrect(w, h, .007, 3); i = rrect(w-.018, h-.018, .003, 3); i0 = rrect(w-.019, h-.019, .003, 3); L = lambda q, y: [(a, y, -b) for a, b in q]
    A(ringface(L(o, 0), L(o, hh*.75)), 'blackgl'); o2 = rrect(w-.006, h-.006, .006, 3); A(ringface(L(o, hh*.75), L(o2, hh)), 'blackgl'); A(ringface(L(o2, hh), L(i, hh*.86)), 'blackgl', wear=.0); A(ringface(L(i, hh*.86), L(i0, .0032)), 'black')
    A(card(.054, .116, C[cell], .0032), 'dial'); GLASS.append((B.M.copy(), i, hh*.80))
    B.begin(bone, T(0, .0034, .046), type='slide'); A(box(.017, .0016, .0022, c=(.0105, .003, 0)), 'needle', color=s(236, 96, 30)); A(box(.004, .0016, .0055, c=(.0185, .003, 0)), 'needle'); B.end()
    if name: label(name, T(0, 0, h/2+.0135), plate_mat and True)
    B.pop()
GLASS = []; DISP = []; MIRR = []

# ================= BAL PULTRÉSZ =================
def left_desk():
    B.group = 'desk'
    A(prism([(LX0, -8.905+.06), (LX1, -8.905+.06), (LX1, LZ1), (LX0, LZ1)], .05, .004, 2), 'blue', T(0, YD-.05, 0))
    # a bal lap elülső (szélvédő menti) sávja: fuga és csavarok
    A(box(LX1-LX0, .0005, .0016, c=((LX0+LX1)/2, YD, -8.700)), 'darkin')
    for x in (-1.22, -1.02, -.84, -.66): screw(T(x, YD, -8.735), .0062, 'steel')
    for x in (-1.09, -.80): screw(T(x, YD, -8.80), .0048, 'steel')
    # homloklemez és lábtér
    A(box(LX1-LX0, .085, .012, .003, 1, c=((LX0+LX1)/2, YD-.052, LZ1-.004)), 'blue2'); A(box(LX1-LX0-.02, .012, .004, c=((LX0+LX1)/2, YD-.098, LZ1+.001)), 'blue')
    B.group = 'under'; A(box(LX1-LX0, YD-.09-FLOOR, .02, c=((LX0+LX1)/2, (YD-.09+FLOOR)/2, LZ1-.03)), 'blue2'); A(box(.02, YD-.05-FLOOR, LZ1-.03+8.83, c=(LX1-.01, (YD-.05+FLOOR)/2, (LZ1-.03-8.83)/2)), 'bluedk')
    for x in (-1.1, -.8): A(box(.0016, YD-.12-FLOOR, .001, c=(x, (YD-.12+FLOOR)/2, LZ1-.0195)), 'darkin')
    B.group = 'instr'; Y = lambda x, z: T(x, YD, z)
    # KK-kapcsolók a fotó szerinti helyükön
    kk('kk01', Y(-1.115, -8.592), 'hangos', [0, -90]); label('t_hangos', Y(-1.115, -8.549))
    kk('kk01', Y(-1.115, -8.472), None, rest=-90); label('t_feszrele', Y(-1.115, -8.429))
    kk('kk01', Y(-1.040, -8.592), 'ablaktorlo', [0, -90]); label('t_torlo', Y(-1.040, -8.549))
    kk('kk01', Y(-1.040, -8.472), None, rest=0); label('t_leptet', Y(-1.040, -8.429))
    kk('kk0102', Y(-1.037, -8.349), 'kompresszor', [0, -90, 90]); label('t_komp2', Y(-1.037, -8.308))
    kk('kk01', Y(-.958, -8.349), None, rest=0); label('t_komp', Y(-.958, -8.309))
    kk('kk0123', Y(-.963, -8.471), None, rest=0); label('t_futes2', Y(-.963, -8.429))
    kk('kk0123', Y(-.886, -8.471), 'futes', [0, -90, -180, -270]); label('t_futes', Y(-.886, -8.429))
    kk('kkbig', Y(-.909, -8.595), None, size=.080, big=1.35, rest=-128); label('t_ures', Y(-.909, -8.542), scale=.8)
    # síp (kürt): elefántcsont gomb
    B.push(Y(-1.119, -8.350)); A(lathe([(.017, 0), (.017, .003), (.012, .005)], 20, cap0=False), 'darkin'); B.begin('ctl_kurt', T(0, 0, 0), type='rot', axis=[1, 0, 0], vals=[4, 20])
    A(cyl(.0075, .036, 14), 'steel'); A(lathe([(.009, .030), (.0145, .033), (.0185, .046), (.0195, .060), (.0165, .074), (.0105, .082), (0, .0845)], 22), 'ivory'); B.end(); B.pop(); label('t_sip', Y(-1.112, -8.303))
    A(lathe([(.016, 0), (.016, .004), (.0135, .0062), (0, .0066)], 20, cap0=False), 'ivoryw', Y(-1.175, -8.237))
    # ajtózárás: piros nyomógomb (a fotón piros gomb, a felirata nem olvasható)
    B.push(Y(-.812, -8.430)); A(lathe([(.0175, 0), (.0175, .010), (.0145, .0125), (.013, .0125)], 24, cap0=False), 'chrome'); B.begin('ctl_ajto_zar', T(0, .006, 0), type='slide', axis=[0, -1, 0], vals=[0, .0035]); A(lathe([(.0125, 0), (.0125, .0085), (.0112, .0098), (0, .0102)], 20, cap0=False), 'redbtn'); B.end(); B.pop(); label('t_ajtozar', Y(-.812, -8.398), scale=.85)
    # hat billenőkapcsoló
    six = [('l1', 'utasterfeny', None), ('l2', 'fulkefeny', None), ('l3', 'muszerfeny', None), ('l4', 'aramszedo', None), ('l5', 'foaramkor', None), ('l6', 'rogzitofek', None)]
    for i, (c, ctl, _) in enumerate(six): toggle(c, Y(-.853+i*.0462, -8.329), ctl, (15, -15))
    lamp(Y(-.900, -8.375) @ T(0, 0, 0), 'kompresszor', (235, 235, 225), .006)
    # három döntött műszer közös kék dobozban: a magas oldal a kocsi bal fala felé, felirat a vezető felől olvasható
    B.push(T(-.690, YD, -8.540)); hh = [(-.052, .046), (.075, .009)]
    v = [(-.052, 0, -.124), (.080, 0, -.124), (.080, .010, -.124), (-.052, .046, -.124), (-.052, 0, .124), (.080, 0, .124), (.080, .010, .124), (-.052, .046, .124)]
    A(Prim(v, [(0, 3, 2, 1), (4, 5, 6, 7), (0, 4, 7, 3), (1, 2, 6, 5), (3, 7, 6, 2)]), 'blue')
    al = math.degrees(math.atan(.036/.132)); top = T(.014, .0285, 0) @ R(-al, 'Z') @ R(90, 'Y')
    for i, (c, b) in enumerate([('d_faram', 'n_faram'), ('d_fok', 'n_fok'), ('d_aram', 'n_aram2')]): gauge(top @ T((1-i)*.0805, 0, .004), c, b, None, hh=.013, h=.128)
    for i, c in enumerate(['n_faram', 'n_fok', 'n_aram']): label(c, T(-.0525, .024, (i-1)*.0805) @ R(90, 'Z') @ R(90, 'Y') @ T(0, 0, 0), scale=.95)
    B.pop()

# ================= KÖZÉPSŐ ÉS JOBB PULTRÉSZ =================
def lidplate(x0, x1, zf, mat='blue'):
    y0, y1 = P(zf), P(SZ); th = .004; v = [(x0, y1, SZ), (x1, y1, SZ), (x1, y0, zf), (x0, y0, zf)]
    A(prism([(x0, -(zf-SZ)/math.cos(math.radians(TILT))), (x1, -(zf-SZ)/math.cos(math.radians(TILT))), (x1, 0), (x0, 0)], .02, .0035, 2), mat, T(0, y0, zf) @ R(TILT, 'X') @ T(0, -.02, 0))
def centre():
    B.group = 'desk'
    A(prism([(LX1, -8.905+.06), (RX1+.01, -8.905+.06), (RX1+.01, SZ), (LX1, SZ)], .03, 0), 'blue', T(0, YD-.03, 0))      # szélvédő menti vízszintes sáv
    A(box(.0014, .0004, .24, c=(MX1, YD+.0002, SZ-.12)), 'darkin')
    lidplate(LX1+.001, MX1-.001, MZ1); lidplate(MX1+.001, RX1, RZ1)
    fas = lambda x0, x1, zf, h: (A(box(x1-x0, h, .012, .003, 1, c=((x0+x1)/2, P(zf)-h/2-.004, zf-.007)), 'blue2'), A(box(x1-x0-.05, .006, .005, .002, 1, c=((x0+x1)/2, P(zf)-.038, zf+.0005)), 'blue2'))
    fas(LX1+.001, MX1-.001, MZ1, .085); fas(MX1+.001, RX1, RZ1, .090)
    B.group = 'under'
    A(box(.012, .62, .45, c=(MX1-.008, 1.24, -8.40)), 'blue2'); A(box(.016, .11, .30, .002, 1, c=(RX1-.008, 1.625, -8.478)), 'blue2')   # a térdtér oldallemeze
    A(box(.24, .55, .016, c=(-.435, 1.22, MZ1-.03)), 'blue2')
    B.group = 'desk'
    for x, z in ((-.545, -8.585), (-.545, -8.20), (-.312, -8.60), (-.355, -8.250)): screw(lid(x, z), .0058, 'steel')
    for x in (-.25, .02, .24): screw(T(x, YD, -8.80), .0050, 'steel')
    A(prism(rrect(.085, .016, .0075, 5), .0006), 'darkin', T(-.232, YD+.0002, -8.745))                                     # szellőzőrés
    B.group = 'instr'
    # --- villamos fékkar
    B.push(lid(-.409, -8.575)); A(disc(.060, C['fek'], .0012, 40, .040, 112, 212), 'atlas')
    A(lathe([(.031, 0), (.031, .003), (.028, .0045)], 28, cap0=False), 'brass'); 
    for a in (30, 150, 270): screw(R(a, 'Y') @ T(.0265, .0040, 0), .0032)
    B.begin('ctl_villamosfek', R(-TILT, 'X') @ T(0, .004, 0), type='rot', axis=[0, 1, 0], vals=[a-150 for a in AT['fek']])
    A(prism([(-.028, -.017), (.026, -.021), (.034, 0), (.026, .021), (-.028, .017)], .052, .006, 3, taper=.10), 'ivoryw')
    arm = bez([(.012, .040, 0), (.045, .050, 0), (.080, .074, 0), (.120, .094, 0), (.165, .103, 0), (.205, .103, 0)], 6); n = len(arm)
    A(tube([(0, .042, 0)] + arm + [(.212, .1025, 0)], [.020] + [.0185 - .0035*math.sin(math.pi*min(1, i/n*1.1)) for i in range(n)] + [.008], 14), 'ivoryw', T(0, 0, 0))
    A(tube([(.095, .064, 0), (.14, .080, 0), (.196, .0835, 0)], [.004, .006, .004], 8), 'steel'); A(lathe([(.0001, 0), (.004, 0), (.004, .036), (0, .036)], 10), 'black', T(.050, .052, .018) @ R(90, 'X'))
    A(box(.018, .002, .003, c=(-.036, .003, 0)), 'white'); B.end(); B.pop()
    label('adattabla', lid(-.424, -8.606) @ R(0, 'Y') @ T(-.085, 0, .012), False, scale=.85)
    # --- kis KK (díszlet) a középső lapon
    kk('kk01', lid(-.505, -8.500), None, size=.046, big=.85, rest=-90)
    # --- villa + menetgomb egy tengelyen
    B.push(lid(-.405, -8.385)); A(disc(.0745, C['villa'], .0016, 48, .034, -76, 82), 'atlasm'); A(lathe([(.0745, 0), (.0745, .0015)], 48, cap0=False, cap1=False, a0=-76, a1=82), 'brass')
    A(lathe([(.050, 0), (.050, .009), (.046, .0125), (.034, .013)], 40, cap0=False), 'blue')
    B.begin('ctl_villa', T(0, .012, 0), type='rot', axis=[0, 1, 0], vals=AT['villa'])
    A(lathe([(.033, 0), (.033, .006), (.027, .012), (.024, .022), (.026, .030), (.0235, .035), (.016, .036)], 32, cap0=False), 'castiron')
    A(prism([(0, -.009), (.050, -.006), (.057, 0), (.050, .006), (0, .009)], .009, .002, 2), 'black', T(.010, .001, 0)); A(box(.020, .0006, .0022, c=(.052, .0104, 0)), 'white'); B.end()
    B.begin('ctl_menetgomb', T(0, .048, 0), type='slide', axis=[0, -1, 0], vals=[0, .008, .017]); A(cyl(.0125, .030, 18, c=(0, -.012, 0)), 'steel')
    A(lathe([(.012, .014), (.024, .0155), (.0315, .021), (.0335, .028), (.030, .036), (.020, .0425), (.009, .045), (0, .0455)], 34), 'ivory'); B.end(); B.pop()
    # --- zárbetét és csavar
    B.push(lid(-.365, -8.287)); A(lathe([(.021, 0), (.021, .003), (.0185, .0042), (.010, .0042)], 28, cap0=False), 'brass'); A(disc(.0095, C['white'], .0044, 16), 'black'); A(box(.0022, .0012, .012, c=(0, .0045, 0)), 'steel'); B.pop()
    # --- lámpasor a kék ellenző alatt
    B.group = 'desk'; HX0, HX1 = -.172, .240; prof = [(-.085, 0), (-.085, .066), (-.016, .078), (-.012, .074), (-.012, .056), (-.040, .050), (-.044, 0)]   # (z, y)
    B.push(T((HX0+HX1)/2, YD, SZ-.002)); w = HX1-HX0; n = len(prof); v = [(sx*w/2, y, z) for sx in (-1, 1) for z, y in prof]
    A(Prim(v, [tuple(range(n))[::-1], tuple(range(n, 2*n))] + [(i, (i+1) % n, n+(i+1) % n, n+i) for i in range(n)]), 'blue', wear=.35)
    A(box(w-.012, .046, .0012, c=(0, .025, -.0432)), 'black'); B.group = 'instr'
    label('szalag', T(-.055, .066, -.0118) @ R(90, 'X'), False, .0004)
    for i in range(7): label('n_ures', T(-.176+i*.0545+.012, .0405, -.0424) @ R(78, 'X'), False, scale=.98)
    B.pop()
    hood = [('fordulatszam', (236, 236, 224)), ('ajto_nyitva_bal', (232, 128, 18)), ('ajto_nyitva_jobb', (240, 206, 140)), ('ajto_zarva', (34, 122, 140)), ('villamosfek', (232, 128, 18)), ('legfek', (186, 22, 34)), ('rogzitofek', (40, 126, 150))]
    for i, (n, c) in enumerate(hood): lamp(T(-.130+i*.0545, YD-.003, SZ-.022) @ R(18, 'X'), n, c)
    lamp(lid(-.177, -8.598), 'nincs_feszultseg', (238, 238, 230), .0145)
    # --- digitális kijelző (sebesség), bal szélen
    B.push(lid(-.208, -8.530)); A(box(.075, .017, .132, .004, 2, c=(0, .0085, 0)), 'black'); A(box(.069, .002, .126, .0008, 1, c=(0, .0175, 0)), 'boxgrey', color=s(136, 142, 134)); A(box(.056, .0012, .066, .0004, 1, c=(0, .0188, -.018)), 'black')
    DISP.append((B.M.copy(), .052, .060, .0196, (0, 0, -.018), [0, 0, .40625, 1])); label('n_seb', T(0, 0, .0795)); B.pop()
    for x, z in ((-.2, -8.0),): pass
    # --- négy álló műszer
    gx = [-.046+i*.0832 for i in range(4)]
    for x, c, b, nm in zip(gx, ['d_aram', 'd_fesz', 'd_fotart', 'd_fovez'], ['n_aram', 'n_fesz', 'n_fotart', 'n_fovez'], ['n_aram', 'n_fesz', 'n_fotart', 'n_fovez']): gauge(lid(x, -8.527), c, b, nm)
    led(lid(gx[0]-.030, -8.440), LAMPS.setdefault('tulaaram', len(LAMPS)), (220, 30, 24)); led(lid(gx[1]-.030, -8.440), LAMPS.setdefault('perdules', len(LAMPS)), (236, 140, 20))
    # --- mikrofon hattyúnyakon
    B.push(lid(-.128, -8.528)); A(lathe([(.0355, 0), (.0355, .004), (.033, .006), (.018, .007)], 32, cap0=False), 'boxgrey')
    for a in (30, 150, 270): screw(R(a, 'Y') @ T(.0275, .006, 0), .0032)
    A(lathe([(.019, .006), (.016, .022), (.0095, .034), (.0085, .036)], 22, cap0=False), 'rubber'); B.pop()
    M0 = lid(-.128, -8.528) @ Vector((0, .030, 0)); g = bez([tuple(M0), (M0[0]+.002, M0[1]+.055, M0[2]-.004), (M0[0]-.020, M0[1]+.115, M0[2]-.006), (M0[0]-.042, M0[1]+.158, M0[2]+.002)], 40)
    rr = [.0078 + (.0009 if i % 2 else -.0009) for i in range(len(g))]; A(tube(g, rr, 10), 'black')
    dv = (Vector(g[-1])-Vector(g[-4])).normalized(); q = Vector((0, 1, 0)).rotation_difference(dv).to_matrix().to_4x4(); B.push(T(*g[-1]) @ q)
    A(lathe([(.0085, 0), (.0135, .004), (.0135, .048), (.0100, .056)], 20), 'black'); A(lathe([(.0095, .054), (.0150, .066), (.0165, .070), (.0165, .0735), (.0155, .074), (.0165, .0748), (.0165, .080), (.0155, .0806), (.0165, .0814), (.0165, .088), (.0140, .0915), (0, .0925)], 24), 'chrome'); B.pop()
    # --- két nyomógomb és a piros kezelő
    B.push(lid(-.128, -8.462)); A(lathe([(.0165, 0), (.0165, .009), (.0145, .011), (.0115, .011)], 24, cap0=False), 'black'); B.begin('ctl_csengo', T(0, .007, 0), type='slide', axis=[0, -1, 0], vals=[0, .0035]); A(lathe([(.011, 0), (.011, .006), (.009, .0078), (0, .0084)], 20, cap0=False), 'white'); B.end(); B.pop()
    B.push(lid(-.180, -8.440) @ T(-.032, 0, .012)); B.pop()
    B.push(lid(.020, -8.436)); A(box(.044, .012, .016, .0016, 1, c=(0, .006, 0)), 'black'); [screw(T(sx*.017, .012, 0), .003) for sx in (-1, 1)]
    B.begin('ctl_eberseg', T(.004, .010, 0), type='rot', axis=[1, 0, 0], vals=[-14, 18]); A(lathe([(.007, 0), (.007, .004), (.005, .006)], 16, cap0=False), 'red'); A(tube([(0, .002, 0), (0, .020, .012), (0, .030, .034)], [.0028, .0024, .0030], 8), 'white'); B.end(); B.pop()
    # --- tíz billenőkapcsoló
    ten = [('s1', 'zarofeny'), ('s2', None), ('s3', 'szellozo'), ('s4', None), ('s5', None), ('s6', 'ajto_bal'), ('s7', 'ajto_jobb'), ('s8', None), ('s9', 'fenyszoro'), ('s10', None)]
    for i, (c, ctl) in enumerate(ten):
        toggle(c, lid(-.2205+i*.0472, -8.376), ctl, (15, 0, -15) if ctl == 'fenyszoro' else (15, -15), rest=-15 if c == 's2' else 15, lamp=LAMPS.setdefault('fenyszoro', len(LAMPS)) if c == 's9' else None, lampcol=(60, 120, 230))
    for x in (-.2675, .262):
        A(lathe([(.0085, 0), (.0085, .010), (.0125, .0115), (.0125, .0165), (.0105, .0185), (0, .019)], 22, cap0=False), 'alu', lid(x, -8.342))
    # homokoló: fekete gomb a fedél jobb szélén
    B.push(lid(.262, -8.440)); A(lathe([(.014, 0), (.014, .008), (.0125, .0095), (.010, .0095)], 22, cap0=False), 'chrome'); B.begin('ctl_homokolo', T(0, .005, 0), type='slide', axis=[0, -1, 0], vals=[0, .0035]); A(lathe([(.0095, 0), (.0095, .0075), (.008, .009), (0, .0092)], 18, cap0=False), 'black'); B.end(); B.pop()

# ================= JOBB POLC, KNORR, RÁDIÓ, MANOMÉTER =================
def right_side():
    B.group = 'desk'; zf = -8.905+.06
    A(prism([(.293, zf), (WX, zf), (WX, -8.336), (.628, -8.336), (.612, -8.350), (.602, -8.470), (.575, -8.503), (.293, -8.503)][::-1], .012, .004, 2), 'blue', T(0, YD-.012, 0))
    for a, b in (((.293, -8.503), (.575, -8.503)), ((.575, -8.503), (.602, -8.470)), ((.602, -8.470), (.612, -8.350)), ((.612, -8.350), (.628, -8.336)), ((.628, -8.336), (WX, -8.336))):
        d = math.hypot(b[0]-a[0], b[1]-a[1]); an = math.degrees(math.atan2(-(b[1]-a[1]), b[0]-a[0])); A(box(d+.006, .068, .008, c=(d/2, -.034-.008, -.004)), 'blue', T(a[0], YD, a[1]) @ R(an, 'Y'))
    A(box(WX-.64, .0005, .0014, c=((WX+.64)/2, YD+.0002, -8.372)), 'darkin')
    for x, z in ((.655, -8.36), (.95, -8.36), (1.24, -8.36), (.33, -8.53), (.70, -8.80), (1.2, -8.80)): screw(T(x, YD, z), .005, 'steel')
    B.group = 'under'; A(box(.045, YD-.07-FLOOR, .045, .003, 1, c=(.640, (YD-.07+FLOOR)/2, -8.375)), 'blue2'); A(box(.030, YD-.1-FLOOR, .03, c=(.300, (YD-.1+FLOOR)/2, -8.36)), 'blue2')
    # Knorr-szelep
    B.group = 'instr'; B.push(T(.445, 0, -8.440))
    A(box(.156, .182, .136, .012, 3, c=(.018, 1.618, 0)), 'castiron'); A(box(.164, .156, .022, .010, 2, c=(.026, 1.612, .068)), 'castiron'); A(box(.174, .092, .134, .006, 2, c=(.012, 1.754, -.006)), 'castiron'); A(box(.156, .020, .124, .003, 1, c=(.010, 1.808, -.006)), 'castiron')
    for x, y in ((-.035, 1.668), (.085, 1.668), (-.035, 1.555), (.085, 1.555)): A(lathe([(.0125, 0), (.0125, .011), (.010, .013), (0, .013)], 6, cap0=False), 'steel', T(x, y, .078) @ R(90, 'X')); A(lathe([(.015, 0), (.015, .0045)], 16, cap0=False), 'steel', T(x, y, .076) @ R(90, 'X'))
    A(lathe([(.020, 0), (.020, .017), (.0175, .020), (0, .020)], 6, cap0=False), 'brass', T(-.025, 1.760, .060) @ R(90, 'X')); A(card(.078, .064, C['knorrtabla'], .0), 'atlas', T(.055, 1.758, .0605) @ R(90, 'X'), color=s(168, 160, 142)); A(box(.0014, .066, .056, c=(-.0745, 1.756, -.01)), 'alu')
    A(tube([(-.078, 1.768, .025), (-.082, 1.736, .035), (-.079, 1.67, .045)], [.008, .010, .007], 8), 'greypipe')
    A(lathe([(.062, 1.812), (.062, 1.828), (.054, 1.834), (.054, 1.840), (.050, 1.843)], 36, cap0=False), 'castiron'); A(disc(.050, C['knorr'], 1.8434, 36), 'atlas'); A(box(.066, .048, .052, .004, 1, c=(.064, 1.838, -.040)), 'castiron')
    B.begin('ctl_knorr', T(-.012, 1.845, -.012), type='rot', axis=[0, 1, 0], vals=[140, 155, 170] + [180+6*i for i in range(9)] + [250])
    A(lathe([(.032, 0), (.032, .011), (.024, .015)], 28, cap0=False), 'castiron'); A(lathe([(.0215, .013), (.0215, .028), (.019, .032)], 6, cap0=False), 'steel'); A(lathe([(.0145, .030), (.0145, .042), (.011, .050), (0, .053)], 18, cap0=False), 'chrome')
    A(box(.068, .018, .028, .003, 2, c=(.042, .013, 0)), 'castiron'); A(lathe([(.013, -.013), (.013, .013)], 18), 'steel', T(.058, -.004, 0) @ R(90, 'X')); A(lathe([(.0125, 0), (.0135, .004), (.0128, .009)], 18), 'brass', T(.074, .014, 0) @ R(-90, 'Z'))
    A(lathe([(.0115, .0), (.0135, .018), (.0165, .044), (.0205, .078), (.0215, .100), (.0180, .118), (.009, .128), (0, .1285)], 24), 'blackgl', T(.082, .014, 0) @ R(-90, 'Z')); B.end()
    # szürke karima, csövek
    B.group = 'under'; A(box(.215, .052, .110, .004, 1, c=(.040, 1.500, .0)), 'greypipe'); A(cyl(.030, 1.475-FLOOR, 18, c=(.040, FLOOR, .0)), 'greypipe');
    hexn = lambda p, r=.017, l=.03, d='Y': A(lathe([(r, 0), (r, l)], 6), 'steel', T(*p) @ (R(90, 'X') if d == 'Z' else R(-90, 'Z') if d == 'X' else I4)); hexn((-.105, 1.545, .02), .02, .034, 'X')
    A(tube([(-.09, 1.546, .02), (-.16, 1.548, .015), (-.18, 1.53, -.02), (-.18, 1.30, -.08)], .008, 8), 'greypipe')
    A(tube(bez([(-.055, 1.49, .02), (-.055, 1.38, .02), (-.075, 1.32, .01), (-.13, 1.31, 0), (-.15, 1.36, -.03), (-.15, 1.5, -.06)], 5), .012, 8), 'greypipe'); A(tube(bez([(-.11, 1.27, -.02), (-.11, 1.06, .01), (-.09, 1.00, .02), (.02, .995, .03), (.13, 1.01, .03)], 5), .014, 8), 'greypipe')
    hexn((.02, .995, .03), .019, .022, 'X'); hexn((.075, 1.003, .03), .021, .028, 'X'); A(tube([(.17, 1.02, .03), (.26, 1.03, .03), (.30, 1.01, .03), (.31, .97, .03), (.31, FLOOR, .03)], .013, 8), 'greypipe')
    B.push(T(.14, 1.03, .035) @ R(12, 'Y')); A(box(.062, .070, .060, .010, 2, c=(0, 0, 0)), 'red'); A(box(.074, .028, .080, .009, 2, c=(.005, .100, .012)), 'red'); A(box(.020, .10, .018, .005, 2, c=(-.022, .055, .008)), 'red'); A(box(.018, .13, .020, .006, 2, c=(.040, .040, .045)), 'red'); A(cyl(.018, .02, 12, c=(0, .113, .01)), 'black'); B.pop()
    B.pop()
    for x in (.72, .86, 1.02): A(tube(bez([(x, FLOOR, -8.62), (x, 1.1, -8.62), (x+.04, 1.3, -8.66), (x+.02, 1.62, -8.75)], 4), .013, 7), 'greypipe')
    A(tube([(.66, 1.17, -8.58), (.95, 1.20, -8.58), (1.29, 1.26, -8.58)], .021, 10), 'greypipe'); A(box(.15, .10, .12, .006, 1, c=(.86, 1.36, -8.60)), 'green'); A(box(.10, .12, .02, c=(1.12, 1.42, -8.70)), 'boxgrey'); A(box(.030, .15, .016, .005, 1, c=(1.10, 1.25, -8.54)), 'red', R(0, 'Y'))
    # rádiódoboz és utastájékoztató
    B.group = 'instr'; B.push(T(.642, YD, -8.456) @ R(-20.6, 'Y')); A(prism([(0, 0), (.238, 0), (.238, -.190), (0, -.190)][::-1], .150, .010, 2), 'boxgrey', T(0, .003, 0)); A(prism(rrect(.238, .152, .014, 4, .119, .076), .004, .001, 1), 'black', T(0, .003, 0) @ R(90, 'X'))
    B.push(T(.112, .100, .004) @ R(90, 'X')); A(box(.152, .012, .050, .003, 2, c=(0, .006, 0)), 'black'); A(card(.150, .048, C['radio'], .0122), 'atlas'); A(cyl(.0075, .013, 16, c=(-.062, .010, -.012), bev=.002), 'black'); A(box(.017, .014, .014, .003, 1, c=(-.064, .017, .008)), 'black'); B.pop()
    A(lathe([(.012, 0), (.012, .003), (.006, .0045), (0, .0045)], 18, cap0=False), 'alu', T(.190, .040, .004) @ R(90, 'X'))
    cb = [(.046, .092, .024), (.040, .05, .035), (.020, -.02, .050), (-.008, -.06, .070)]; A(tube(bez(cb, 6), .0028, 6), 'cord')
    B.push(T(.004, .153, -.008) @ R(5.5, 'Y') @ R(-7, 'X')); A(box(.212, .088, .150, .003, 1, c=(.106, .046, -.075)), 'boxgrey'); B.push(T(.106, .046, .0006) @ R(90, 'X')); A(card(.205, .084, C['pis'], .0004), 'atlasm')
    for x, z, c in ((-.075, -.026, 'black'), (-.075, .009, 'red'), (.075, -.018, 'black')): A(lathe([(.0095, 0), (.0095, .005), (.007, .006)], 18, cap0=False), 'black', T(x, 0, z)); A(lathe([(.0066, 0), (.0066, .0095), (.0055, .011), (0, .011)], 16, cap0=False), 'redbtn' if c == 'red' else 'black', T(x, 0, z))
    for x, z in ((-.030, .020), (.020, .020), (.076, .026)): A(box(.021 if x < .05 else .013, .005, .013 if x < .05 else .022, .0015, 1, c=(x, .0025, z)), 'black'); A(box(.017 if x < .05 else .010, .003, .008 if x < .05 else .014, .001, 1, c=(x, .006, z)), 'blackgl')
    led(T(-.048, .0004, .019), 250, (40, 90, 50)); led(T(.047, .0004, .028), 250, (120, 40, 26))
    DISP.append((B.M.copy(), .078, .022, .0010, (-.0015, 0, -.0170), [.421875, 0, 1, .328125])); B.pop(); A(box(.03, .03, .05, .003, 1, c=(.226, .035, -.10)), 'black'); B.pop(); B.pop()
    # kézibeszélő spirálkábellel az oszlopon
    B.group = 'under'; hel = [(.700+math.cos(t*.9)*.008, 1.60-t*.0016+math.sin(t*.9)*0, -8.334+math.sin(t*.9)*.008) for t in range(0, 190)]; A(tube(hel, .0022, 5), 'cord'); A(box(.052, .085, .034, .010, 2, c=(.725, 1.575, -8.318)), 'black'); A(tube(bez([hel[-1], (.712, 1.27, -8.325), (.735, 1.30, -8.322), (.735, 1.53, -8.318)], 6), .0026, 6), 'cord')
    # manométer
    B.group = 'instr'; B.push(T(1.150, YD, -8.625)); A(box(.07, .006, .045, .002, 1, c=(0, .003, 0)), 'blue'); A(cyl(.009, .04, 14, c=(0, .004, 0)), 'steel'); A(box(.05, .003, .02, c=(-.06, .003, .02)), 'steel')
    B.push(T(0, .098, 0) @ R(-55, 'Y') @ R(80, 'X')); A(lathe([(.056, -.030), (.062, -.026), (.062, .008), (.059, .011), (.0545, .010), (.0535, .002)], 48), 'black'); A(disc(.0540, C['d_mano'], .0024, 48), 'dial'); GLASS.append((B.M.copy(), None, .0085))
    B.begin('n_mano', T(0, .003, 0), type='rot', axis=[0, 1, 0]); A(prism([(-.0016, .012), (-.0007, -.040), (.0007, -.040), (.0016, .012)], .0012), 'black', color=s(12, 12, 12), kind=0); A(cyl(.005, .003, 14), 'black'); B.end(); B.pop(); B.pop()

# ================= HÉJ: homlok, oldalfalak, mennyezet, hátfal =================
def wallpanel(outer, holes, f3):
    """síkbeli lap lyukakkal: outer/holes 2D pontok, f3(u,v) -> 3D"""
    from mathutils.geometry import tessellate_polygon
    polys = [[Vector((u, v, 0)) for u, v in p] for p in [outer]+holes]; flat = [q for p in polys for q in p]; tr = tessellate_polygon(polys); return Prim([f3(q[0], q[1]) for q in flat], [tuple(t) for t in tr])
def orient(prim, ref):
    """minden lapot úgy fordít, hogy a normálisa ref felé nézzen"""
    o = []; V_ = prim.v
    for f in prim.f:
        n = np.zeros(3)
        for i in range(1, len(f)-1): n += np.cross(V_[f[i]]-V_[f[0]], V_[f[i+1]]-V_[f[0]])
        o.append(f if n @ (np.array(ref)-V_[list(f)].mean(0)) > 0 else f[::-1])
    prim.f = o; return prim
def shell():
    B.group = 'walls'; eye = (0, 1.9, -8.1); hw, y0, y1, cr, px = FR['screenHalf'], FR['screenY0'], FR['screenY1'], FR['cornerR'], FR['pillarX']
    n = 6; op = rrect(2*hw, y1-y0, cr, n, 0, (y0+y1)/2)
    # belső homlokfal: a döntött rész 1,60 fölött, alatta függőleges
    A(orient(wallpanel([(-WX-.04, 1.6), (WX+.04, 1.6), (WX+.04, CEIL+.05), (-WX-.04, CEIL+.05)], [op], lambda u, v: (u, v, zin(v))), eye), 'blue2')
    A(quad((-WX, FLOOR, zin(1.6)), (WX, FLOOR, zin(1.6)), (WX, 1.6, zin(1.6)), (-WX, 1.6, zin(1.6))), 'darkin')
    # nyílás béleslemeze + gumikeret, az üveg a lemez közepén
    O = lambda q, d: [(u, v, zout(v)+d) for u, v in q]; g1 = rrect(2*hw-.030, y1-y0-.030, cr-.012, n, 0, (y0+y1)/2); g0 = rrect(2*hw+.030, y1-y0+.030, cr+.012, n, 0, (y0+y1)/2)
    A(orient(ringface(O(op, SHEET), O(op, .0)), (0, 2.17, -8.8)), 'black'); B.group = 'desk'
    A(orient(ringface(O(g0, SHEET+.001), O(op, SHEET+.007)), eye), 'rubber'); A(orient(ringface(O(op, SHEET+.007), O(g1, SHEET*.55)), eye), 'rubber'); A(orient(ringface(O(op, -.004), O(g1, SHEET*.45)), (0, 2.17, -9.5)), 'rubber')
    # osztók
    for sx in (-1, 1):
        w = .021; B.push(T(sx*px, (y0+y1)/2, zout((y0+y1)/2)+SHEET*.5+.010) @ R(RAKE, 'X')); A(box(2*w, y1-y0+.004, .046, .005, 2), 'black', color=s(20, 24, 32)); A(box(.030, y1-y0, .010, c=(0, 0, .024)), 'rubber'); B.pop()
        # rolórúd talppal
        x = sx*.374; f = (x, YD, -8.812); t = (x, CEIL-.03, zin(CEIL-.03)+.045); A(tube([f, t], .0065, 12), 'chrome'); A(box(.050, .003, .032, .001, 1, c=(x, YD+.0015, -8.806)), 'steel'); A(box(.018, .035, .012, .003, 1, c=(x, YD+.018, -8.811)), 'steel'); [screw(T(x+q*.018, YD+.003, -8.803), .003) for q in (-1, 1)]
    # zsinórok: bal oldalt ferdén a roló felé, jobb oldalt az osztó mentén
    for a, b in ((-.612, -.452), (-.594, -.430)): A(tube([(a, YD+.002, -8.745), (a+(b-a)*.08, YD+.09, -8.760), (b, 2.86, -8.705)], .0032, 6), 'cord'); A(cyl(.0055, .010, 10, c=(a+(b-a)*.085, YD+.085, -8.760)), 'steel')
    A(box(.052, .003, .028, .001, 1, c=(-.603, YD+.0015, -8.742)), 'black')
    for a in (.660, .680): A(tube([(a, YD, -8.800), (a, 2.86, -8.715)], .0028, 6), 'cord'); A(cyl(.0055, .010, 10, c=(a, YD+.09, -8.796)), 'steel')
    # homlok feletti kábelcsatorna / roló-tengely
    B.group = 'walls'; A(box(1.24, .07, .06, .008, 2, c=(0, 2.735, zin(2.735)+.045)), 'blue2'); A(box(.50, .05, .05, .008, 2, c=(.93, 2.735, zin(2.735)+.045)), 'blue2')
    # oldalfalak ablakkal
    for sx in (-1, 1):
        ow = rrect(SW['z1']-SW['z0'], SW['y1']-SW['y0'], .085, n, (SW['z0']+SW['z1'])/2, (SW['y0']+SW['y1'])/2); f = lambda u, v, d=0: (sx*(WX+d), v, u)
        A(orient(wallpanel([(-8.905+.03, 1.62), (PAN, 1.62), (PAN, CEIL), (-8.905+.03, CEIL)], [ow], f), eye), 'greyblue'); A(orient(quad(f(-8.88, FLOOR), f(PAN, FLOOR), f(PAN, 1.62), f(-8.88, 1.62)), eye), 'bluedk')
        A(orient(ringface([f(u, v) for u, v in ow], [f(u, v, .035) for u, v in ow]), (0, 2.2, -8.3)), 'greyblue'); og = rrect(SW['z1']-SW['z0']+.036, SW['y1']-SW['y0']+.036, .100, n, (SW['z0']+SW['z1'])/2, (SW['y0']+SW['y1'])/2)
        A(orient(ringface([f(u, v, -.001) for u, v in og], [f(u, v, -.010) for u, v in ow]), eye), 'grey', wear=.25); A(orient(ringface([f(u, v, -.010) for u, v in ow], [f(u, v, .004) for u, v in ow]), (0, 2.2, -8.3)), 'grey')
        # lehúzott alsó ablakkeret
        zc = (SW['z0']+SW['z1'])/2; ws = SW['z1']-SW['z0']-.030; fr = rrect(ws, .36, .05, n, zc, SW['y0']+.180); fi = rrect(ws-.044, .316, .034, n, zc, SW['y0']+.180)
        for d0, d1 in ((.010, .010), (.024, .024)): A(orient(ringface([f(u, v, d0) for u, v in fr], [f(u, v, d1) for u, v in fi]), eye if d0 < .02 else (sx*9, 2, -8.3)), 'alu', color=s(120, 124, 126))
        A(orient(ringface([f(u, v, .010) for u, v in fi], [f(u, v, .024) for u, v in fi]), (sx*WX, SW['y0']+.18, zc)), 'alu'); A(orient(ringface([f(u, v, .024) for u, v in fr], [f(u, v, .010) for u, v in fr]), (sx*WX, 9, zc)), 'alu')
        for q in (-.09, .04): A(tube([(sx*(WX+.012), SW['y0']+.352, zc+q), (sx*(WX-.014), SW['y0']+.348, zc+q), (sx*(WX-.014), SW['y0']+.310, zc+q+.012), (sx*(WX-.014), SW['y0']+.310, zc+q+.055), (sx*(WX-.014), SW['y0']+.348, zc+q+.067), (sx*(WX+.012), SW['y0']+.352, zc+q+.067)], .0038, 7), 'chrome')
        for v in (1.78, 2.05, 2.32, 2.60):
            for z in (-7.86, -7.69): screw(T(sx*(WX-.0005), v, z) @ R(sx*90, 'Z'), .0055, 'black')
        for v in (1.80, 2.0, 2.2, 2.4, 2.6): screw(T(sx*(WX-.0005), v, -8.72) @ R(sx*90, 'Z'), .0035, 'steel')
        # sarokoszlop
        A(box(.07, CEIL-1.72, .05, .015, 2, c=(sx*(WX-.030), (CEIL+1.72)/2, zin(2.3)+.012)), 'grey', R(0, 'Y')); A(box(.0016, 1.1, .010, c=(sx*(WX-.066), 2.28, -8.70)), 'darkin')
        # külső tükör karral
        B.group = 'moving'; mz, my = -8.53, 2.37; q = T(sx*1.475, my, mz) @ R(sx*(-31), 'Y'); B.push(q)
        A(box(.150, .380, .045, .022, 4, c=(0, 0, -.026)), 'black'); r = rrect(.136, .366, .020, 5); r2 = rrect(.146, .376, .024, 5); A(orient(ringface([(u, v, -.004) for u, v in r2], [(u, v, .003) for u, v in r]), (0, 0, 9)), 'black'); MIRR.append((sx, B.M.copy(), .136, .366)); B.pop()
        A(tube(bez([(sx*1.335, 2.66, -8.70), (sx*1.44, 2.67, -8.66), (sx*1.50, 2.60, -8.575), (sx*1.50, 2.2, -8.575), (sx*1.44, 2.10, -8.66), (sx*1.335, 2.10, -8.70)], 4), .009, 8), 'black'); B.group = 'walls'
    # mennyezet, lámpa
    arc = [(-WX-.01, 2.66), (-WX+.03, 2.78), (-WX+.12, 2.865), (-WX+.26, CEIL), (WX-.26, CEIL), (WX-.12, 2.865), (WX-.03, 2.78), (WX+.01, 2.66)]
    A(orient(Prim([(x, y, z) for z in (-8.90, REAR) for x, y in arc], [(i, i+1, i+9, i+8) for i in range(7)]), eye), 'ceil')
    for z in (-8.45, -7.95): A(box(2.1, .002, .012, c=(0, CEIL-.001, z)), 'grey')
    A(box(.40, .035, .16, .012, 3, c=(-.02, CEIL-.018, -8.20)), 'lampbody'); A(box(.34, .012, .11, .006, 2, c=(-.02, CEIL-.039, -8.20)), 'white', lamp=240, kind=3, color=s(250, 246, 230))
    A(box(.22, .02, .22, .004, 1, c=(.55, CEIL-.01, -8.1)), 'grey'); [A(box(.18, .003, .012, c=(.55, CEIL-.021, -8.18+i*.027)), 'darkin') for i in range(7)]
    # padló
    A(quad((-WX, FLOOR, REAR), (WX, FLOOR, REAR), (WX, FLOOR, -8.9), (-WX, FLOOR, -8.9)), 'floor'); A(box(.24, .006, .17, .002, 1, c=(-.15, FLOOR+.003, -7.60)), 'boxgrey'); A(cyl(.045, .004, 24, c=(-.15, FLOOR+.006, -7.60)), 'steel')
    # hátfal: bal szekrény, ajtófülke, jobb szekrény
    DX0, DX1 = -.07, .52; bev = .004
    A(orient(wallpanel([(-WX, FLOOR), (DX0, FLOOR), (DX0, CEIL), (-WX, CEIL)], [], lambda u, v: (u, v, PAN)), eye), 'blue'); A(orient(quad((DX0, FLOOR, PAN), (DX0, FLOOR, REAR), (DX0, CEIL, REAR), (DX0, CEIL, PAN)), (.2, 1.9, -7.5)), 'blue2')
    A(orient(wallpanel([(DX1, FLOOR), (WX, FLOOR), (WX, CEIL), (DX1, CEIL)], [], lambda u, v: (u, v, PAN)), eye), 'blue'); A(orient(quad((DX1, FLOOR, PAN), (DX1, FLOOR, REAR), (DX1, CEIL, REAR), (DX1, CEIL, PAN)), (.2, 1.9, -7.5)), 'blue2')
    A(orient(quad((DX0, FLOOR, REAR), (DX1, FLOOR, REAR), (DX1, CEIL, REAR), (DX0, CEIL, REAR)), (0, 1.9, -8.1)), 'bluedk'); A(box(DX1-DX0-.05, 1.88, .02, .006, 2, c=((DX0+DX1)/2, FLOOR+.95, REAR+(-.012))), 'blue2')
    A(prism(rrect(.30, .46, .05, 5), .002), 'blackgl', T((DX0+DX1)/2, 2.28, REAR-.022) @ R(-90, 'X')); A(tube([(.02, 1.82, REAR-.02), (.02, 1.82, REAR-.055), (.11, 1.82, REAR-.055)], .008, 8), 'steel')
    # bal szekrény: fugák, irattartó, akasztó, matrica, zárak (a 2023-as fotóról)
    zz = PAN-.0004; A(box(.005, CEIL-FLOOR-.05, .0012, c=(-.665, (CEIL+FLOOR)/2, zz)), 'darkin'); A(box(WX+DX0-.03, .005, .0012, c=((-WX+DX0)/2, 1.86, zz)), 'darkin'); 
    for x0, x1, ya, yb in ((-1.29, -.672, .86, 1.853), (-.658, -.085, .86, 1.853), (-1.29, -.672, 1.867, 2.86), (-.658, -.085, 1.867, 2.86)): A(box(x1-x0, yb-ya, .012, .005, 2, c=((x0+x1)/2, (ya+yb)/2, PAN-.005)), 'blue')
    zp = PAN-.011
    for x, y in ((-.632, 1.62), (-.632, 1.30), (-.70, 1.62), (-.70, 1.26), (-.70, 2.1), (-.70, 2.55)): A(lathe([(.012, 0), (.012, .004), (.008, .006), (.006, .002), (0, .002)], 18, cap0=False), 'steel', T(x, y, zp) @ R(-90, 'X'))
    B.group = 'desk'; bx = T(-.345, 2.06, zp); A(box(.335, .46, .012, .002, 1, c=(0, .035, -.006)), 'wood'); A(box(.255, .335, .085, .002, 1, c=(.035, -.035, -.055)), 'wood', bx); A(box(.250, .004, .070, c=(.035, .1335, -.055)), 'woodd', bx)
    B.items[-3]['v'] += np.array([-.345, 2.06, zp]); A(box(.21, .20, .006, c=(.03, .04, -.045)), 'white', bx @ R(4, 'X')); 
    for x in (-.15, .15): screw(bx @ T(x, .245, -.012) @ R(-90, 'X'), .005)
    B.push(T(-.36, 1.66, zp)); A(box(.030, .052, .004, .002, 1, c=(0, 0, -.002)), 'white'); A(tube(bez([(0, .008, -.004), (0, .000, -.030), (.010, -.022, -.050), (.022, -.030, -.040), (.030, -.012, -.040)], 5), .0055, 8), 'white'); [screw(T(q, .017, -.004) @ R(-90, 'X'), .0032) for q in (-.007, .007)]; B.pop()
    label('villam', T(-.86, 1.33, zp) @ R(-90, 'X') @ R(180, 'Y') @ R(-6, 'Y'), False, .0004)
    # jobb szekrény üvegezett ajtóval, piros-barna doboz, fekete henger
    B.group = 'walls'; A(box(.70, 1.03, .012, .005, 2, c=(.92, 2.36, PAN-.005)), 'blue'); A(box(.70, .97, .012, .005, 2, c=(.92, 1.35, PAN-.005)), 'blue'); A(prism(rrect(.30, .62, .03, 4), .002), 'blackgl', T(.90, 2.35, PAN-.0125) @ R(-90, 'X'), color=s(30, 52, 60)); A(box(.026, .05, .006, .002, 1, c=(1.13, 2.36, PAN-.014)), 'atlas', color=s(230, 200, 40))
    A(cyl(.014, .03, 16, c=(0, 0, 0)), 'black', T(1.19, 2.36, PAN-.012) @ R(-90, 'X')); B.group = 'desk'; A(box(.15, .085, .09, .002, 1, c=(1.18, 1.72, PAN-.056)), 'maroon'); A(box(.135, .004, .076, c=(1.18, 1.7628, PAN-.056)), 'darkin')
    A(lathe([(.044, 1.06), (.044, 1.70), (.047, 1.702), (.047, 1.725), (.040, 1.742), (.024, 1.752), (0, 1.755)], 28), 'black', T(1.235, 0, -7.985)); [A(lathe([(.0452, y), (.0465, y+.004), (.0452, y+.008)], 28, cap0=False, cap1=False), 'black', T(1.235, 0, -7.985)) for y in [1.10+i*.02 for i in range(29)]]
    label('henger', T(1.235-.0475, 1.695, -7.985) @ R(90, 'Y') @ R(0, 'X') @ R(-90, 'X') @ R(180, 'Y'), False, .0005, scale=.9)
    # kis ventilátor a roló előtt
    B.push(T(-.17, 2.47, -8.625) @ R(80, 'X')); A(lathe([(.030, -.05), (.034, -.03), (.034, -.01), (.022, 0)], 18), 'black'); 
    for r, y in ((.075, .012), (.060, .026), (.045, .034), (.028, .039), (.012, .041)): A(tube([(math.cos(a/16*math.pi)*r, y, math.sin(a/16*math.pi)*r) for a in range(32)], .0013, 5, closed=True), 'black')
    for a in range(12): t = a*math.pi/6; A(tube([(math.cos(t)*q, h, math.sin(t)*q) for q, h in ((.012, .041), (.045, .034), (.062, .025), (.075, .012), (.068, -.002))], .0011, 4), 'black')
    for a in range(4): A(box(.045, .0015, .026, c=(.032, .010, 0)), 'boxgrey', R(a*90, 'Y') @ R(24, 'X'))
    A(tube([(0, -.03, 0), (.0, -.04, -.10), (0, -.05, -.24)], .006, 7), 'black'); B.pop()

# ================= SZÉK, TABURETT =================
def cushion(w, h, d, r, m, mat='leather'): A(box(w, h, d, r, 5), mat, m)
def seat():
    # 2023-as fotó: fekete, magas támlás vezetőülés; a modell korábban kisebb volt. Méret fotóarány, C.
    B.group = 'desk'; B.push(T(-.02, 0, -7.88) @ R(20, 'Y')); cushion(.54, .12, .50, .052, T(0, 1.338, 0)); A(box(.52, .024, .48, .006, 1, c=(0, 1.268, 0)), 'black')
    B.push(T(0, 1.74, .228) @ R(12, 'X')); cushion(.52, .78, .105, .048, I4); A(box(.48, .64, .014, .006, 1, c=(0, -.02, .054)), 'black')
    A(box(.20, .034, .024, .010, 2, c=(0, .332, -.012)), 'black'); A(box(.16, .016, .012, .004, 1, c=(0, .332, -.022)), 'darkin')
    A(box(.070, .28, .014, .005, 1, c=(-.228, .06, -.052)), 'wear'); A(box(.046, .14, .012, .004, 1, c=(-.242, -.16, -.050)), 'wear')
    A(prism([(-.075, 0), (-.03, -.012), (.02, -.006), (.075, -.014), (.06, .008), (.01, .012), (-.05, .010)], .002), 'wear', T(-.04, .22, -.050) @ R(-90, 'X')); B.pop()
    A(tube([(-.19, 1.28, .10), (-.19, 1.28, .26), (-.19, 1.50, .29)], .013, 8), 'steel'); A(tube([(.19, 1.28, .10), (.19, 1.28, .26), (.19, 1.50, .29)], .013, 8), 'steel'); A(cyl(.050, .42, 20, c=(0, FLOOR, 0)), 'black'); A(cyl(.20, .028, 28, c=(0, FLOOR, 0), bev=.006), 'black')
    A(box(.30, .008, .24, .002, 1, c=(0, FLOOR+.004, -.30)), 'steel'); B.pop()
    # taburett: a 2023-as fotón hámlik, kilátszik a fém perem
    B.push(T(-1.08, 0, -7.83)); A(lathe([(.148, 1.392), (.156, 1.404), (.156, 1.434), (.130, 1.458), (.064, 1.468), (0, 1.470)], 32), 'castiron', wear=1.0)
    A(lathe([(.152, 1.400), (.154, 1.420), (.148, 1.430)], 28, cap0=False, cap1=False), 'steel'); A(box(.08, .007, .06, c=(.045, 1.456, .025)), 'wear'); A(box(.06, .006, .045, c=(-.055, 1.454, -.035)), 'steel'); A(box(.04, .005, .05, c=(.02, 1.455, -.05)), 'wear'); A(box(.035, .005, .03, c=(-.03, 1.453, .05)), 'steel')
    A(cyl(.024, 1.40-FLOOR, 14, c=(0, FLOOR, 0)), 'black'); A(cyl(.138, .022, 24, c=(0, FLOOR, 0), bev=.005), 'steel'); B.pop()

# ================= ROLÓ, ABLAKTÖRLŐ =================
def blind_and_wiper():
    B.group = 'moving'; TOP = 2.72; z0 = -8.700
    B.bones.append(dict(name='rolo_vaszon', m=[1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, TOP, z0, 1], type='rolo')); B.bone = len(B.bones); B.stack.append(T(0, TOP, z0))
    nx, ny = 24, 14; v = []; f = []
    for sgn in (1, -1):
        k = len(v)
        for j in range(ny+1):
            for i in range(nx+1): x = i/nx; y = j/ny; v.append((-.592+1.184*x, -y, sgn*.0006 + .0035*math.sin(x*19)*y + .0022*math.sin(x*41+y*3)*y + .004*math.sin(y*5)))
        for j in range(ny):
            for i in range(nx): a = k+j*(nx+1)+i; q = (a, a+nx+1, a+nx+2, a+1); f.append(q if sgn > 0 else q[::-1])
    A(Prim(v, f), 'blind'); B.stack.pop(); B.bone = 0
    B.begin('ctl_rolo', T(0, TOP, z0), type='rolo', vals=[.16, .32, .57]); A(tube([(-.605, 0, 0), (.605, 0, 0)], .0065, 10), 'leather'); A(box(1.184, .030, .008, .003, 2, c=(0, .012, 0)), 'leather'); A(box(.05, .004, .022, .001, 1, c=(-.60, 0, -.012)), 'black'); A(tube([(0, -.004, .004), (0, -.030, .006)], .0016, 5), 'cord'); A(dome(.008, .012, 10, 3), 'ivory', T(0, -.042, .006)); B.end()
    B.group = 'walls'; A(box(.50, .27, .003, c=(.93, 2.57, -8.690)), 'blind'); A(tube([(.68, 2.435, -8.69), (1.18, 2.435, -8.69)], .006, 8), 'leather'); B.group = 'moving'
    # ablaktörlő: forgáspont a szélvédő alatt középen, nyugalomban bal felső állásban (mindkét fotón így áll)
    B.begin('torlo', T(0, 1.685, zout(1.685)-.018) @ R(RAKE, 'X'), type='wiper', rest=126, sweep=[126, 40])
    A(lathe([(.016, -.01), (.016, .012), (.010, .018), (0, .018)], 14), 'black', R(90, 'X')); A(tube([(0, 0, -.004), (.10, 0, -.012), (.40, 0, .000)], [.008, .0065, .0045], 7), 'black'); A(box(.50, .016, .008, .002, 1, c=(.38, 0, .004)), 'black'); A(box(.50, .007, .010, c=(.38, 0, .010)), 'rubber'); B.end()

left_desk(); centre(); right_side(); shell(); seat(); blind_and_wiper()

# ---- üvegek, kijelzők, tükrök (külön hálók)
hw, y0, y1, px = FR['screenHalf'], FR['screenY0'], FR['screenY1'], FR['pillarX']; gz = lambda y: zout(y)+SHEET*.5; glass = []
for i, (a, b) in enumerate(((-hw, -px), (-px, px), (px, hw))): glass.append(dict(v=[(a, y0, gz(y0)), (b, y0, gz(y0)), (b, y1, gz(y1)), (a, y1, gz(y1))], kind=0))
for sx in (-1, 1): glass.append(dict(v=[(sx*(WX+.018), SW['y0'], SW['z0'] if sx > 0 else SW['z1']), (sx*(WX+.018), SW['y0'], SW['z1'] if sx > 0 else SW['z0']), (sx*(WX+.018), SW['y0']+.34, SW['z1'] if sx > 0 else SW['z0']), (sx*(WX+.018), SW['y0']+.34, SW['z0'] if sx > 0 else SW['z1'])], kind=1))
for M, r, h in GLASS:
    if r: x = max(q[0] for q in r); z = max(q[1] for q in r); v = [(-x, h, z), (x, h, z), (x, h, -z), (-x, h, -z)]
    else: v = [(math.cos(t*math.pi/8)*.0535, h, -math.sin(t*math.pi/8)*.0535) for t in range(16)]
    glass.append(dict(v=[tuple(M @ Vector(q)) for q in v], kind=2))
disp = [dict(v=[tuple(M @ Vector((c[0]+sx*w/2, y, c[2]+sz*h/2))) for sx, sz in ((-1, 1), (1, 1), (1, -1), (-1, -1))], uv=uv) for M, w, h, y, c, uv in DISP]
mirr = [dict(side=sx, m=[M[r][c] for c in range(4) for r in range(4)], w=w, h=h) for sx, M, w, h in MIRR]
meta = dict(opening=dict(half=hw, y0=y0, y1=y1, pillarX=px), desk=dict(y=YD, tilt=TILT, lidZ=[SZ, RZ1]), sideWindow=SW, inner=dict(x=WX, ceil=CEIL, floor=FLOOR, rear=REAR), lamps=LAMPS,
  gauges=dict(n_aram=dict(ind='motorCurrent', max=500), n_aram2=dict(ind='motorCurrent', max=500), n_fesz=dict(ind='lineVoltage', max=1500), n_fotart=dict(ind='mainReservoir', max=15, k=1.0197), n_fovez=dict(ind='brakePipe', max=10, k=1.0197), n_faram=dict(ind='brakeCurrent', max=500), n_fok=dict(ind='notch', max=24), n_mano=dict(ind='brakeCylinder', max=10)))
cab_out.write(ROOT, B, glass, disp, mirr, meta, bake='--nobake' not in ARGS, samples=int(ARGS[ARGS.index('--samples')+1]) if '--samples' in ARGS else 96, preview='--preview' in ARGS)
