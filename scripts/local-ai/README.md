# Local AI: reproduce the 2026-12-17 tests

Results and decisions: `source-of-truth/ai-workforce-and-shared-services.md`. These steps install
nothing system-wide; everything lives in one folder you can delete. Run them on the machine you want
to judge, never on a production server.

## Ollama + OpenCode (coding worker)

```bash
mkdir -p ~/local-ai && cd ~/local-ai
curl -L -o ollama.tar.zst https://ollama.com/download/ollama-linux-amd64.tar.zst   # macOS/Windows: the ollama.com installer
mkdir ollama && tar --zstd -xf ollama.tar.zst -C ollama                            # needs zstd
OLLAMA_MODELS=$PWD/models OLLAMA_MAX_LOADED_MODELS=1 OLLAMA_CONTEXT_LENGTH=32768 ./ollama/bin/ollama serve &
./ollama/bin/ollama pull qwen3:8b
npm install --prefix ./oc opencode-ai
```

Copy `opencode.ollama.json` here as `opencode.json` in a **throwaway copy** of a repository, then:

```bash
./oc/node_modules/.bin/opencode run --model ollama/qwen3:8b "<one small, checkable task>"
git diff   # judge the edit; run the repo's typecheck and tests
```

- **Pass:** the edit is correct, the checks pass, and it took under about 2 minutes.
- **On the 4-core CPU test machine it failed:** 22 minutes and a broken file.
- Set `OLLAMA_CONTEXT_LENGTH=32768`. OpenCode's first request is about 10,200 tokens. The 7B run on
  Ollama's default context printed its tool call as plain text. Whether the context alone caused that
  was not isolated.
- OpenCode gives up on a request after 5 minutes. If prompt reading is slower than about 35 tokens a
  second (check the `prompt processing ... tokens per second` lines in the Ollama log), the machine is
  too slow.

## Qwen3-TTS (voice)

```bash
python3 -m venv venv && . venv/bin/activate
pip install --index-url https://download.pytorch.org/whl/cpu torch torchaudio   # or the CUDA build on a GPU machine
pip install qwen-tts huggingface_hub
python -I -c "from huggingface_hub import snapshot_download as d; print(d('Qwen/Qwen3-TTS-12Hz-0.6B-CustomVoice'))"
python -I qwen3_tts_poc.py --model <the folder printed above> --out ./out
```

- Pass the local folder, not the Hub id. With `HF_HUB_OFFLINE=1`, transformers 4.57.3 fails while
  loading the tokenizer.
- The script prints seconds of work per second of audio. The 4-core CPU test machine took 3.5–4.2.
- Listen to the files before judging them. The script never clones a voice; cloning needs the
  speaker's written consent (see the source-of-truth document, section 3.4).
