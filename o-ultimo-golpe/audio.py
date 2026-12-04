"""Procedural sound design for "O Último Golpe".
Reads events.json (exported from the choreography, times already in output
seconds) and writes a 48 kHz stereo WAV: arena ambience, crowd, footsteps,
whooshes, impacts, fall, cinematic drone/hits and the final cut to black.
usage: python3 audio.py events.json meta.json out.wav
"""
import json, sys, wave
import numpy as np

SR = 48000
META = json.load(open(sys.argv[2]))
DUR = META['duration']
CUT = META['cut']
N = int(SR * DUR)
rng = np.random.default_rng(7)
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
    e = np.minimum(1, t / max(a, 1e-4)) * np.exp(-np.maximum(0, t - a) * curve / max(d, 1e-4))
    return e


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


# ------------------------------------------------------------------ one-shots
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


# ------------------------------------------------------------------ helpers from meta
dips = META['dips']
def speed_arr(t):
    s = np.ones_like(t)
    for d in dips:
        a, b, v, e = d['a'], d['b'], d['s'], d['edge']
        w = np.clip(np.minimum((t - (a - e)) / e, ((b + e) - t) / e), 0, 1)
        w = w * w * (3 - 2 * w)
        s *= 1 + (v - 1) * w
    return s
def in_slow(t):
    return any(d['a'] - 0.05 <= t <= d['b'] + 0.05 and d['b'] - d['a'] > 0.3 for d in dips)
cards = META['cards']
rounds = META['rounds']
t_kick = META['tK']
T3 = META['T3']

# ------------------------------------------------------------------ events
events = json.load(open(sys.argv[1]))
crowd_hits = []
for e in events:
    t, g, typ = e['tOut'], e.get('gain', 1.0), e['type']
    pan = -0.2 if e.get('who') == 'D' else 0.2
    if typ == 'step': place(s_step(g), t, 0.5, pan, 0.12)
    elif typ == 'whoosh':
        place(s_whoosh(e.get('dur', 0.3) * (1.7 if in_slow(t) else 1.0), e.get('pitch', 1.0) * (0.8 if in_slow(t) else 1.0)), t, 0.45 * g, 0.0, 0.15)
    elif typ == 'cloth': place(s_cloth(g), t, 0.55, 0.0, 0.1)
    elif typ == 'block': place(s_block(g), t, 0.95, -0.1, 0.35)
    elif typ == 'kick': place(s_kick(g), t, 1.0, 0.1, 0.45)
    elif typ == 'kickBody': place(s_block(g * 1.1) + 0 * 0, t, 1.0, 0.1, 0.4); place(s_taiko(0.35, 70), t, 0.5, 0, 0.4)
    elif typ == 'punch': place(s_punch(g), t, 0.95, 0.1, 0.35)
    elif typ in ('parry', 'catch'): place(s_parry(g), t, 0.8, 0.0, 0.2)
    elif typ == 'lowkick': place(s_lowkick(g), t, 1.0, 0.1, 0.4); place(s_taiko(0.4, 60), t, 0.5, 0, 0.4)
    elif typ == 'fall': place(s_fall(g), t, 0.85, 0.25, 0.35)
    elif typ == 'slap': place(s_slap(g), t, 0.8, 0.25, 0.35)
    elif typ == 'pivot': place(s_pivot(g), t, 0.5, -0.1, 0.1)
    elif typ == 'bell': place(s_bell(g), t, 0.9, 0.0, 0.5)
    elif typ == 'cardhit':
        place(s_taiko(1.0, 48), t, 0.85, 0, 0.6); place(s_rev_swell(0.5), t - 0.5, 0.8, 0, 0.3)
    elif typ == 'endhit': pass
    elif typ == 'crowd': crowd_hits.append((t, g, e.get('dur', 1.5)))

# ------------------------------------------------------------------ music bed
tt = t_axis(N)
# intro hits
for t0, g, f in [(0.32, 0.7, 58), (1.02, 0.55, 65), (1.98, 0.6, 52), (2.95, 0.9, 46)]:
    place(s_taiko(g, f), t0, 1.0, 0, 0.5)
