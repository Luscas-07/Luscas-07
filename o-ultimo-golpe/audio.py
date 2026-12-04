"""Procedural sound design for "O Último Golpe".
Reads events.json (exported from the choreography, times already in output
seconds) and writes a 48 kHz stereo WAV: arena ambience, crowd, footsteps,
whooshes, impacts, fall, cinematic drone/hits and the final cut to black.
usage: python3 audio.py events.json out.wav
"""
import json, sys, wave
import numpy as np

SR = 48000
DUR = 12.0
CUT = 11.8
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


# ------------------------------------------------------------------ events
events = json.load(open(sys.argv[1]))
t_kick = next(e['tOut'] for e in events if e['type'] == 'kick')
t_block = next(e['tOut'] for e in events if e['type'] == 'block')
for e in events:
    t, g, typ = e['tOut'], e.get('gain', 1.0), e['type']
    pan = -0.2 if e.get('who') == 'D' else 0.2
    if typ == 'step': place(s_step(g), t, 0.5, pan, 0.12)
    elif typ == 'whoosh':
        place(s_whoosh(e.get('dur', 0.3) * (1.6 if t > 7.8 else 1.0), e.get('pitch', 1.0)), t, 0.45 * g, 0.0, 0.15)
    elif typ == 'cloth': place(s_cloth(g), t, 0.55, 0.0, 0.1)
    elif typ == 'block': place(s_block(g), t, 0.95, -0.1, 0.35)
    elif typ == 'kick': place(s_kick(g), t, 1.0, 0.1, 0.45)
    elif typ == 'fall': place(s_fall(g), t, 0.85, 0.25, 0.35)
    elif typ == 'slap': place(s_slap(g), t, 0.8, 0.25, 0.35)
    elif typ == 'pivot': place(s_pivot(g), t, 0.5, -0.1, 0.1)

# ------------------------------------------------------------------ music bed
tt = t_axis(N)
# opening hits
place(s_taiko(0.9), 0.32, 0.7, 0, 0.5)
place(s_taiko(0.6, 65), 1.02, 0.55, 0, 0.5)
place(s_taiko(0.5, 52), 1.98, 0.6, 0, 0.5)
place(s_taiko(0.8, 50), t_kick, 0.8, 0, 0.6)
# drone (fifth), swells into the kick, drops out on the cut
drone = (np.sin(2 * np.pi * 55 * tt) + 0.55 * np.sin(2 * np.pi * 82.4 * tt + 0.4) + 0.25 * np.sin(2 * np.pi * 110.3 * tt)) * (0.75 + 0.25 * np.sin(2 * np.pi * 0.23 * tt))
dg = 0.05 + 0.05 * np.clip((tt - 2) / 6, 0, 1) + 0.06 * np.exp(-np.abs(tt - t_kick) * 1.5)
L += drone * dg; R += drone * dg * 0.97
# riser into the spin kick
r0, r1 = t_kick - 0.95, t_kick
i0, i1 = int(r0 * SR), int(r1 * SR)
n = i1 - i0
rise = band(noise(n), 300, 7000) * np.linspace(0, 1, n) ** 2.5 * 0.22
rise += sine(np.geomspace(180, 900, n), n) * np.linspace(0, 1, n) ** 3 * 0.06
L[i0:i1] += rise; R[i0:i1] += rise
# resolving low chord on the close-up
c0 = int(10.35 * SR); n = N - c0
tc = t_axis(n)
chord = sum(a * np.sin(2 * np.pi * f * tc) for f, a in [(73.4, 0.5), (110, 0.35), (146.8, 0.25), (174.6, 0.12)])
chord *= np.minimum(1, tc / 0.8) * 0.12
L[c0:] += chord; R[c0:] += chord

