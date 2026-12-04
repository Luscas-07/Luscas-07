"""Sound for "O Último Golpe — plano-sequência" (one handheld take in a training gym).
Phone-camera perspective: small room, foley close to the mic, grunts, a few onlookers.
usage: python3 audio_oner.py events.json meta.json out.wav
"""
import json, sys, wave
import numpy as np

SR = 48000
META = json.load(open(sys.argv[2]))
DUR = META['duration']
CUT = META['cut']
N = int(SR * DUR)
rng = np.random.default_rng(11)
L = np.zeros(N); R = np.zeros(N)
rev_send = np.zeros(N)


def t_axis(n):
    return np.arange(n) / SR


def band(x, lo, hi):
    X = np.fft.rfft(x)
    f = np.fft.rfftfreq(len(x), 1 / SR)
    m = np.ones_like(f)
    if lo: m *= 1 / (1 + (lo / np.maximum(f, 1)) ** 4)
    if hi: m *= 1 / (1 + (f / hi) ** 4)
    return np.fft.irfft(X * m, len(x))


def env(n, a, d, curve=4.0):
    t = t_axis(n)
    return np.minimum(1, t / max(a, 1e-4)) * np.exp(-np.maximum(0, t - a) * curve / max(d, 1e-4))


def place(sig, t, gain=1.0, pan=0.0, rev=0.2):
    i = int(t * SR)
    if i >= N: return
    if i < 0: sig = sig[-i:]; i = 0
    n = min(len(sig), N - i)
    s = sig[:n] * gain
    lg, rg = np.sqrt(0.5 * (1 - pan)), np.sqrt(0.5 * (1 + pan))
    L[i:i + n] += s * lg; R[i:i + n] += s * rg
    rev_send[i:i + n] += s * rev


def noise(n):
    return rng.standard_normal(n)


def sine(freq, n, phase=0.0):
    t = t_axis(n)
    if np.isscalar(freq):
        return np.sin(2 * np.pi * freq * t + phase)
    return np.sin(2 * np.pi * np.cumsum(freq) / SR + phase)


# ------------------------------------------------------------------ shared voices (from audio.py)
def s_step(g):
    n = int(0.16 * SR)
    body = sine(np.linspace(105, 70, n), n) * env(n, 0.002, 0.05, 5)
    pad = band(noise(n), 80, 900) * env(n, 0.001, 0.03, 5) * 0.5
    sq = band(noise(n), 2500, 6000) * env(n, 0.001, 0.012, 6) * 0.08
    return (body * 0.9 + pad + sq) * g


