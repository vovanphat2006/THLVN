#!/usr/bin/env python3
"""Chép lời theo từng từ (Whisper) và ước lượng BPM.

Dùng:  .venv-whisper/bin/python transcribe.py input/song.mp3 src/sync.json [vi]
Ra file JSON: {"words":[{"w","s","e"}], "bpm": float, "offset": float}
Không dùng av/PyAV để giải mã (tránh lỗi metadata_errors): chuyển WAV bằng ffmpeg rồi đọc bằng numpy.
"""
import json
import subprocess
import sys
import tempfile
import wave

import numpy as np
from faster_whisper import WhisperModel

src = sys.argv[1]
dst = sys.argv[2]
lang = sys.argv[3] if len(sys.argv) > 3 else "vi"
model_name = sys.argv[4] if len(sys.argv) > 4 else "small"

with tempfile.NamedTemporaryFile(suffix=".wav") as tmp:
    subprocess.run(
        ["ffmpeg", "-y", "-loglevel", "error", "-i", src, "-ar", "16000", "-ac", "1", tmp.name],
        check=True,
    )
    w = wave.open(tmp.name)
    audio = (
        np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float32)
        / 32768.0
    )

model = WhisperModel(model_name, device="cpu", compute_type="int8")
segments, info = model.transcribe(audio, language=lang, word_timestamps=True)
words = []
for seg in segments:
    for x in seg.words:
        words.append({"w": x.word.strip(), "s": round(x.start, 2), "e": round(x.end, 2)})

# Ước lượng BPM bằng độ tăng năng lượng (onset) và lưới nhịp
sr, hop = 16000, 320
env = np.abs(audio)
n = len(env) // hop
env = env[: n * hop].reshape(n, hop).mean(1)
d = np.maximum(np.diff(env, prepend=env[0]), 0)
fps = sr / hop
best = None
for bpm in np.arange(60, 180, 0.5):
    p = 60 / bpm * fps
    idx = np.arange(0, len(d), p).astype(int)
    idx = idx[idx < len(d)]
    score = d[idx].sum() / max(len(idx), 1)
    if best is None or score > best[0]:
        best = (score, bpm)
bpm = float(best[1])
p = 60 / bpm * fps
offs = [(d[np.arange(o, len(d), p).astype(int)].sum(), o) for o in range(int(p))]
offset = max(offs)[1] / fps

json.dump(
    {"words": words, "bpm": bpm, "offset": float(offset)},
    open(dst, "w"),
    ensure_ascii=False,
    indent=1,
)
print(f"Duration {info.duration:.1f}s | {len(words)} từ | BPM {bpm}")
for i, x in enumerate(words):
    print(i, x["w"], x["s"], x["e"])
