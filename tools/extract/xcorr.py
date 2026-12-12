"""Normalized cross-correlation of candidate wavs vs reference (mono 22050). Prints best lag and peak NCC."""
import sys, wave, numpy as np
def rd(p):
    w = wave.open(p); x = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float64); return x / (np.abs(x).max() + 1e-9)
ref = rd(sys.argv[1])
for c in sys.argv[2:]:
    t = rd(c); n = len(ref) + len(t)
    F = np.fft.rfft(ref, 2 ** int(np.ceil(np.log2(n)))); G = np.fft.rfft(t, len(F) * 2 - 2)
    cc = np.fft.irfft(F * np.conj(G))[:len(ref) - len(t) + 1]
    win = np.sqrt(np.convolve(ref ** 2, np.ones(len(t)), "valid")) * np.sqrt((t ** 2).sum())
    ncc = cc / (win + 1e-9); k = int(np.argmax(ncc))
    print(f"{c}: peak NCC {ncc[k]:.3f} at {k/22050:.3f}s in reference")
