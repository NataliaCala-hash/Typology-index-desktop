import argparse
import asyncio
import hashlib
import json
import sys
from pathlib import Path

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")

DEFAULT_VOICES = {
    "fr": "fr-FR-DeniseNeural",
    "es": "es-ES-ElviraNeural",
    "de": "de-DE-KatjaNeural",
    "it": "it-IT-ElsaNeural",
    "pt": "pt-BR-FranciscaNeural",
    "ja": "ja-JP-NanamiNeural",
    "ko": "ko-KR-SunHiNeural",
    "zh": "zh-CN-XiaoxiaoNeural",
    "ar": "ar-SA-ZariyahNeural",
    "hi": "hi-IN-SwaraNeural",
    "ru": "ru-RU-SvetlanaNeural",
    "en": "en-US-JennyNeural",
}


def resolve_voice(lang: str, voice: str | None) -> tuple[str, str]:
    short_lang = (lang or "fr").split("-")[0].lower()
    if voice and voice.strip():
        return short_lang, voice.strip()
    return short_lang, DEFAULT_VOICES.get(short_lang, "fr-FR-DeniseNeural")


async def run_edge_tts(text: str, voice: str, out_path: Path) -> bool:
    try:
        import edge_tts

        comm = edge_tts.Communicate(text=text, voice=voice)
        await comm.save(str(out_path))
        return out_path.exists() and out_path.stat().st_size > 0
    except Exception:
        return False


def run_gtts(text: str, short_lang: str, out_path: Path) -> bool:
    try:
        from gtts import gTTS

        tts = gTTS(text=text, lang=short_lang, slow=False)
        tts.save(str(out_path))
        return out_path.exists() and out_path.stat().st_size > 0
    except Exception:
        return False


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--text", default="")
    parser.add_argument("--lang", default="fr")
    parser.add_argument("--voice", nargs="?", const="", default="")
    parser.add_argument("--cache-dir", default="cache/tts")
    parser.add_argument("--stdin-json", action="store_true")
    args = parser.parse_args()

    text = args.text
    lang = args.lang
    voice = args.voice
    cache_dir_str = args.cache_dir

    if args.stdin_json:
        raw = sys.stdin.read()
        data = json.loads(raw or "{}")
        text = str(data.get("text") or "")
        lang = str(data.get("lang") or "fr")
        voice = str(data.get("voice") or "")
        cache_dir_str = str(data.get("cacheDir") or cache_dir_str)

    text = text.strip()
    if not text:
        print(json.dumps({"ok": False, "error": "Empty text"}))
        return 1

    short_lang, voice_name = resolve_voice(lang, voice)
    cache_dir = Path(cache_dir_str)
    cache_dir.mkdir(parents=True, exist_ok=True)

    digest = hashlib.sha256(f"{short_lang}|{voice_name}|{text}".encode("utf-8")).hexdigest()[:16]
    out_file = cache_dir / f"{short_lang}_{digest}.mp3"

    if out_file.exists() and out_file.stat().st_size > 0:
        print(json.dumps({
            "ok": True,
            "filePath": str(out_file.resolve()),
            "audioUrl": out_file.resolve().as_uri(),
            "voiceUsed": voice_name,
            "engine": "cache"
        }))
        return 0

    if asyncio.run(run_edge_tts(text, voice_name, out_file)):
        print(json.dumps({
            "ok": True,
            "filePath": str(out_file.resolve()),
            "audioUrl": out_file.resolve().as_uri(),
            "voiceUsed": voice_name,
            "engine": "edge-tts"
        }))
        return 0

    if run_gtts(text, short_lang, out_file):
        print(json.dumps({
            "ok": True,
            "filePath": str(out_file.resolve()),
            "audioUrl": out_file.resolve().as_uri(),
            "voiceUsed": short_lang,
            "engine": "gtts"
        }))
        return 0

    print(json.dumps({
        "ok": False,
        "error": "Failed to synthesize audio with edge-tts or gTTS. Install in typology-tts with: pip install edge-tts gTTS"
    }))
    return 1


if __name__ == "__main__":
    sys.exit(main())