def s_whoosh(dur, pitch):
    n = int(dur * SR)
    x = noise(n)
    out = np.zeros(n)
    seg = 1024
    centers = 400 * pitch * (1 + 3.2 * np.sin(np.linspace(0, np.pi, n)) ** 2)
    for k in range(0, n, seg):
        c = centers[min(k + seg // 2, n - 1)]
        chunk = x[max(0, k - seg):k + 2 * seg]
        f = band(chunk, c * 0.5, c * 1.6)
        o = k - max(0, k - seg)
        out[k:k + seg] = f[o:o + seg][:len(out[k:k + seg])]
    e = np.sin(np.linspace(0, np.pi, n)) ** 2.2
    return out * e * 0.9


def s_cloth(g):
    n = int(0.09 * SR)
    return band(noise(n), 1800, 9000) * env(n, 0.001, 0.025, 4) * 0.7 * g


def s_block(g):
    n = int(0.6 * SR)
    thump = sine(np.linspace(150, 70, n), n) * env(n, 0.001, 0.12, 4.5)
    crack = band(noise(n), 900, 4500) * env(n, 0.0005, 0.03, 6)
    slap = band(noise(n), 3000, 9000) * env(n, 0.0005, 0.015, 6) * 0.6
    return (thump * 1.1 + crack * 1.2 + slap) * g


def s_kick(g):
    n = int(1.6 * SR)
    sub = sine(np.linspace(80, 38, n), n) * env(n, 0.002, 0.5, 3.0)
    thump = sine(np.linspace(190, 85, n), n) * env(n, 0.001, 0.14, 4)
    crack = band(noise(n), 700, 5000) * env(n, 0.0005, 0.05, 5)
    snap = band(noise(n), 3500, 11000) * env(n, 0.0005, 0.02, 6) * 0.8
    tail = band(noise(n), 60, 600) * env(n, 0.01, 0.9, 3) * 0.25
    return (sub * 1.3 + thump * 1.2 + crack * 1.3 + snap + tail) * g


def s_fall(g):
    n = int(0.9 * SR)
    body = sine(np.linspace(95, 45, n), n) * env(n, 0.003, 0.25, 3.5)
    mat = band(noise(n), 60, 700) * env(n, 0.002, 0.12, 4) * 0.9
    return (body * 1.2 + mat) * g


def s_slap(g):
    n = int(0.5 * SR)
    sl = band(noise(n), 1200, 7000) * env(n, 0.0005, 0.05, 5) * 1.3
    th = sine(np.linspace(120, 60, n), n) * env(n, 0.002, 0.12, 4)
    return (sl + th) * g


def s_pivot(g):
    n = int(0.12 * SR)
    sq = sine(np.linspace(900, 1700, n), n) * env(n, 0.01, 0.05, 3) * 0.12
    fr = band(noise(n), 1500, 5000) * env(n, 0.005, 0.06, 3) * 0.25
    return (sq + fr) * g


def s_taiko(g, f0=58):
    n = int(1.8 * SR)
    b = sine(np.linspace(f0 * 1.6, f0, n), n) * env(n, 0.002, 0.6, 3)
    skin = band(noise(n), 100, 1200) * env(n, 0.001, 0.05, 5) * 0.5
    return (b + skin) * g


def s_punch(g):
    n = int(0.5 * SR)
    th = sine(np.linspace(170, 75, n), n) * env(n, 0.001, 0.1, 4.5)
    cr = band(noise(n), 600, 3500) * env(n, 0.0005, 0.035, 6)
    sn = band(noise(n), 3000, 9000) * env(n, 0.0005, 0.012, 6) * 0.5
    return (th * 1.2 + cr * 1.1 + sn) * g


def s_parry(g):
    n = int(0.25 * SR)
    return (band(noise(n), 1500, 6000) * env(n, 0.0005, 0.02, 6) * 0.9 + sine(np.linspace(260, 150, n), n) * env(n, 0.001, 0.04, 5) * 0.4) * g


def s_lowkick(g):
    n = int(0.9 * SR)
    sub = sine(np.linspace(110, 48, n), n) * env(n, 0.001, 0.25, 3.5)
    sm = band(noise(n), 400, 4000) * env(n, 0.0005, 0.05, 5) * 1.4
    snap = band(noise(n), 3000, 10000) * env(n, 0.0005, 0.02, 6) * 0.7
    return (sub * 1.3 + sm + snap) * g


def s_bell(g):
    n = int(2.2 * SR)
    out = np.zeros(n)
    for k, (f, a, d) in enumerate([(820, 1.0, 1.6), (2263, 0.45, 0.9), (4428, 0.25, 0.5), (1640, 0.2, 1.2)]):
        out += a * sine(f, n, k) * env(n, 0.001, d, 3)
    ding2 = np.zeros(n); off = int(0.32 * SR); ding2[off:] = out[:n - off] * 0.8
    return (out + ding2) * 0.35 * g


def s_rev_swell(dur):
    n = int(dur * SR)
    x = band(noise(n), 200, 6000) * np.linspace(0, 1, n) ** 3
    return x * 0.25


# ------------------------------------------------------------------ new voices
def s_grunt(g, f0=None):
    """short exhaled effort sound: pulsed glottal buzz through two formants"""
    dur = 0.16 + 0.08 * rng.random(); n = int(dur * SR)
    f0 = f0 or (105 + 30 * rng.random())
    f = f0 * (1.08 - 0.18 * np.linspace(0, 1, n))
    ph = np.cumsum(f) / SR
    buzz = (np.mod(ph, 1.0) < 0.35).astype(float) - 0.35
    breath = noise(n) * 0.5
    src = buzz * 0.8 + breath
    v = band(src, 350, 900) * 1.0 + band(src, 1100, 1900) * 0.55 + band(noise(n), 2500, 6000) * 0.12
    e = np.minimum(1, t_axis(n) / 0.012) * np.exp(-np.maximum(0, t_axis(n) - 0.03) * 14)
    return v * e * 0.5 * g


def s_push(g):
    n = int(0.3 * SR)
    thud = sine(np.linspace(120, 60, n), n) * env(n, 0.002, 0.08, 4) * 0.6
    cloth = band(noise(n), 400, 4000) * env(n, 0.004, 0.12, 4) * 0.35
    return (thud + cloth) * g


def s_throw(g):
    n = int(0.6 * SR)
    t = t_axis(n)
    w = band(noise(n), 200, 2500) * np.sin(np.pi * np.clip(t / 0.5, 0, 1)) ** 2 * 0.4
    return w * g


# ------------------------------------------------------------------ events
events = json.load(open(sys.argv[1]))
onlooker = []
pans = {'D': 0.0, 'L': 0.35, 'C': -0.3, 'R': 0.25, 'B': -0.35}
for e in events:
    t, g, typ = e['tOut'], e.get('gain', 1.0), e['type']
    if t >= CUT: continue
    pan = pans.get(str(e.get('who', 'D'))[:1].upper(), 0.0)
    if typ == 'step': place(s_step(g), t, 0.42, pan, 0.08)
    elif typ == 'whoosh': place(s_whoosh(e.get('dur', 0.25), e.get('pitch', 1.0)), t, 0.38 * g, 0.0, 0.1)
    elif typ == 'block': place(s_block(g), t, 0.9, -0.1, 0.22)
    elif typ == 'kick': place(s_kick(g), t, 1.0, 0.1, 0.3)
    elif typ == 'kickBody': place(s_block(g * 1.1), t, 1.0, 0.1, 0.25); place(s_push(0.6), t, 0.8, 0, 0.1)
    elif typ == 'punch': place(s_punch(g), t, 0.95, 0.1, 0.22)
    elif typ in ('parry', 'catch'): place(s_parry(g), t, 0.8, 0.0, 0.12)
    elif typ == 'lowkick': place(s_lowkick(g), t, 1.0, 0.1, 0.25)
    elif typ == 'fall': place(s_fall(g), t, 0.9, 0.2, 0.22)
    elif typ == 'slap': place(s_slap(g), t, 0.95, 0.2, 0.25)
    elif typ == 'push': place(s_push(g), t, 1.0, 0.0, 0.15)
    elif typ == 'throw': place(s_throw(g), t - 0.25, 0.8, 0.0, 0.1)
    elif typ == 'grunt':
        f0 = {'D': 100, 'L': 118, 'C': 128, 'R': 112, 'B': 96}.get(str(e.get('who', 'D'))[:1].upper(), 110)
        place(s_grunt(0.9, f0 * (0.95 + 0.1 * rng.random())), t, 0.9, pan, 0.15)
    elif typ == 'crowd': onlooker.append((t, g))

# Davi exhales on his own big strikes too (short, low)
for e in events:
    if e['type'] in ('kick', 'lowkick', 'push', 'throw') and e['tOut'] < CUT:
        place(s_grunt(0.7, 95), e['tOut'] - 0.04, 0.7, 0.0, 0.12)

tt = t_axis(N)
# ------------------------------------------------------------------ room: tone, fluorescent hum, onlookers
room = band(noise(N), 30, 300) * 0.035 + band(noise(N), 1500, 8000) * 0.004
hum = (np.sin(2 * np.pi * 120 * tt) + 0.3 * np.sin(2 * np.pi * 240 * tt)) * 0.0035
amb = room + hum
# a few people watching: sparse short reactions after big hits
for (t0, g) in onlooker:
    for k in range(int(2 + 3 * g)):
        tr = t0 + 0.08 + rng.random() * 0.35
        v = s_grunt(0.35 + 0.3 * rng.random(), 150 + 90 * rng.random())
        place(np.concatenate([v, v[::-1] * 0.4]), tr, 0.35 * g, rng.uniform(-0.8, 0.8), 0.5)
# subtle pulse (110 bpm low thump), rising a little towards the throw
t_throw = META.get('throw', CUT - 1.5)
beat = 60 / 110; tb = 0.9
while tb < CUT - 0.3:
    n = int(0.3 * SR); a = 0.16 + 0.12 * min(1, tb / t_throw)
    kd = sine(np.linspace(85, 42, n), n) * env(n, 0.002, 0.1, 4) * a
    i = int(tb * SR); m = min(n, N - i); amb[i:i + m] += kd[:m]
    tb += beat
L += amb; R += amb * 0.98

# ------------------------------------------------------------------ small room reverb (FFT convolution)
ir_n = int(0.55 * SR)
ir = noise(ir_n) * np.exp(-t_axis(ir_n) * 9.0)
for d, a in ((0.007, 0.7), (0.013, 0.5), (0.021, 0.4)):
    ir[int(d * SR)] += a * 3
ir = band(ir, 150, 6000); ir /= np.sqrt(np.sum(ir ** 2))
m = 1 << int(np.ceil(np.log2(N + ir_n)))
wet = np.fft.irfft(np.fft.rfft(rev_send, m) * np.fft.rfft(ir, m), m)[:N] * 0.4
L += wet; R += np.roll(wet, int(0.006 * SR))

# phone mic: roll off lows, slight presence
for ch in (L, R):
    ch[:] = band(ch, 70, 14000) + band(ch, 2000, 5000) * 0.15

# ------------------------------------------------------------------ cut to black + title tail
cut = int(CUT * SR)
fade = np.ones(N); fl = int(0.02 * SR); fade[cut:cut + fl] = np.linspace(1, 0, fl); fade[cut + fl:] = 0
L *= fade; R *= fade
for t0, g, f in [(CUT + 0.25, 1.0, 46), (CUT + 0.9, 0.45, 58)]:
    sig = s_taiko(g, f); i = int(t0 * SR); mm = min(len(sig), N - i)
    L[i:i + mm] += sig[:mm] * 0.22; R[i:i + mm] += sig[:mm] * 0.22
e0 = cut + int(0.25 * SR); ne = N - e0; te = t_axis(ne)
end = sum(a * np.sin(2 * np.pi * f * te + k) for k, (f, a) in enumerate([(73.4, 0.4), (110, 0.3), (146.8, 0.2), (220, 0.08)]))
end *= np.minimum(1, te / 0.6) * np.minimum(1, (ne - np.arange(ne)) / (0.6 * SR)) * 0.12
L[e0:] += end; R[e0:] += end * 0.98
fi = int(0.15 * SR); L[:fi] *= np.linspace(0, 1, fi); R[:fi] *= np.linspace(0, 1, fi)

st = np.stack([L, R], 1)
st = np.tanh(st * 1.8) / np.tanh(1.8)
st *= 0.89 / np.max(np.abs(st))
with wave.open(sys.argv[3], 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes((st * 32767).astype('<i2').tobytes())
print('ok, events:', len(events), 'duration', DUR)