place(s_rev_swell(0.6), 2.35, 0.9, 0, 0.3)
# drone (fifth), swells into the final kick
drone = (np.sin(2 * np.pi * 55 * tt) + 0.55 * np.sin(2 * np.pi * 82.4 * tt + 0.4) + 0.25 * np.sin(2 * np.pi * 110.3 * tt)) * (0.75 + 0.25 * np.sin(2 * np.pi * 0.23 * tt))
dg = 0.05 + 0.03 * np.clip((tt - 2) / 6, 0, 1) + 0.03 * np.clip((tt - T3) / 6, 0, 1) + 0.06 * np.exp(-np.abs(tt - t_kick) * 1.5)
music = drone * dg
# battle drums under rounds 1 and 2 (110 bpm), muted in slow motion and cards
beat = 60 / 110
drums = np.zeros(N)
for r in rounds[:2]:
    k = 0; t0 = r['t0'] + 0.6
    while t0 + k * beat / 2 < r['t1'] - 0.1:
        tb = t0 + k * beat / 2
        step = k % 8
        if step in (0, 3, 4, 6):
            n = int(0.35 * SR); kd = sine(np.linspace(95, 45, n), n) * env(n, 0.001, 0.12, 4) * (0.5 if step == 0 else 0.32)
            i = int(tb * SR); m = min(n, N - i); drums[i:i + m] += kd[:m]
        if step in (2, 6):
            n = int(0.12 * SR); sh = band(noise(n), 4000, 11000) * env(n, 0.001, 0.03, 5) * 0.07
            i = int(tb * SR); m = min(n, N - i); drums[i:i + m] += sh[:m]
        k += 1
# final round: slower heartbeat that speeds up into the spin kick
tb = T3 + 0.8; per = 0.85
while tb < t_kick - 0.6:
    for off, a in ((0, 0.45), (0.17, 0.3)):
        n = int(0.3 * SR); hb = sine(np.linspace(70, 40, n), n) * env(n, 0.002, 0.1, 4) * a
        i = int((tb + off) * SR); m = min(n, N - i); drums[i:i + m] += hb[:m]
    tb += per; per = max(0.48, per * 0.95)
music += drums
# riser into the spin kick
i0, i1 = int((t_kick - 0.95) * SR), int(t_kick * SR)
n = i1 - i0
rise = band(noise(n), 300, 7000) * np.linspace(0, 1, n) ** 2.5 * 0.22
rise += sine(np.geomspace(180, 900, n), n) * np.linspace(0, 1, n) ** 3 * 0.06
music[i0:i1] += rise
place(s_taiko(0.8, 50), t_kick, 0.8, 0, 0.6)
# resolving low chord on the final close-up
c0 = int((T3 + 10.35) * SR); n = int(CUT * SR) - c0
tc = t_axis(n)
chord = sum(a * np.sin(2 * np.pi * f * tc) for f, a in [(73.4, 0.5), (110, 0.35), (146.8, 0.25), (174.6, 0.12)])
music[c0:c0 + n] += chord * np.minimum(1, tc / 0.8) * 0.12
L += music; R += music * 0.97

# ------------------------------------------------------------------ ambience + crowd
room = band(noise(N), 25, 220) * 0.05
murmur_l = band(noise(N), 250, 2200); murmur_r = band(noise(N), 250, 2200)
mod = 0.6 + 0.4 * np.abs(np.sin(2 * np.pi * 0.31 * tt) * np.sin(2 * np.pi * 0.13 * tt + 1))
crowd_g = 0.03 * mod + 0.012 * np.clip((tt - T3) / 4, 0, 1)
for (t0, g, w) in crowd_hits + [(t_kick + 0.1, 1.2, 1.6), (META['slap'] + 0.05, 1.3, 1.8)]:
    crowd_g = crowd_g + 0.09 * g * np.clip((tt - t0) / 0.25, 0, 1) * np.exp(-np.maximum(0, tt - t0 - 0.3) / w)
ooh = band(noise(N), 350, 900) * 0.6 * np.clip((tt - t_kick) / 0.2, 0, 1) * np.exp(-np.maximum(0, tt - t_kick - 0.3) / 0.9) * 0.08
amb_l = room + murmur_l * crowd_g + ooh; amb_r = room + murmur_r * crowd_g + ooh
# claps after the fall
for k in range(260):
    tcl = META['slap'] + 0.1 + rng.random() * 1.6
    nn = int(0.03 * SR)
    clap = band(noise(nn), 900, 5000) * env(nn, 0.0005, 0.01, 5) * (0.02 + 0.03 * rng.random())
    place(clap, tcl, 1.0, rng.uniform(-0.8, 0.8), 0.3)
