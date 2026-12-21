"""Edge TTS 配音（供 scripts/render-multiplatform-videos.mjs 调用）。
用法：python tts-edge.py <text_file_utf8> <voice> <rate> <out.mp3>
依赖：edge_tts（本机在 DSH 剪映运行时 mcp-runtime/jianying/Scripts/python.exe 内）。
"""
import asyncio
import sys

import edge_tts


async def main() -> None:
    text = open(sys.argv[1], encoding="utf-8").read().strip()
    voice = sys.argv[2]
    rate = sys.argv[3]
    out = sys.argv[4]
    communicate = edge_tts.Communicate(text, voice, rate=rate)
    await communicate.save(out)


if __name__ == "__main__":
    asyncio.run(main())
