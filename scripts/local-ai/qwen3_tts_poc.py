"""Qwen3-TTS proof of concept: make narration on a CPU and time it.

Run inside an isolated venv (see scripts/local-ai/README.md):
    python -I qwen3_tts_poc.py --out ./out --model Qwen/Qwen3-TTS-12Hz-0.6B-CustomVoice

It writes one WAV per sample line and prints, for each, how long the audio is,
how long it took to make, and the real-time factor (seconds of work per second
of audio; below 1.0 is faster than real time). Nothing here clones a voice:
voice cloning needs the speaker's documented permission first
(source-of-truth/ai-workforce-and-shared-services.md, Voice).
"""

import argparse
import os
import time

import soundfile as sf
import torch
from qwen_tts import Qwen3TTSModel

SAMPLES = [
    ("English", "Welcome. Whatever today has held, you are not walking through it alone."),
    ("English", "Record what you know in your own words. We will find the moments worth sharing, "
                "add the captions, and get them ready to post."),
    ("Spanish", "Bienvenido. Hoy damos gracias por cada persona que sirve a su comunidad."),
]


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--model", default="Qwen/Qwen3-TTS-12Hz-0.6B-CustomVoice")
    ap.add_argument("--speaker", default=None, help="Defaults to the model's first supported speaker.")
    ap.add_argument("--out", default="./out")
    ap.add_argument("--threads", type=int, default=os.cpu_count() or 4)
    args = ap.parse_args()

    torch.set_num_threads(args.threads)
    os.makedirs(args.out, exist_ok=True)

    t0 = time.time()
    model = Qwen3TTSModel.from_pretrained(args.model, device_map="cpu", dtype=torch.float32)
    print(f"load {time.time() - t0:.1f}s")

    speakers = model.get_supported_speakers()
    speaker = args.speaker or speakers[0]
    print("speakers:", speakers)
    print("using speaker:", speaker)

    for i, (lang, text) in enumerate(SAMPLES):
        t = time.time()
        wavs, sr = model.generate_custom_voice(text=text, language=lang, speaker=speaker)
        took = time.time() - t
        secs = len(wavs[0]) / sr
        path = os.path.join(args.out, f"sample_{i}_{lang.lower()}.wav")
        sf.write(path, wavs[0], sr)
        print(f"{path}: {secs:.1f}s audio in {took:.1f}s (RTF {took / secs:.2f}), {len(text)} chars")


if __name__ == "__main__":
    main()
