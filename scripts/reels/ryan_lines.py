"""Narration for a reel in the Ryan voice (owner's choice, 2026-12-17) from Qwen3-TTS, Apache-2.0, run on the CPU.

    python ryan_lines.py <model snapshot dir or glob> <lines.json> <out.wav> [s4,s6]

The optional last argument says only those lines again. The voice reads a line a little differently each time, and now
and then ContentSkills cannot find one in the take (4 of 21 runs on 2026-12-18). The workflow then says just the lines it
could not find and hands that take to voice.mjs with --shot, which keeps the lines it already has.

lines.json is [[shot id, text], ...] from build-storyboard.mjs. Each line is spoken on its own, with a 0.45 s pause
between lines; ContentSkills' voice.mjs then finds each line in the take and times the shots to it. Ryan is a stock
voice, not anyone's clone, and the narration never speaks as "I" (see ideas-app src/lib/reelPlan.ts).
"""
import glob
import json
import sys
import time

import numpy as np
import soundfile as sf
import torch
from qwen_tts import Qwen3TTSModel

GAP_SECONDS = 0.45


def main(model_glob: str, lines_path: str, out_path: str, only: str = "") -> None:
    snapshot = sorted(glob.glob(model_glob))[0]
    model = Qwen3TTSModel.from_pretrained(snapshot, device_map="cpu", dtype=torch.float32)
    with open(lines_path, encoding="utf-8") as f:
        lines = json.load(f)
    wanted = [i for i in only.split(",") if i]
    if wanted:
        lines = [line for line in lines if line[0] in wanted]
        if len(lines) != len(wanted):
            sys.exit(f"Not in lines.json: {sorted(set(wanted) - {line[0] for line in lines})}")
    parts, rate = [], None
    for shot_id, text in lines:
        started = time.time()
        wavs, rate = model.generate_custom_voice(text=text, language="English", speaker="ryan")
        wav = np.asarray(wavs[0], dtype=np.float32)
        parts += [wav, np.zeros(int(rate * GAP_SECONDS), np.float32)]
        print(shot_id, round(len(wav) / rate, 2), "s of speech in", round(time.time() - started, 1), "s", flush=True)
    sf.write(out_path, np.concatenate(parts), rate)


if __name__ == "__main__":
    main(*sys.argv[1:5])
