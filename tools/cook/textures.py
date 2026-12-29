"""Every picture the cook wears, as PNG: blender -b -P tools/cook/textures.py -- <originals> <cloth> <out>
The avatar's own photographs, a roughness made from its shine maps, and small tiles for what a spider sees up close."""
import sys, os, bpy, numpy as np
D, C, O = sys.argv[sys.argv.index('--') + 1:][:3]; os.makedirs(O, exist_ok=True); say = lambda *a: print('##', *a, flush=True)
def read(p):
    i = bpy.data.images.load(os.path.abspath(p)); i.colorspace_settings.name = 'Non-Color'; w, h = i.size; a = np.empty(w * h * 4, 'f'); i.pixels.foreach_get(a); bpy.data.images.remove(i); return a.reshape(h, w, 4)[::-1].copy() # first row on top
def write(n, a):
    h, w = a.shape[:2]; a = a if a.ndim == 3 else np.repeat(a[..., None], 3, 2); a = a if a.shape[2] == 4 else np.dstack([a, np.ones((h, w))])
    i = bpy.data.images.new(n, w, h, alpha=True); i.colorspace_settings.name = 'Non-Color'; i.alpha_mode = 'CHANNEL_PACKED'; i.pixels.foreach_set(np.clip(a, 0, 1)[::-1].astype('f').ravel()); i.filepath_raw = f'{O}/{n}.png'; i.file_format = 'PNG'; i.save(); bpy.data.images.remove(i); say(n, f'{w}x{h}')
def resize(a, w, h):
    """Lanczos, along one side after the other."""
    def side(a, n):
        m = a.shape[0]
        if n == m: return a
        s = max(1, m / n); x = (np.arange(n) + .5) * m / n - .5; r = int(np.ceil(3 * s)); k = np.floor(x)[:, None] + np.arange(-r + 1, r + 1); t = (k - x[:, None]) / s; W = np.sinc(t) * np.sinc(t / 3) * (np.abs(t) < 3); W /= W.sum(1, keepdims=True); k = np.clip(k, 0, m - 1).astype(int); out = np.zeros((n,) + a.shape[1:], 'f')
        for j in range(k.shape[1]): out += a[k[:, j]] * W[:, j].reshape(-1, *[1] * (a.ndim - 1)).astype('f')
        return out
    return side(side(a, h).swapaxes(0, 1), w).swapaxes(0, 1)
def unit(n): v = n[..., :3] * 2 - 1; return np.dstack([v / np.maximum(np.linalg.norm(v, axis=2, keepdims=True), 1e-4) * .5 + .5])
def upright(n, name):
    """A real relief has no curl. Whichever sense of green leaves less of it is the right one."""
    p, q = -(n[..., 0] * 2 - 1), -(n[..., 1] * 2 - 1); z = np.maximum(n[..., 2] * 2 - 1, .2); p, q = p / z, q / z # rows run down, green in three.js runs up
    curl = lambda q: float(np.abs(np.diff(p, axis=0)[:, 1:] - np.diff(q, axis=1)[1:]).mean()); up, down = curl(-q), curl(q); say(name, 'curl if green is up', round(up, 5), 'if down', round(down, 5))
    if down < up: n = n.copy(); n[..., 1] = 1 - n[..., 1]
    return n
