# Builds android/app/src/main/res/raw/adhan.wav: a calm, warm chime used as the
# Adhan alert sound for prayer notifications. 16 bit PCM WAV, mono, 22050 Hz.
# Run again with: python3 scripts/make-adhan-chime.py
import math, struct, wave, os

RATE = 22050

# (frequency Hz, start seconds, length seconds, loudness)
# A gentle phrase in the Hijaz mood (D, E flat, F sharp, G, A), ending on a soft low D.
NOTES = [
    (293.66, 0.00, 1.30, 0.80),  # D4
    (311.13, 0.85, 0.70, 0.70),  # Eb4
    (369.99, 1.45, 1.40, 0.85),  # F#4
    (392.00, 2.55, 0.60, 0.70),  # G4
    (440.00, 3.05, 1.60, 0.90),  # A4
    (392.00, 4.35, 0.55, 0.70),  # G4
    (369.99, 4.80, 0.90, 0.75),  # F#4
    (311.13, 5.55, 0.60, 0.65),  # Eb4
    (293.66, 6.05, 2.40, 0.90),  # D4
    (146.83, 6.05, 2.40, 0.45),  # D3 underneath
]
TOTAL = 8.6

def voice(freq, length, t):
    # Soft bell/ney like tone: a few harmonics that fade at different speeds, light vibrato.
    env_attack = 0.06
    if t < env_attack:
        env = t / env_attack
    else:
        env = math.exp(-(t - env_attack) * 1.6 / max(length, 0.3))
    vib = 1.0 + 0.004 * math.sin(2 * math.pi * 5.0 * t) * min(1.0, t / 0.4)
    f = freq * vib
    s = (1.00 * math.sin(2 * math.pi * f * t)
         + 0.35 * math.sin(2 * math.pi * 2 * f * t) * math.exp(-t * 1.2)
         + 0.12 * math.sin(2 * math.pi * 3 * f * t) * math.exp(-t * 2.0)
         + 0.05 * math.sin(2 * math.pi * 4 * f * t) * math.exp(-t * 3.0))
    tail = max(0.0, min(1.0, (length - t) / 0.08)) if t > length - 0.08 else 1.0
    return s * env * tail

n = int(RATE * TOTAL)
buf = [0.0] * n
for freq, start, length, amp in NOTES:
    s0 = int(start * RATE)
    for i in range(int(length * RATE)):
        j = s0 + i
        if j >= n:
            break
        buf[j] += amp * voice(freq, length, i / RATE)

# Simple warm reverb from a few delayed copies.
wet = list(buf)
for delay, gain in ((0.071, 0.28), (0.113, 0.22), (0.167, 0.16), (0.229, 0.11)):
    d = int(delay * RATE)
    for j in range(d, n):
        wet[j] += gain * buf[j - d]

peak = max(abs(x) for x in wet) or 1.0
scale = 0.85 * 32767 / peak
fade = int(0.25 * RATE)
out = []
for j, x in enumerate(wet):
    g = 1.0
    if j > n - fade:
        g = (n - j) / fade
    out.append(int(max(-32767, min(32767, x * scale * g))))

path = os.path.join(os.path.dirname(__file__), "..", "android", "app", "src", "main", "res", "raw", "adhan.wav")
with wave.open(path, "wb") as w:
    w.setnchannels(1)
    w.setsampwidth(2)
    w.setframerate(RATE)
    w.writeframes(struct.pack("<%dh" % len(out), *out))
print("wrote", os.path.normpath(path))
