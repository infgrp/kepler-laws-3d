"""해설 음성(mp3)을 Azure TTS 로 만든다.

사용법:  py -3.12 make_voice.py            (바뀐 대본만 다시 만든다)
         py -3.12 make_voice.py --all      (전부 다시 만든다)

대본은 js/narration.json 의 say(읽는 글, 없으면 text)이다. text 는 화면 자막. 한 항목 = 한 단계.
환경변수 AZURE_SUBSCRIPTION_KEY, AZURE_SERVICE_REGION 이 필요하다. 키는 만들 때만 쓰고 페이지·저장소에는 들어가지 않는다.
결과: audio/step00.mp3 …, audio/manifest.json (대본 해시 → 바뀐 것만 다시 만들기)
"""
import hashlib
import json
import os
import sys
import time
import urllib.request
from pathlib import Path
from xml.sax.saxutils import escape

VOICE = "ko-KR-HyunsuMultilingualNeural"
RATE = "0%"


def tts(text: str, out: Path) -> None:
    key, region = os.environ["AZURE_SUBSCRIPTION_KEY"], os.environ["AZURE_SERVICE_REGION"]
    ssml = (f'<speak version="1.0" xml:lang="ko-KR"><voice name="{VOICE}">'
            f'<prosody rate="{RATE}">{escape(text)}</prosody></voice></speak>').encode("utf-8")
    req = urllib.request.Request(
        f"https://{region}.tts.speech.microsoft.com/cognitiveservices/v1", data=ssml, method="POST",
        headers={"Ocp-Apim-Subscription-Key": key, "Content-Type": "application/ssml+xml",
                 "X-Microsoft-OutputFormat": "audio-24khz-96kbitrate-mono-mp3", "User-Agent": "kepler-laws-3d-voice"})
    for attempt in range(6):   # 학교망 일시 오류 대비 재시도
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                out.write_bytes(r.read())
                return
        except Exception as e:  # noqa: BLE001
            if attempt == 5:
                raise
            wait = 3 * 1.5 ** attempt
            print(f"  재시도 {attempt + 1} ({wait:.0f}초 뒤): {e}")
            time.sleep(wait)


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    here = Path(__file__).resolve().parent
    steps = json.loads((here / "js" / "narration.json").read_text(encoding="utf-8"))
    adir = here / "audio"
    adir.mkdir(exist_ok=True)
    mf = adir / "manifest.json"
    old = json.loads(mf.read_text(encoding="utf-8")) if mf.exists() else {}
    new = {}
    force = "--all" in sys.argv
    for i, st in enumerate(steps):
        name = f"step{i:02d}.mp3"
        say = st.get("say") or st["text"]
        h = hashlib.sha1(f"{VOICE}|{RATE}|{say}".encode("utf-8")).hexdigest()
        new[name] = h
        out = adir / name
        if not force and old.get(name) == h and out.exists():
            print(f"{name} 그대로")
            continue
        print(f"{name} 만드는 중… ({st['title']})")
        tts(say, out)
    for p in adir.glob("step*.mp3"):
        if p.name not in new:
            p.unlink()
    mf.write_text(json.dumps(new, ensure_ascii=False, indent=1), encoding="utf-8")
    print("끝:", len(steps), "개")


if __name__ == "__main__":
    main()