rough = lambda s, dull, shiny, top: dull + (shiny - dull) * np.clip(s[..., :3].mean(2) / top, 0, 1) ** .7
T = {n: read(f'{D}/{n}.tga') for n in ('body_color', 'body_normal', 'body_specular', 'head_color', 'head_normal', 'head_specular', 'opacity_color')}
for n in ('body_normal', 'head_normal'): T[n] = unit(upright(T[n], n))
for n in ('body_specular', 'head_specular'): say(n, 'p5 50 95 99', np.percentile(T[n][..., :3].mean(2), (5, 50, 95, 99)).round(3))
# Hands and forearms, both sides next to each other as build.py lays them out.
H = T['body_color'].shape[0]; a, b, t = round(.28 * H), round(.72 * H), round(.72 * H); arms = lambda x: np.concatenate([x[t:, :a], x[t:, b:]], 1)
say('hands in the original', arms(T['body_color']).shape[1::-1]); s = arms(T['body_specular']); say('hand shine', np.percentile(s[..., :3].mean(2), (5, 50, 95, 99)).round(3))
write('arms_color', resize(arms(T['body_color'])[..., :3], 2048, 1024)); write('arms_normal', unit(resize(arms(T['body_normal']), 2048, 1024))); write('arms_rough', resize(rough(s, .62, .36, max(.05, np.percentile(s[..., :3].mean(2), 98)))[..., None], 1024, 512)[..., 0])
write('body_color', T['body_color'][..., :3]); write('body_normal', T['body_normal']); s = T['body_specular']; write('body_rough', resize(rough(s, .95, .72, max(.05, np.percentile(s[..., :3].mean(2), 98)))[..., None], 1024, 1024)[..., 0])
write('head_color', resize(T['head_color'][..., :3], 1024, 1024)); write('head_normal', unit(resize(T['head_normal'], 1024, 1024))); s = T['head_specular']; write('head_rough', resize(rough(s, .62, .34, max(.05, np.percentile(s[..., :3].mean(2), 98)))[..., None], 1024, 1024)[..., 0])
write('hair_color', resize(T['opacity_color'], 1024, 1024))
# Cloth: the way its threads lie in red and green, its roughness in blue.
for n in ('rough_linen', 'denim_fabric_05', 'wool_boucle', 'polar_fleece'):
    g, r = read(f'{C}/{n}_nor_gl_1k.jpg'), read(f'{C}/{n}_rough_1k.jpg'); g, r = (resize(x, 1024, 1024) for x in (g, r)); say(n, 'roughness', np.percentile(r[..., 0], (5, 50, 95)).round(2)); g = unit(g); write(n + '_weave', np.dstack([g[..., 0], g[..., 1], r[..., 0]]))
write('wool_boucle_color', resize(read(f'{C}/wool_boucle_diff_1k.jpg')[..., :3], 1024, 1024))
# Skin, 24 mm across: creases that cross each other into small plates, and pores where they meet. Made here, tiles without a seam.
n = 1024; rng = np.random.default_rng(5); y, x = np.mgrid[0:n, 0:n] / n
def cells(count, squash):
    """How far each point is from the border between the two nearest of `count` scattered points, and the nearest one."""
    p = rng.random((count, 2)); tree = np.concatenate([p + (i, j) for i in (-1, 0, 1) for j in (-1, 0, 1)]); tree = tree[((tree > -.12) & (tree < 1.12)).all(1)]; from mathutils.kdtree import KDTree; k = KDTree(len(tree))
    for i, q in enumerate(tree): k.insert((q[0], q[1] * squash, 0), i)
    k.balance(); m = 512; near = np.empty((m, m, 2), 'f')
    for j in range(m):
        for i in range(m): f = k.find_n(((i + .5) / m, (j + .5) / m * squash, 0), 2); near[j, i] = f[0][2], f[1][2]
    return near
def wide(a, m=n): i = np.arange(m) * a.shape[0] / m; f = np.floor(i).astype(int); t = (i - f)[:, None]; b = a[f] * (1 - t) + a[(f + 1) % a.shape[0]] * t; t = t[:, 0][None]; return b[:, f] * (1 - t) + b[:, (f + 1) % a.shape[1]] * t
near = cells(900, 1.0); gap = near[..., 1] - near[..., 0]; crease = np.exp(-(gap / .0075) ** 2); near2 = cells(240, 1.0); gap2 = near2[..., 1] - near2[..., 0]; crease2 = np.exp(-(gap2 / .010) ** 2); pore = np.exp(-(cells(170, 1.0)[..., 0] / .0045) ** 2)
h = wide(-.55 * crease - 1.0 * crease2 - 1.1 * pore); f = np.fft.fft2(rng.standard_normal((n, n))); k = np.hypot(*np.meshgrid(np.fft.fftfreq(n) * n, np.fft.fftfreq(n) * n)); g = np.real(np.fft.ifft2(f * np.exp(-((k - 90) / 60) ** 2))); h += g / g.std() * .10
F = np.fft.fft2(h); h = np.real(np.fft.ifft2(F * np.exp(-(k / 260) ** 2))); up = 26; px, py = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * up / 24, (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * up / 24; z = 1 / np.sqrt(px ** 2 + py ** 2 + 1)
write('skin_weave', np.dstack([-px * z * .5 + .5, py * z * .5 + .5, .5 - .22 * (h - h.mean()) / h.std() * .5]))
