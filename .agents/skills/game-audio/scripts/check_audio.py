#!/usr/bin/env python3
"""Measure a sound file and say whether it fits the game event it is meant for.

  check_audio.py <file.wav> --event move.jump [--loop] [--want-seconds 0.4]
  check_audio.py <file.wav> --music --bpm 120 --bars 28
  check_audio.py <folder or several files> [--cues cues.json]     one line a file; with --cues each
                                                                 file is checked for its cue's event

You cannot hear the file; these numbers are what you can know about it. WAV only (generate a
sound effect with options.format wav; music is MP3, which this cannot read: check its length from
the tool result and decode it in the game's page for anything more). Standard library only.

Prints one JSON object: the measurements, each check as pass / warn / fail with the reason in
plain words, and a verdict: ok, usable (warnings), or redo (a failure).
"""
import argparse, json, math, struct, sys, wave
from pathlib import Path

PROFILES = json.loads((Path(__file__).resolve().parent / "profiles.json").read_text(encoding="utf-8"))


def read(path):
    with wave.open(str(path), "rb") as w:
        channels, width, rate, frames = w.getnchannels(), w.getsampwidth(), w.getframerate(), w.getnframes()
        raw = w.readframes(frames)
    if width == 2:
        ints = struct.unpack("<%dh" % (len(raw) // 2), raw)
        scale = 32768.0
    elif width == 3:
        ints = [int.from_bytes(raw[i:i + 3], "little", signed=True) for i in range(0, len(raw), 3)]
        scale = 8388608.0
    else:
        raise SystemExit(f"{width * 8}-bit WAV is not read; export 16-bit")
    mono = [sum(ints[i:i + channels]) / channels / scale for i in range(0, len(ints) - channels + 1, channels)]
    return mono, rate


def measure(s, rate):
    n = len(s)
    peak = max((abs(v) for v in s), default=0.0) or 1e-9
    rms = math.sqrt(sum(v * v for v in s) / max(1, n))
    w = max(1, round(rate * 0.005))
    env = [math.sqrt(sum(v * v for v in s[i:i + w]) / len(s[i:i + w])) for i in range(0, n, w)]
    top = max(env) or 1e-9
    first = next((i for i, v in enumerate(env) if v >= 0.003 * top), 0)
    last = len(env) - 1 - next((i for i, v in enumerate(reversed(env)) if v >= 0.003 * top), 0)
    onset = max(0, next((i for i, v in enumerate(env) if v >= 0.25 * top), 0) - first) * 5
    takes, gap = 0, 1000
    for v in env[first:last + 1]:
        if v >= 0.032 * top:
            takes += gap >= 30
            gap = 0
        else:
            gap += 1
    edge = max(1, round(rate * 0.01))

    def level(a, b):
        part = s[max(0, a):max(1, b)]
        return 20 * math.log10(math.sqrt(sum(v * v for v in part) / len(part)) / peak + 1e-9)

    steps = sorted(abs(s[i] - s[i - 1]) for i in range(1, n, max(1, n // 20000)))
    usual = steps[int(len(steps) * 0.99)] if steps else 1e-6
    return {
        "seconds": round(n / rate, 3), "peak_db": round(20 * math.log10(peak), 1), "rms_db": round(20 * math.log10(rms + 1e-9), 1),
        "lead_silence_ms": first * 5, "trail_silence_ms": (len(env) - 1 - last) * 5, "onset_ms": onset, "takes": takes,
        "pre_end_db": round(level(n - 3 * edge, n - edge), 1), "clip_share": round(sum(abs(v) >= 0.999 for v in s) / max(1, n), 5),
        "seam_ratio": round(abs(s[0] - s[-1]) / max(usual, 1e-6), 2) if n else 0,
    }


def tempo(s, rate):
    """A tempo estimate from how the loudness pulses: the lag at which the rises in level repeat
    best, between 60 and 180 BPM. It can land on half or double the real tempo."""
    hop = max(1, rate // 100)
    level = [math.log10(sum(v * v for v in s[i:i + hop]) / hop + 1e-9) for i in range(0, len(s) - hop, hop)]
    rise = [max(0.0, b - a) for a, b in zip(level, level[1:])]
    if len(rise) < 800:
        return None
    mean = sum(rise) / len(rise)
    rise = [v - mean for v in rise]
    best, best_lag = -1e9, None
    for lag in range(33, 101):                      # 100 frames a second: 60 / lag * 100 BPM
        score = sum(rise[i] * rise[i + lag] for i in range(len(rise) - lag)) / (len(rise) - lag)
        # a beat also repeats at twice its lag: reward lags whose double agrees
        double = sum(rise[i] * rise[i + 2 * lag] for i in range(len(rise) - 2 * lag)) / (len(rise) - 2 * lag)
        if score + 0.5 * double > best:
            best, best_lag = score + 0.5 * double, lag
    return round(6000 / best_lag, 1)


def profile_of(event):
    return {**PROFILES["_default"], **PROFILES.get(event.split(".")[0], {}), **PROFILES.get(event, {})}


def judge(m, args):
    checks = {}

    def put(name, state, what, fix=""):
        checks[name] = {"result": state, "measured": what, **({"fix": fix} if fix and state != "pass" else {})}

    if args.music:
        want = args.want_seconds or (args.bars * 240 / args.bpm if args.bars and args.bpm else None)
        if want:
            off = abs(m["seconds"] - want)
            put("length", "pass" if off <= 0.5 else "warn" if off <= 2 else "fail", f"{m['seconds']} s against {round(want, 2)} s asked", "set the loop by the bar inside the file instead of looping the whole file")
        if args.bpm and m.get("bpm_estimate"):
            est = m["bpm_estimate"]
            near = min(abs(est - args.bpm * f) / (args.bpm * f) for f in (0.5, 1, 2))
            put("tempo", "pass" if near <= 0.04 else "warn", f"about {est} BPM measured against {args.bpm} asked (the estimate may read half or double)",
                "the bars will not last what you computed: find the loop length from the measured tempo")
        put("starts_at_once", "pass" if m["lead_silence_ms"] <= 150 else "warn", f"{m['lead_silence_ms']} ms of silence before the music", "start the loop after it")
        put("no_fade_out", "pass" if m["pre_end_db"] > -25 else "warn", f"its end is {m['pre_end_db']} dB under its peak", "it fades out: loop it by the bar so the fade is never reached")
    else:
        p = profile_of(args.event)
        lo_hard, lo, hi, hi_hard = p["seconds"]
        s = m["seconds"] - (m["lead_silence_ms"] + m["trail_silence_ms"]) / 1000
        if args.loop:
            put("loop_seam", "pass" if m["seam_ratio"] <= 1.5 else "warn" if m["seam_ratio"] <= 4 else "fail",
                f"the step from the last sample to the first is {m['seam_ratio']} times the sound's usual step", "it will click each time round: crossfade its end into its start, or generate again with loop on")
        else:
            put("length", "pass" if lo <= s <= hi else "warn" if lo_hard <= s <= hi_hard else "fail",
                f"{round(s, 2)} s of sound; a {args.event} is usually {lo}-{hi} s", "ask for a shorter or longer sound, or cut it")
            if "attack_ms" in p:
                late = m["lead_silence_ms"] + m["onset_ms"]
                put("starts_at_once", "pass" if late <= p["attack_ms"] else "warn" if late <= 3 * p["attack_ms"] else "fail",
                    f"audible {late} ms after the file starts", "cut the lead-in, or the action will feel late")
            if p.get("single"):
                put("one_take", "pass" if m["takes"] <= 1 else "warn" if m["takes"] == 2 else "fail", f"{m['takes']} separate bursts of sound in the file", "keep the first one, or ask for a single sound")
            put("tail_complete", "pass" if m["pre_end_db"] <= -15 else "warn", f"its end is {m['pre_end_db']} dB under its peak", "it stops while still loud: fade the last 6 ms")
        if args.want_seconds:
            put("asked_length", "pass" if abs(m["seconds"] - args.want_seconds) <= max(0.3, 0.3 * args.want_seconds) else "warn",
                f"{m['seconds']} s against {args.want_seconds} s asked", "the model gave another length; cut it if it is too long")
    put("not_silent", "pass" if m["rms_db"] > -50 else "fail", f"RMS {m['rms_db']} dBFS", "the file is empty: generate again")
    put("not_clipped", "pass" if m["clip_share"] <= 0.0005 else "warn" if m["clip_share"] <= 0.01 else "fail", f"{m['clip_share']:.2%} of samples at full scale", "it distorts: generate again")
    results = [c["result"] for c in checks.values()]
    return checks, "redo" if "fail" in results else "usable" if "warn" in results else "ok"


parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
parser.add_argument("file", nargs="+"); parser.add_argument("--event", default="misc"); parser.add_argument("--loop", action="store_true")
parser.add_argument("--want-seconds", type=float); parser.add_argument("--music", action="store_true")
parser.add_argument("--bpm", type=float); parser.add_argument("--bars", type=float); parser.add_argument("--cues")
args = parser.parse_args()
paths, skipped, from_library = [], [], []
taken = set()
if args.cues:
    # Library sounds were measured when they entered the library: a folder check passes them by.
    for cue in json.loads(Path(args.cues).read_text(encoding="utf-8")).get("cues", []):
        if cue.get("source") == "library":
            taken.update(cue.get("files") or [])
for given in args.file:
    found = sorted(Path(given).iterdir()) if Path(given).is_dir() else [Path(given)]
    for f in found:
        if f.name in taken:
            from_library.append(f.name)
        elif f.suffix.lower() == ".wav":
            paths.append(f)
        elif f.suffix.lower() in (".mp3", ".ogg", ".opus", ".m4a", ".flac"):
            skipped.append(f.name)
if from_library:
    print(f"{len(from_library)} library file(s): measured when they entered the library, not checked again")
if skipped:
    print(f'not measured, this reads WAV only: {", ".join(skipped[:8])}{" …" if len(skipped) > 8 else ""}. '
          "Music: check it with check_music.html in the game's preview.")
if not paths:
    sys.exit(0 if (from_library or skipped) else "No audio file to check here. A generated sound effect: ask for options.format wav.")
if len(paths) > 1 or Path(args.file[0]).is_dir():
    # Many files: one line each. With the sound table, each file is held to its own cue's event.
    cue_of = {}
    if args.cues:
        for cue in json.loads(Path(args.cues).read_text(encoding="utf-8"))["cues"]:
            for name in cue.get("files") or []:
                cue_of[name] = cue
    rows = []
    for f in paths:
        cue = cue_of.get(f.name, {})
        args.event, args.loop = cue.get("event", "misc" if args.cues else args.event), bool(cue.get("loop", args.loop and not args.cues))
        samples, rate = read(f)
        m = measure(samples, rate)
        checks, verdict = judge(m, args)
        rows.append({"file": f.name, "cue": cue.get("id"), "event": args.event, "verdict": verdict, "seconds": m["seconds"],
                     "not_passed": {k: v["result"] + ": " + v["measured"] + ("; " + v["fix"] if v.get("fix") else "")
                                    for k, v in checks.items() if v["result"] != "pass"}})
    print(json.dumps({"files": rows, "summary": {v: sum(1 for r in rows if r["verdict"] == v) for v in ("ok", "usable", "redo")},
                      **({"not_read": skipped} if skipped else {})}, indent=1))
    sys.exit(0)
args.file = str(paths[0])
samples, rate = read(args.file)
m = measure(samples, rate)
if args.music:
    m["bpm_estimate"] = tempo(samples, rate)
checks, verdict = judge(m, args)
# The gain that brings this file to the library's level (-20 dBFS RMS, peak never over -1).
gain_db = min(-20.0 - m["rms_db"], -1.0 - m["peak_db"]) if m["rms_db"] > -50 else 0.0
mix = {"gain": round(10 ** (gain_db / 20), 2), "gain_db": round(gain_db, 1),
       "note": "play the file through this gain to sit level with the library's sounds" + (" (music: use check_music.html's mix instead)" if args.music else "")}
print(json.dumps({"file": args.file, "verdict": verdict, "measure": m,
                  "checks": {k: v for k, v in checks.items()}, "mix": mix}, indent=1))