L += amb_l; R += amb_r

# ------------------------------------------------------------------ arena reverb (FFT convolution)
ir_n = int(1.4 * SR)
ir = noise(ir_n) * np.exp(-t_axis(ir_n) * 4.2)
ir = band(ir, 120, 5000); ir /= np.sqrt(np.sum(ir ** 2))
m = 1 << int(np.ceil(np.log2(N + ir_n)))
wet = np.fft.irfft(np.fft.rfft(rev_send, m) * np.fft.rfft(ir, m), m)[:N] * 0.55
L += wet; R += np.roll(wet, int(0.011 * SR))

# ------------------------------------------------------------------ slow-motion muffle, round cards, cut to black
slow = 1 - speed_arr(tt)
for d in dips:
    if d['b'] - d['a'] < 0.3: slow[(tt > d['a'] - 0.2) & (tt < d['b'] + 0.2)] = 0  # hit-stops are too short to muffle
card_w = np.zeros(N)
for c in cards:
    if c['kind'] != 'round': continue
    card_w = np.maximum(card_w, np.clip(np.minimum((tt - c['t0']) / 0.05, (c['t1'] + 0.3 - tt) / 0.3), 0, 1))
mf = np.clip(slow * 0.6 + card_w * 0.75, 0, 0.9)
for ch in (L, R):
    muff = band(ch, None, 700)
    ch[:] = ch * (1 - mf) + muff * mf * (1 - card_w * 0.5)
# sting on the final cut, then the end-card music
n = int(0.2 * SR)
sting = sine(np.linspace(70, 40, n), n) * env(n, 0.002, 0.15, 3) * 0.5
cut = int(CUT * SR)
fade = np.ones(N); fl = int(0.015 * SR); fade[cut:cut + fl] = np.linspace(1, 0, fl); fade[cut + fl:] = 0
L *= fade; R *= fade
m = min(n, N - cut); L[cut:cut + m] += sting[:m]; R[cut:cut + m] += sting[:m]
e0 = cut + int(0.1 * SR); ne = N - e0; te = t_axis(ne)
end = sum(a * np.sin(2 * np.pi * f * te + k) for k, (f, a) in enumerate([(73.4, 0.4), (110, 0.3), (146.8, 0.22), (185, 0.16), (220, 0.1)]))
end *= np.minimum(1, te / 1.0) * np.minimum(1, (ne - np.arange(ne)) / (0.8 * SR)) * 0.14
L[e0:] += end; R[e0:] += end * 0.98
place_t = CUT + 0.15
for t0, g, f in [(place_t, 1.0, 44), (place_t + 1.1, 0.5, 58)]:
    sig = s_taiko(g, f); i = int(t0 * SR); mm = min(len(sig), N - i)
    L[i:i + mm] += sig[:mm] * 0.6; R[i:i + mm] += sig[:mm] * 0.6
# applause tail under the end card
for k in range(320):
    tcl = CUT + 0.2 + rng.random() * (DUR - CUT - 0.6)
    nn = int(0.03 * SR); i = int(tcl * SR)
    clap = band(noise(nn), 900, 5000) * env(nn, 0.0005, 0.01, 5) * (0.008 + 0.014 * rng.random()) * max(0, 1 - (tcl - CUT) / (DUR - CUT))
    p = rng.uniform(-0.8, 0.8); L[i:i + nn] += clap * np.sqrt(0.5 * (1 - p)); R[i:i + nn] += clap * np.sqrt(0.5 * (1 + p))
# fade in / out
fi = int(0.3 * SR); L[:fi] *= np.linspace(0, 1, fi); R[:fi] *= np.linspace(0, 1, fi)
fo = int(0.6 * SR); L[-fo:] *= np.linspace(1, 0, fo); R[-fo:] *= np.linspace(1, 0, fo)

# ------------------------------------------------------------------ master
st = np.stack([L, R], 1)
st = np.tanh(st * 1.4) / np.tanh(1.4)
st *= 0.89 / np.max(np.abs(st))
with wave.open(sys.argv[3], 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes((st * 32767).astype('<i2').tobytes())
print('ok, events:', len(events), 'duration', DUR, 'kick at', round(t_kick, 3))
