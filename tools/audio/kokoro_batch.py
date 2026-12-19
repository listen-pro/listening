"""One continuous reading per sentence. No inserted gaps and no spliced word tails."""
import json
import re
import sys
from pathlib import Path

import numpy as np
import soundfile as sf
from kokoro_onnx import Kokoro

# espeak reduces "will" to unstressed wɪl in running speech. Kokoro turns that
# reduced vowel into noise, so the word is unintelligible. A full vowel is clear.
_UNSTRESSED_WILL = re.compile(r"(?<![ˈ\w])wɪl(?![\w])")
# Kokoro turns the t of "what" plus the d of "do" into an s-like burst, so
# "what do" sounds like "what's". A tap joined to the oo of "do" has no burst.
# A space before that oo makes Kokoro drop a gap on the tail of "what".
_WHAT_DO = re.compile(r"w[ˈˌ]*([ʌɒɑɔə])t\s+d[ˈˌ]*uː")


def clarify_phonemes(phonemes):
    phonemes = _UNSTRESSED_WILL.sub("wˈɪl", phonemes)
    return _WHAT_DO.sub(r"wˈ\1ɾˈuː", phonemes)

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
        phonemes = clarify_phonemes(tts.tokenizer.phonemize(job["text"], job["lang"]))
        samples, rate = tts.create(
            phonemes,
            voice=job["voice"],
            speed=1.0,
            lang=job["lang"],
            is_phonemes=True,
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
