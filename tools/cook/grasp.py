"""Closes the right hand round a rod. The hand stays where it rests; the rod, the finger joints and the thumb are looked for together
until every finger lies on the rod, the palm backs it, nothing goes into anything else and every joint bends only the way joints do."""
import math
import numpy as np
from mathutils import Vector, Quaternion, Matrix

def turn(v):
    a = np.linalg.norm(v)
    if a < 1e-9: return np.eye(3)
    x, y, z = v / a; c, s = math.cos(a), math.sin(a); k = np.array([[0, -z, y], [z, 0, -x], [-y, x, 0]]); return np.eye(3) + s * k + (1 - c) * k @ k

def evolve(cost, x, sigma, rounds, many=26, seed=3):
    """CMA-ES, the plain one. x is in units where a step of 1 is a big step for every number."""
    rng = np.random.default_rng(seed); n = len(x); mu = many // 2; w = np.log(mu + .5) - np.log(np.arange(1, mu + 1)); w /= w.sum(); me = 1 / (w ** 2).sum()
    cc = (4 + me / n) / (n + 4 + 2 * me / n); cs = (me + 2) / (n + me + 5); c1 = 2 / ((n + 1.3) ** 2 + me); cm = min(1 - c1, 2 * (me - 2 + 1 / me) / ((n + 2) ** 2 + me)); ds = 1 + 2 * max(0, math.sqrt((me - 1) / (n + 1)) - 1) + cs
    C = np.eye(n); pc = np.zeros(n); ps = np.zeros(n); B, D = np.eye(n), np.ones(n); chi = math.sqrt(n) * (1 - 1 / (4 * n) + 1 / (21 * n * n)); best = (cost(x), x)
    for r in range(rounds):
        y = (rng.standard_normal((many, n)) * D) @ B.T; X = x + sigma * y; f = np.array([cost(q) for q in X]); o = np.argsort(f)[:mu]
        if f[o[0]] < best[0]: best = (f[o[0]], X[o[0]].copy())
        s = w @ y[o]; x = x + sigma * s; ps = (1 - cs) * ps + math.sqrt(cs * (2 - cs) * me) * (B @ ((B.T @ s) / D)); h = np.linalg.norm(ps) / math.sqrt(1 - (1 - cs) ** (2 * (r + 1))) < (1.4 + 2 / (n + 1)) * chi
        pc = (1 - cc) * pc + h * math.sqrt(cc * (2 - cc) * me) * s; C = (1 - c1 - cm) * C + c1 * np.outer(pc, pc) + cm * (y[o].T * w) @ y[o]; sigma *= math.exp(cs / ds * (np.linalg.norm(ps) / chi - 1))
        if r % 4 == 0: d, B = np.linalg.eigh((C + C.T) / 2); D = np.sqrt(np.maximum(d, 1e-16))
    return best

