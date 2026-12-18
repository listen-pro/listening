"""One continuous reading per sentence. No inserted gaps and no spliced word tails."""
import json
import sys
from pathlib import Path

import numpy as np
import soundfile as sf
from kokoro_onnx import Kokoro

ROOT = Path(__file__).resolve().parent
MODEL = ROOT / "models" / "kokoro-v1.0.onnx"
VOICES = ROOT / "models" / "voices-v1.0.bin"


def main():
    jobs = json.loads(Path(sys.argv[1]).read_text())
    if not jobs:
        return
    if not MODEL.exists() or not VOICES.exists():
        raise SystemExit(f"missing Kokoro model files in {MODEL.parent}")
    tts = Kokoro(str(MODEL), str(VOICES))
    for job in jobs:
        samples, rate = tts.create(
            job["text"],
            voice=job["voice"],
            speed=1.0,
            lang=job["lang"],
        )
        peak = float(np.max(np.abs(samples)))
        if peak > 0.89:
            samples = samples * (0.89 / peak)
        wav = Path(job["wav"])
        wav.parent.mkdir(parents=True, exist_ok=True)
        sf.write(str(wav), samples, rate)
        print(f"kokoro {wav.name}", flush=True)


if __name__ == "__main__":
    main()
