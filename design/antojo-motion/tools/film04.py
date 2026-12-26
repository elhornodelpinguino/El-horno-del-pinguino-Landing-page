"""PNG frames -> one file per film and size for 04-antojo/film.js, plus the closing still.

uv run --no-project --with pillow --with numpy python tools/film04.py <png dir> <name> [quality, default 23]
H.264 without B frames, a key frame every GOP. Each picture is the premultiplied colour above its alpha.
File: u32 header length, JSON header, then the frames in order (length-prefixed NAL units).
"""
import base64, json, pathlib, re, struct, subprocess, sys
import numpy as np
from PIL import Image
GOP = 8
SRC, NAME = pathlib.Path(sys.argv[1]), sys.argv[2]; CRF = sys.argv[3] if len(sys.argv) > 3 else "23"
OUT = pathlib.Path(__file__).resolve().parent.parent / "04-antojo"
pics = sorted(SRC.glob("f*.png")) or sorted(SRC.glob("f*.webp"))


def encode(px):
    cmd = ["ffmpeg", "-v", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{px}x{px * 2}", "-r", "60", "-i", "-",
           "-vf", "scale=out_color_matrix=bt709:out_range=tv,format=yuv420p", "-c:v", "libx264", "-preset", "slow", "-crf", CRF, "-bf", "0", "-refs", "1",
           "-g", str(GOP), "-keyint_min", str(GOP), "-sc_threshold", "0", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709",
           "-color_range", "tv", "-f", "h264", "-"]
    p = subprocess.Popen(cmd, stdin=subprocess.PIPE, stdout=open("/tmp/film04.h264", "wb"))
    for f in pics:
        a = np.asarray(Image.open(f).convert("RGBA").resize((px, px), Image.LANCZOS)).astype(np.uint16)
        c = (a[..., :3] * a[..., 3:] + 127) // 255
        p.stdin.write(np.concatenate([c, np.repeat(a[..., 3:], 3, 2)]).astype(np.uint8).tobytes())
    p.stdin.close(); assert p.wait() == 0
    raw = pathlib.Path("/tmp/film04.h264").read_bytes(); sps = pps = None; frames = []
    for nal in re.split(b"\x00\x00\x00?\x01", raw)[1:]:
        kind = nal[0] & 31
        if kind == 7: sps = sps or nal
        elif kind == 8: pps = pps or nal
        elif kind in (1, 5):
            part = struct.pack(">I", len(nal)) + nal
            if nal[1] & 0x80: frames.append(part)  # first_mb_in_slice == 0: a new picture
            else: frames[-1] += part
    assert len(frames) == len(pics), (len(frames), len(pics))
    avcc = bytes([1, sps[1], sps[2], sps[3], 0xFF, 0xE1]) + struct.pack(">H", len(sps)) + sps + b"\x01" + struct.pack(">H", len(pps)) + pps
    if sps[1] >= 100: avcc += bytes([0xFD, 0xF8, 0xF8, 0])  # High profile: 4:2:0, 8 bit
    head = json.dumps({"px": px, "gop": GOP, "codec": "avc1." + sps[1:4].hex(), "avcc": base64.b64encode(avcc).decode(), "sizes": [len(f) for f in frames]}).encode()
    out = OUT / f"films/{NAME}-{px}.bin"; out.parent.mkdir(exist_ok=True); out.write_bytes(struct.pack("<I", len(head)) + head + b"".join(frames))
    print(out.name, len(frames), out.stat().st_size // 1024, "KB")


for px in (1080, 800): encode(px)
Image.open(pics[-1]).convert("RGBA").save(OUT / f"assets/{NAME}.webp", quality=86, method=6)