# ------------------------------------------------------------------ ambience + crowd
room = band(noise(N), 25, 220) * 0.05
murmur_l = band(noise(N), 250, 2200); murmur_r = band(noise(N), 250, 2200)
mod = 0.6 + 0.4 * np.abs(np.sin(2 * np.pi * 0.31 * tt) * np.sin(2 * np.pi * 0.13 * tt + 1))
crowd_g = 0.03 * mod
# reactions: gasp at the block, roar at the kick and fall
for (t0, a, w) in [(t_block + 0.05, 0.05, 0.9), (t_kick + 0.1, 0.11, 1.6), (10.3, 0.12, 1.8)]:
    crowd_g = crowd_g + a * np.clip((tt - t0) / 0.25, 0, 1) * np.exp(-np.maximum(0, tt - t0 - 0.3) / w)
ooh = band(noise(N), 350, 900) * 0.6 * np.clip((tt - t_kick) / 0.2, 0, 1) * np.exp(-np.maximum(0, tt - t_kick - 0.3) / 0.9) * 0.08
L += room + murmur_l * crowd_g + ooh; R += room + murmur_r * crowd_g + ooh
# claps after the fall
for k in range(260):
    tcl = 10.35 + rng.random() * 1.4
    nn = int(0.03 * SR)
    clap = band(noise(nn), 900, 5000) * env(nn, 0.0005, 0.01, 5) * (0.02 + 0.03 * rng.random())
    place(clap, tcl, 1.0, rng.uniform(-0.8, 0.8), 0.3)

# ------------------------------------------------------------------ arena reverb (FFT convolution)
ir_n = int(1.4 * SR)
ir = noise(ir_n) * np.exp(-t_axis(ir_n) * 4.2)
ir = band(ir, 120, 5000); ir /= np.sqrt(np.sum(ir ** 2))
m = 1 << int(np.ceil(np.log2(N + ir_n)))
wet = np.fft.irfft(np.fft.rfft(rev_send, m) * np.fft.rfft(ir, m), m)[:N] * 0.55
L += wet; R += np.roll(wet, int(0.011 * SR))

# ------------------------------------------------------------------ slow-motion muffle + cut to black
def speed(t):
    dips = [(4.915, 5.02, 0.06, 0.02), (7.86, 8.80, 0.36, 0.12)]
    s = np.ones_like(t)
    for a, b, v, e in dips:
        w = np.clip(np.minimum((t - (a - e)) / e, ((b + e) - t) / e), 0, 1)
        w = w * w * (3 - 2 * w)
        s *= 1 + (v - 1) * w
    return s
slow = 1 - speed(tt)
slow[np.abs(tt - 4.97) < 0.2] = 0  # hit-stop is too short to muffle
for ch in (L, R):
    muff = band(ch, None, 900)
    ch[:] = ch * (1 - slow * 0.6) + muff * slow * 0.6
# final sting exactly on the cut, then black
n = int(0.2 * SR)
sting = sine(np.linspace(70, 40, n), n) * env(n, 0.002, 0.15, 3) * 0.5
cut = int(CUT * SR)
fade = np.ones(N); fade[cut:cut + int(0.015 * SR)] = np.linspace(1, 0, int(0.015 * SR)); fade[cut + int(0.015 * SR):] = 0
L *= fade; R *= fade
L[cut:cut + n] += sting[:N - cut] * np.linspace(1, 0, min(n, N - cut)); R[cut:cut + n] += sting[:N - cut] * np.linspace(1, 0, min(n, N - cut))
# fade in
fi = int(0.3 * SR); L[:fi] *= np.linspace(0, 1, fi); R[:fi] *= np.linspace(0, 1, fi)

# ------------------------------------------------------------------ master
st = np.stack([L, R], 1)
st = np.tanh(st * 1.4) / np.tanh(1.4)
st *= 0.89 / np.max(np.abs(st))
with wave.open(sys.argv[2], 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes((st * 32767).astype('<i2').tobytes())
print('peak ok, events:', len(events), 'kick at', round(t_kick, 3), 'block at', round(t_block, 3))