def close(rig, arms, sample, radius, say=print, seeds=(3, 4, 5), slant=.42):
    """`sample` is a recorded fist {bone: turn against its rest}, used for the thumb. Returns {bone: Quaternion}, a point on the rod's axis, its direction (towards the thumb) and the way from the rod through the back of the hand, all where the hand rests."""
    N = lambda i, j=0: f'Bip01 R Finger{i}{j or ""}'; HAND = 'Bip01 R Hand'; J = [(i, j) for i in range(5) for j in range(3)]; names = [HAND] + [N(i, j) for i, j in J]
    B = {n: np.array(rig.data.bones[n].matrix_local) for n in names}; head = {n: B[n][:3, 3] for n in names}; groups = {g.index: g.name for g in arms.vertex_groups}
    P, W = [], []
    for v in arms.data.vertices:
        w = [0.0] * 16; rest = 0
        for g in v.groups:
            n = groups[g.group]
            if n in names: w[names.index(n)] += g.weight
            else: rest += g.weight
        if sum(w) > .55: s = sum(w); w[0] += rest; P.append(v.co[:]); W.append([k / (s + rest) for k in w])
    P, W = np.array(P), np.array(W); own = W.argmax(1); say('hand', len(P), 'points')
    norm = np.zeros_like(P); index = {}; k = 0
    for v in arms.data.vertices:
        if k < len(P) and abs(v.co[0] - P[k][0]) + abs(v.co[1] - P[k][1]) + abs(v.co[2] - P[k][2]) < 1e-7: norm[k] = v.normal[:]; k += 1
    unit = lambda v: v / np.linalg.norm(v)
    kn = [head[N(i)] for i in (1, 2, 3, 4)]; fwd = unit(np.mean(kn, 0) - head[HAND]); across = unit(kn[0] - kn[3]); across = unit(across - fwd * (across @ fwd)); palm = np.cross(fwd, across)
    fist = np.array(sample[N(2, 1)].to_matrix()); rl = np.linalg.inv(B[N(2)]) @ B[N(2, 1)]; tip = lambda q: B[N(2)][:3, :3] @ rl[:3, :3] @ q @ np.linalg.inv(B[N(2, 1)])[:3, :3] @ unit(head[N(2, 2)] - head[N(2, 1)])
    if (tip(fist) - tip(np.eye(3))) @ palm < 0: palm = -palm
    say('forward', fwd.round(2), 'across', across.round(2), 'palm faces', palm.round(2))
    axis = {}
    for i, j in J:
        n = N(i, j)
        if i: d = unit(head[N(i, j + 1)] - head[n]) if j < 2 else unit(P[own == names.index(n)].mean(0) - head[n]); axis[n] = np.linalg.inv(B[n][:3, :3]) @ unit(np.cross(d, palm))
        else: q = sample[n]; q = -q if q.w < 0 else q; axis[n] = np.array(q.axis); say('thumb', j, 'recorded turn', round(math.degrees(q.angle)), axis[n].round(2))
    link = {n: np.linalg.inv(B[HAND if j == 0 else N(i, j - 1)]) @ B[n] for (i, j), n in zip(J, names[1:])}; undo = {n: np.linalg.inv(B[n]) for n in names}
    # Each finger: knuckle, middle joint (the last joint follows it), sideways. The thumb: three ways at its root, then two joints.
    lo = np.radians([20, 30, -8] * 4 + [-60, -60, -60, -15, -10]); hi = np.radians([95, 112, 8] * 4 + [60, 60, 60, 60, 75]); side = {N(i): np.linalg.inv(B[N(i)][:3, :3]) @ palm for i in range(1, 5)}
    def joints(x):
        a = x[5:]; out = {}
        for i in range(1, 5): m, q, s = a[(i - 1) * 3:(i - 1) * 3 + 3]; out[N(i)] = turn(side[N(i)] * s) @ turn(axis[N(i)] * m); out[N(i, 1)] = turn(axis[N(i, 1)] * q); out[N(i, 2)] = turn(axis[N(i, 2)] * (q * .6))
        t = a[12:]; out[N(0)] = turn(t[:3]); out[N(0, 1)] = turn(axis[N(0, 1)] * t[3]); out[N(0, 2)] = turn(axis[N(0, 2)] * t[4]); return out
    def skin(x, want=False):
        q = joints(x); M = np.empty((16, 4, 4)); M[0] = np.eye(4); at = {HAND: B[HAND]}
        for k, ((i, j), n) in enumerate(zip(J, names[1:])): m = np.eye(4); m[:3, :3] = q[n]; at[n] = at[HAND if j == 0 else N(i, j - 1)] @ link[n] @ m; M[k + 1] = at[n] @ undo[n]
        T = np.tensordot(W, M[:, :3], 1); p = np.einsum('nij,nj->ni', T[:, :, :3], P) + T[:, :, 3]; return (p, np.einsum('nij,nj->ni', T[:, :, :3], norm)) if want else p
    middle = np.mean(kn, 0) - fwd * .018 + palm * .024 # a rod lies across the roots of the fingers
    rest_axis = unit(across * math.cos(slant) + fwd * math.sin(slant)); u1, u2 = fwd, palm
    def rod(x): a = unit(rest_axis + x[0] * unit(np.cross(rest_axis, palm)) + x[1] * palm); return middle + x[2] * u1 + x[3] * u2, a
    seg = [np.where(own == k)[0] for k in range(16)]; some = np.random.default_rng(1).permutation(len(P)); thin = [s[np.isin(s, some[:len(P) // 3])] for s in seg]
    root = np.where((own == 0) & ((P - head[HAND]) @ palm > .004) & ((P - head[HAND]) @ fwd > .02))[0]
    def cost(x, tell=False):
        p, nn = skin(x, True); c, a = rod(x); d = p - c; t = d @ a; r = np.linalg.norm(d - np.outer(t, a), axis=1); gap = r - radius; bad = 0
        inside = np.minimum(gap + .0012, 0); bad += (inside ** 2).sum() * 4e4 / len(p) * 60 # flesh gives a millimetre
        reach = []
        for i in range(1, 5):
            for j, k in ((0, .25), (1, 1), (2, 1)): m = np.sort(gap[seg[1 + i * 3 + j]])[:6].mean(); reach.append(m); bad += k * max(0, m - .0003) ** 2 * 4e4
        for j, k in ((1, .4), (2, 1)): m = np.sort(gap[seg[1 + j]])[:6].mean(); reach.append(m); bad += k * max(0, m - .0005) ** 2 * 3e4
        m = np.sort(gap[root])[:20].mean(); reach.append(m); bad += 1.5 * max(0, m) ** 2 * 4e4
        deep = 0 # fingers in the palm, the thumb in the fingers, neighbours in each other
        for A, Bs in ((thin[2], (4, 5, 7, 8)), (thin[3], (4, 5, 6, 7, 8, 9)), (thin[6], (0,)), (thin[9], (0,)), (thin[12], (0,)), (thin[15], (0,)), (thin[5], (8,)), (thin[8], (11,)), (thin[11], (14,)), (thin[6], (9,)), (thin[9], (12,)), (thin[12], (15,))):
            Bv = np.concatenate([thin[b] for b in Bs]); Bv = root if Bs == (0,) else Bv
            if not len(A) or not len(Bv): continue
            v = p[A][:, None] - p[Bv][None]; q = (v ** 2).sum(2); near = q.argmin(1); s = (v[np.arange(len(A)), near] * nn[Bv][near]).sum(1); hit = np.minimum(s + .0008, 0) * (q.min(1) < .016 ** 2); deep = max(deep, -hit.min()); bad += (hit ** 2).sum() / len(A) * 6e4
        g = x[5:]; over = np.maximum(g - hi, 0) + np.maximum(lo - g, 0); bad += (over ** 2).sum() * 40
        m = g[:12].reshape(4, 3); bad += .10 * ((np.diff(m[:, 0]) - .06) ** 2).sum() + .10 * (np.diff(m[:, 1]) ** 2).sum() + .6 * (m[:, 2] ** 2).sum() + .03 * (g[12:15] ** 2).sum() + .6 * (x[0] ** 2 + x[1] ** 2) + 60 * x[2] ** 2
        if tell: say('rod touched within', [round(q * 1000, 1) for q in reach], 'mm (fingers 1-4 by segment, thumb, palm); deepest into the rod', round(-gap.min() * 1000, 1), 'mm, into itself', round(deep * 1000, 1), 'mm'); say('joints', np.degrees(m).round().astype(int).tolist(), 'thumb', np.degrees(g[12:]).round().astype(int).tolist())
        return bad
    scale = np.concatenate([[.3, .3, .012, .010, 0], np.full(17, .35)]); x0 = np.concatenate([np.zeros(5), np.radians([60, 70, 0] * 4), np.radians([0, 0, 0, 15, 30])]); best = None
    for s in seeds:
        f, z = evolve(lambda z: cost(x0 + z * scale), np.zeros(22), .5, 260, seed=s); say('try', s, 'cost', round(f, 4)); best = min(best or (9e9, None), (f, x0 + z * scale), key=lambda q: q[0])
    say('the rod lies', round(math.degrees(math.acos(abs(rod(best[1])[1] @ fwd)))), 'degrees off the way the hand points')
    x = best[1]; cost(x, True); p, a = rod(x); off = head[HAND] + fwd * .05 - p; p = p + a * (off @ a); back = -(palm - a * (palm @ a)); return {n: Matrix(m.tolist()).to_quaternion() for n, m in joints(x).items()}, Vector(p), Vector(a), Vector(unit(back))
