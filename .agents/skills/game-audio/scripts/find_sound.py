#!/usr/bin/env python3
"""Find sounds in the bundled library and copy them into a game.

  find_sound.py search "coin pickup" [--look pixel|cartoon|realistic] [--theme fantasy] [--seconds 0.1-0.6]
                       [--loop] [--count 3] [--used-pack NAME ...] [--event move.jump]
  find_sound.py match <cues.json> [--out candidates.json] [--count 6]
                       the whole sound table at once: for each cue, candidates to choose from
  find_sound.py take --cues <cues.json> --out <game>/public/audio [--code-out <game>/src/audio]
                       copy the picks, write source, files and credit into each cue, list the
                       stand-ins and the cues still without a sound, copy the synth for presets
  find_sound.py events [word ...] [--markdown]   the event vocabulary, or the events a word belongs to
  find_sound.py take --out <game>/public/audio ID [ID ...]     copy sounds by id, print credits

`search` takes the words a game uses for a sound: a cue name from the code ("coinPickup",
"enemy_hit_heavy") or a phrase ("boots landing on grass, soft thud"). It works in four steps.

  1 understand  Words are split and reduced to the form the library knows (running → run,
                coins → coin, "door bell" → doorbell). In a phrase, the words before the first
                preposition or comma say what the sound is; words after a preposition ("on
                grass") say where or on what; words after a comma say how it should sound.
                Each word is then one of:
                  a name     picks the event through the taxonomy ("coin", "jump", "door")
                  a thing    any other noun-like word ("grass", "basketball"): it must be in a
                             sound's own tags, or it is listed as `unmet`
                  a measure  size and force ("heavy", "soft", "short"): wanted measurements
                  a wish     feel words ("cheerful", "distant") and names of other kinds of
                             sound ("clink" after a hit): they raise a sound that carries them
                             and never count as unmet
                  a world    "fantasy", "horror": the wanted theme
                  filler     "into", "like", "very": dropped
                A request for music ("background music loop") is answered `none` with a note:
                music is generated, not searched for.
  2 filter      Never a sound graded X; a loop only when asked (--loop, or the word in the
                request); --seconds as a hard range.
  3 rank        Event match first, then the things found in the tags (a named material or
                object outweighs the look), then wishes, the wanted measurements, the look of
                the game (--look: pixel wants retro synth, cartoon wants designed then recorded,
                realistic wants recorded), the theme, the quality grade, and a pack this game
                already uses. A spoken voice comes up only for a voice event or when asked for;
                a generated sound only where no open-licence sound meets the words; in an
                ambience event a short sound comes before a long bed unless a loop was asked.
                One result per recording series.
  4 say how good the match is
      exact   the event matched and every thing word is carried by the first result
      event   the event matched; `unmet` lists the thing words the result does not carry:
              the sound is of that kind, but not of that thing
      words   no event was understood; results share words with the request, by name only
      near    nothing for the event under these filters; results are from a neighbouring event
      none    nothing: rephrase once, then synthesize it in code or leave the cue silent (source: missing)

Only the Python standard library is used. Nothing is listened to: an event comes from the file's
name, measurements from the audio. Run check_audio.py on what you take.
"""
import argparse, gzip, json, math, os, re, shutil, sys, zipfile
from collections import Counter, defaultdict
from pathlib import Path

LIB = Path(os.environ.get("GAME_AUDIO_LIB") or Path(__file__).resolve().parent.parent / "assets" / "library")
GRADE_COST = {"A": 0.0, "B": 0.7, "C": 3.0}
LOOKS = {"pixel": ["retro", "clean", "raw"], "cartoon": ["clean", "raw", "retro"], "realistic": ["raw", "clean", "retro"],
         None: ["clean", "raw", "retro"]}
STOP = set("play sfx sound sounds snd audio the a an of on with for my game fx effect noise make do get set is to in at and or".split())
# request word → (kind of character, wanted value)
WANT = {
    "short": ("length", ("blip", "short")), "quick": ("length", ("blip", "short")), "tiny": ("weight", ("light",)),
    "long": ("length", ("long", "bed", "medium")),
    "big": ("weight", ("heavy",)), "heavy": ("weight", ("heavy",)), "huge": ("weight", ("heavy",)), "large": ("weight", ("heavy",)),
    "deep": ("bright", ("dark",)), "low": ("bright", ("dark",)), "dark": ("bright", ("dark",)), "dull": ("bright", ("dark",)),
    "muffled": ("bright", ("dark",)),
    "small": ("weight", ("light",)), "light": ("weight", ("light",)), "little": ("weight", ("light",)),
    "high": ("bright", ("bright",)), "bright": ("bright", ("bright",)), "crisp": ("bright", ("bright",)),
    "soft": ("attack", ("soft", "")), "gentle": ("attack", ("soft", "")), "subtle": ("attack", ("soft", "")),
    "hard": ("attack", ("sharp",)), "sharp": ("attack", ("sharp",)), "snappy": ("attack", ("sharp",)), "punchy": ("attack", ("sharp",)),
}
THEME_WORDS = {"fantasy": "fantasy", "medieval": "fantasy", "scifi": "scifi", "space": "scifi", "futuristic": "scifi",
               "horror": "horror", "scary": "horror", "spooky": "horror", "creepy": "horror", "cartoon": "cartoon",
               "cute": "cartoon", "funny": "cartoon", "military": "military", "war": "military", "nature": "nature",
               "modern": "modern", "casual": "casual", "arcade": "arcade"}
LOOK_WORDS = {"retro": "pixel", "pixel": "pixel", "chiptune": "pixel", "biteight": "pixel", "realistic": "realistic", "real": "realistic"}

VAGUE_LEAF = {"soft", "generic", "other", "unsorted", "synth", "field", "character", "ambient", "generic_break"}
LOOP_WORDS = {"loop", "looping", "looped", "continuous", "bed"}
# A request written as a phrase ("boots landing on grass, soft thud") carries more than names.
# Words that say nothing about which sound:
FILLER = set("""into onto over under through along across away off out around from by as like it its that this then when while
after before against between near inside outside per each every another other some any no not very quite too more most less than
end start middle back front side top bottom left right new old object thing something someone being be are was were has have had
can will would should just only also bit kind sort type style feel feeling vibe one two three background together going coming getting""".split())
# Words after one of these say where or with what, not what the sound is: they still have to be
# met as tags (grass, concrete), but they do not pick the event.
PREPOSITIONS = set("on in into onto over under through along across against from at with inside near off by for as when while after before until".split())
# How the sound should feel. Never a reason to call a result a mismatch; a small bonus when a sound carries the word.
DESCRIPTORS = set("""quiet faint distant far close loud cheerful happy sad warm cold tense calm playful rich full thin hollow dry
gritty sugary airy simple up down upward downward pitch pitched single double rising ascending descending rewarding satisfying positive negative
slow harsh clean smooth rough mini brief sustained sudden steady rhythmic repeated repeating random solid muted echoing echo reverb
resonant shimmering sparkly twinkly tonal noisy musical melodic pleasant friendly angry urgent ominous eerie mysterious magical
comic comical silly goofy dramatic epic triumphant victorious celebratory festive upbeat mellow rounded clear classic generic
basic standard normal medium moderate slight slightly final first second last next electronic digital cartoony toy""".split())
ALIAS = {"metallic": "metal", "wooden": "wood", "glassy": "glass", "rubbery": "rubber", "sandy": "sand", "snowy": "snow",
         "watery": "water", "stony": "stone", "rocky": "rock", "icy": "ice", "grassy": "grass", "muddy": "mud", "fiery": "fire",
         "windy": "wind", "dirty": "dirt", "rusty": "rust", "dusty": "dust", "clicky": "click", "squeaky": "squeak",
         "crunchy": "crunch", "creaky": "creak", "bubbly": "bubble", "splashy": "splash", "sparkly": "sparkle",
         "twinkly": "twinkle", "jingly": "jingle", "squishy": "squish", "buzzy": "buzz", "tyre": "tire", "tyres": "tire"}
# Music is not in the library: it is generated for the game (the Skill's section 5).
MUSIC_WORDS = {"music", "soundtrack", "bgm", "melody", "tune", "song", "theme", "score"}
VOICE_WORDS = {"voice", "voiceover", "announcer", "spoken", "says", "saying", "speech", "shout", "word", "words", "narrator",
               "human", "person", "man", "woman", "male", "female", "girl", "boy", "kid", "child"}

_cache = {}


def load():
    if "index" not in _cache:
        # index.json.gz: a Skill's text files are limited to 64 KB, so the index travels compressed
        packed = LIB / "index.json.gz"
        _cache["index"] = json.loads(gzip.decompress(packed.read_bytes()) if packed.exists() else (LIB / "index.json").read_bytes())
        # GAME_AUDIO_SKIP_STYLE=generated leaves a style out: the open-licence sounds on their own.
        skip = set(filter(None, os.environ.get("GAME_AUDIO_SKIP_STYLE", "").split(",")))
        if skip:
            _cache["index"] = [e for e in _cache["index"] if e["style"] not in skip]
        _cache["taxonomy"] = {k: v for k, v in json.loads((LIB / "taxonomy.json").read_text(encoding="utf-8")).items()
                              if not k.startswith("_")}
        # Words that mean one kind (cat, meow, purr): a sound tagged with one carries them all.
        for event, t in _cache["taxonomy"].items():
            groups = [set([k] + v) for k, v in t.get("same", {}).items()]
            if groups:
                for e in _cache["index"]:
                    if e["event"] == event:
                        for g in groups:
                            if g & set(e.get("tags", [])):
                                e["tags"] = list(dict.fromkeys(e["tags"] + sorted(g)))
        known = {w for e in _cache["index"] for w in e.get("tags", [])}
        for event, t in _cache["taxonomy"].items():
            known |= set(t.get("say", [])) | {event.split(".")[1]}
        _cache["known"] = known | set(WANT) | set(THEME_WORDS) | set(LOOK_WORDS)
        # Two request words are read as one only when the taxonomy has that word: door bell, foot step.
        _cache["compounds"] = {w for event, t in _cache["taxonomy"].items() for w in t.get("say", []) + [event.split(".")[1]]}
        _cache["kind_vocab"] = {}
        for event, t in _cache["taxonomy"].items():
            if t.get("kinds"):
                words = set(t.get("say", [])) | {w for k, v in t.get("same", {}).items() for w in [k] + v}
                words -= set(t.get("generic", [])) | {event.split(".")[1]}
                _cache["kind_vocab"][event] = words | {stem(w) for w in words}
        # The one-line description read from the names (`what`, 11-13) says the thing in plain words where the
        # file name is cut short or joined ("shotguncock" is "shotgun cock"): its words count as tags too.
        for e in _cache["index"]:
            if e.get("what"):
                extra = [w for w in words_of(e["what"]) if w not in STOP and len(w) > 2]
                e["tags"] = list(dict.fromkeys(e.get("tags", []) + extra))
        for e in _cache["index"]:
            e["tags"] = list(dict.fromkeys(e.get("tags", []) + [stem(w) for w in e.get("tags", [])]))
        df = Counter(w for e in _cache["index"] for w in set(e.get("tags", [])))
        n = len(_cache["index"])
        # A tag carried by few sounds tells more than one carried by many.
        _cache["tag_weight"] = {w: 0.4 + 0.6 * math.log(n / c) / math.log(n) for w, c in df.items()}
        # word → the events it names. The first words of an event's list are its own names and
        # count for more; a size or force word ("soft") never names an event.
        said = defaultdict(list)
        for event, t in _cache["taxonomy"].items():
            leaf = event.split(".")[1]
            own = ([] if leaf in VAGUE_LEAF else [leaf]) + t.get("say", [])
            for position, word in enumerate(dict.fromkeys(own)):
                # under the word and under its stem ("birds" is asked as "bird" too)
                for form in dict.fromkeys([word, stem(word)]):
                    if form not in WANT and not any(name == event for name, _ in said[form]):
                        said[form].append((event, 1.5 if position < 4 else 1.0))
        _cache["said"] = said
        # event → word → share of its sounds that carry the word: a word that only some carry
        # ("cat" among the animals) tells the sounds of one event apart.
        carried, size = defaultdict(Counter), Counter()
        for e in _cache["index"]:
            if e["qc"]["grade"] != "X":
                size[e["event"]] += 1
                carried[e["event"]].update(set(e.get("tags", [])))
        _cache["share"] = {ev: {w: c / size[ev] for w, c in words.items()} for ev, words in carried.items()}
        takes = defaultdict(list)
        for e in _cache["index"]:
            if e["qc"]["grade"] != "X":
                takes[e["series"]].append(e["id"])
        _cache["takes_of"] = {k: sorted(v) for k, v in takes.items()}
    return _cache["index"], _cache["taxonomy"]


def stem(w):
    """The base form of a word when the library knows it: running → run, landed → land, coins → coin.
    Only endings that keep the meaning are cut, and only down to a word the library has."""
    known = _cache.get("known", ())
    w = ALIAS.get(w, w)
    if len(w) < 4:
        return w
    tries = []
    if w.endswith("ing") and len(w) > 5:
        tries += ([w[:-4]] if w[-4] == w[-5] else []) + [w[:-3], w[:-3] + "e"]
    elif w.endswith("ed") and len(w) > 4:
        tries += ([w[:-3]] if w[-3] == w[-4] else []) + [w[:-2], w[:-1]]
    elif w.endswith(("ches", "shes", "xes", "sses", "zes")):
        tries += [w[:-2]]
    elif w.endswith("s") and not w.endswith(("ss", "us", "is")):
        tries += [w[:-1]]
    for t in tries:
        if len(t) > 2 and t in known:
            return t
    return w


def words_of(text):
    text = re.sub(r"([a-z])([A-Z])", r"\1 \2", text)
    text = re.sub(r"(?i)(8|16)[ _-]?bit", lambda m: " bit" + ("eight" if m.group(1) == "8" else "sixteen") + " ", text)
    text = re.sub(r"(?i)sci[ _-]?fi", " scifi ", text)
    out = []
    for w in re.findall(r"[a-z]+", text.lower()):
        w = stem(w)
        if w not in out:
            out.append(w)
    # Two words the library knows as one: "door bell", "foot step", "power up".
    joined = []
    i = 0
    while i < len(out):
        if i + 1 < len(out) and out[i] + out[i + 1] in _cache.get("compounds", ()):
            joined.append(out[i] + out[i + 1]); i += 2
        else:
            joined.append(out[i]); i += 1
    return joined


def roles_of(query):
    """Each word of a phrase with its part in it: core (what the sound is), context (after a
    preposition: where, on what) or detail (after a comma: how it should sound)."""
    out = []
    for n, part in enumerate(re.split(r"[,;:()/]| - ", query)):
        role = "core" if n == 0 else "detail"
        run = []
        for raw in re.findall(r"[A-Za-z0-9']+", part) + [None]:
            if raw is None or raw.lower() in PREPOSITIONS:
                for w in words_of(" ".join(run)):
                    out.append((w, role))
                run = []
                if raw is not None and role == "core":
                    role = "context"
            else:
                run.append(raw)
    seen, unique = set(), []
    for w, role in out:
        if w not in seen:
            seen.add(w); unique.append((w, role))
    return unique


def understand(query, event=None, look=None, theme=None):
    """Sort the request's words into: events, wanted character, theme, look, words for the tags."""
    load()
    said, taxonomy = _cache["said"], _cache["taxonomy"]
    roles = dict(roles_of(query))
    tokens = [w for w in roles if w not in STOP and not (w in FILLER and w not in said)]
    # "back" is a button on its own and a filler in "water draining back, trickle".
    if len(tokens) > 2:
        tokens = [w for w in tokens if w not in FILLER]
    # A request in Chinese is matched on the events' Chinese names.
    for han in re.findall(r"[一-鿿]{2,}", query):
        for name, t in taxonomy.items():
            if t["zh"] in han or han in t["zh"]:
                tokens.append(name.split(".")[1])
    wants, events, rest = {}, Counter(), []
    loop = any(w in LOOP_WORDS for w in tokens)
    tokens = [w for w in tokens if w not in LOOP_WORDS]
    for w in tokens:
        if w in THEME_WORDS and not theme:
            theme = THEME_WORDS[w]
        elif w in LOOK_WORDS and not look:
            look = LOOK_WORDS[w]
        elif w in WANT:
            wants[w] = WANT[w]
        if w in said:
            # What comes after a preposition or a comma describes; the first words name.
            part = {"core": 1.0, "detail": 0.5, "context": 0.3}[roles.get(w, "core")]
            for name, weight in said[w]:
                # A word many events share ("click", "open") says less about each.
                events[name] += part * weight / math.sqrt(len(said[w]))
    if event:
        events = Counter({name: 9.0 for name in taxonomy if name == event or name.startswith(event + ".")} or {event: 9.0})
    # A voice is a kind of sound of its own: "jump" is the jump, not someone saying or grunting
    # it, unless the request asks for a voice or names nothing else.
    # A word that is a voice's before anything else ("grunt") stays a voice.
    plain = max((score for name, score in events.items() if not name.startswith("voice.")), default=0)
    if not event and not (set(tokens) & VOICE_WORDS) and plain:
        # Spoken words give way on a tie ("round"); a body's own sounds do not ("grunt").
        events = Counter({name: score for name, score in events.items() if not name.startswith("voice.")
                          or score > plain or (score == plain and name != "voice.announcer")})
    top = events.most_common(1)[0][1] if events else 0
    chosen = {name: score / top for name, score in events.items() if score >= 0.75 * top}
    chosen = dict(sorted(chosen.items(), key=lambda kv: -kv[1])[:4])
    # Words that neither named the chosen events nor a wanted quality must be met by a sound's tags.
    naming = {w for w in tokens if any(name in chosen for name, _ in said.get(w, []))}
    rest = [w for w in tokens if w not in naming and w not in WANT and w not in THEME_WORDS and w not in LOOK_WORDS]
    # A word that describes the feel, or that names another kind of sound ("clink" in "ball hits
    # the rail, clink"), is a wish: a sound carrying it ranks higher, one without it is no mismatch.
    # ...unless it comes after a preposition: "on metal" names what the sound must be made on.
    soft = [w for w in rest if w in DESCRIPTORS or (chosen and w in said and roles.get(w) != "context")]
    rest = [w for w in rest if w not in soft]
    # Among the words that named an event, those only some of its sounds carry pick the kind
    # inside it: "cat" and "meow" among the animals, "fanfare" among the win jingles.
    share = _cache["share"]
    # In an event marked `kinds` (animals, spoken words) every such word must be carried, even
    # when no sound has it: "fox" must not come back as a dog.
    def picks_a_kind(w):
        for name in chosen:
            t = taxonomy.get(name, {})
            if (name, w) not in [(n, w) for n, _ in said.get(w, [])]:
                continue
            if t.get("kinds") and w not in t.get("generic", []) and w != name.split(".")[1]:
                return True
            if 0 < share.get(name, {}).get(w, 0) < 0.5:
                return True
        return False
    kind = sorted(w for w in naming if picks_a_kind(w))
    # A kind no sound of the chosen events carries at all ("fox") is something the library lacks.
    absent = [w for w in kind if not any(share.get(name, {}).get(w, 0) > 0 for name in chosen)]
    return {"words": tokens, "events": chosen, "wants": wants, "theme": theme, "look": look, "loop": loop,
            "tag_words": rest, "soft_words": soft, "kind_words": kind, "absent_kinds": absent, "naming_words": sorted(naming),
            "music": bool(set(tokens) & MUSIC_WORDS) and (not chosen or loop or "background" in roles),
            "voice": bool(set(tokens) & VOICE_WORDS)}


def character_of(e):
    c = e.get("character", [])
    return {"length": c[0] if c else "", "bright": c[1] if len(c) > 1 else "", "weight": c[2] if len(c) > 2 else "",
            "attack": "sharp" if "sharp" in c else "soft" if "soft" in c else ""}


def look_cost(e, look, order):
    """How far a sound sits from the game's look. A sound labelled with the looks it fits (`looks`:
    pixel, cartoon, realistic) is judged by them; one without is judged by how it was made, in the
    look's order of styles. None for a voice or a played phrase with no looks."""
    looks = e.get("looks") or []
    if look and looks:
        return 0.0 if look in looks else 3.0
    order = order or LOOKS[None]
    return 1.5 * order.index(e["style"]) if e["style"] in order else None


def search(query, look=None, theme=None, seconds=None, loop=False, count=3, used_packs=(), event=None, styles=None):
    index, taxonomy = load()
    u = understand(query, event, look, theme)
    order = [s for s in (styles or LOOKS.get(u["look"], LOOKS[None]))]
    loop = loop or u["loop"]
    weight = _cache["tag_weight"]

    def rows_for(events, relaxed=False):
        ambience = any(name.split(".")[0] in ("ambience", "vehicle") for name in events)
        rows = []
        for e in index:
            if e["qc"]["grade"] == "X":
                continue
            # A loop only when asked for one; an ambience may be either.
            if bool(e["loop"]) != bool(loop) and not (ambience and not loop):
                continue
            s = e["measure"]["seconds"]
            if seconds and not (seconds[0] <= s <= seconds[1]):
                continue
            tags = set(e.get("tags", [])) | set(e.get("qualities", []))
            hit = [w for w in u["tag_words"] if w in tags]
            kind = [w for w in u["kind_words"] if w in tags]
            in_event = e["event"] in events
            # Outside the understood events a sound comes in on its words alone: all of them when
            # an event was understood, at least one when none was.
            if not in_event and (not hit or (events and len(hit) < len(u["tag_words"]))):
                continue
            score = 10.0 * events.get(e["event"], 0)
            # A thing or a material the request names outweighs the look's order of styles.
            score += sum(4.0 * max(weight.get(w, 1.0), 0.75) for w in hit) + sum(6.0 for w in kind)
            score += sum(1.0 for w in u["soft_words"] if w in tags)
            # A plain "win" wants the plain win sound, not the applause: inside an umbrella event a
            # sound of one particular kind waits for a request that names the kind.
            if not u["kind_words"] and tags & _cache["kind_vocab"].get(e["event"], set()):
                score -= 3.0
            # Among the sounds of an event, one whose own name says the word asked ("card", "footstep").
            score += sum(2.0 for w in u["naming_words"] if w in tags)
            # Without a word for it, an ambience request means a short sound, not a half-minute bed.
            if ambience and not loop:
                score -= (2.0 if e["loop"] else 0) + (2.0 if s > 10 else 0)
            ch = character_of(e)
            for word, (aspect, values) in u["wants"].items():
                score += 1.5 if ch[aspect] in values else -1.5
                score += 1.0 if word in tags else 0
            # voice and played phrases are kinds of sound, not looks: they are not ranked by the
            # look, but a voice is second choice where the request was not for one ("jump")
            style = e["style"]
            if style == "voice":
                # A spoken "you win" is not a fanfare: outside the voice groups a voice needs asking for.
                score -= 0 if e["group"] in ("voice", "life", "creature") or u["voice"] else 8.0
            else:
                cost = look_cost(e, u["look"], order)
                if cost is not None:
                    score -= cost
                elif style not in ("musical", "generated"):
                    score -= 4.5
            if u["theme"]:
                score += 2.0 if u["theme"] in e.get("theme", []) else (-1.0 if e.get("theme") else 0)
            score -= GRADE_COST[e["qc"]["grade"]]
            # a sound whose measurements contradict its pack's style (a synth blip in a "recorded" pack)
            score -= 1.0 if e.get("style_ok") is False or e.get("label", {}).get("style_agrees") is False else 0
            score += 1.0 if e["source"]["pack"] in used_packs else 0
            score += 1.0 if (ambience and e["loop"]) else 0
            if not in_event:
                score -= 2.0
            # One kind word is enough ("cat meow" is met by a sound tagged meow).
            unmet = [w for w in u["tag_words"] if w not in tags] + (u["absent_kinds"] if kind or not u["kind_words"] else u["kind_words"])
            rows.append((-score, e["id"], e, hit + kind, unmet, in_event))
        # Generated sounds only fill holes: one comes first only when it meets words that no
        # open-licence sound of this kind meets. Otherwise it goes behind them, whatever its look.
        open_best = min((len(r[4]) for r in rows if r[5] and r[2]["style"] != "generated"), default=99)
        rows = [(r[0] + 5.0,) + r[1:] if r[2]["style"] == "generated" and len(r[4]) >= open_best else r for r in rows]
        rows.sort(key=lambda r: r[:2])
        return rows

    rows = rows_for(u["events"])
    level = None
    if not rows and u["events"]:
        near = {}
        for name in u["events"]:
            for other in taxonomy.get(name, {}).get("near", []):
                near[other] = 0.5
        if near:
            rows = rows_for(near)
            level = "near" if rows else None
    picked, seen = [], set()
    for row in rows:
        if row[2]["series"] not in seen:
            seen.add(row[2]["series"])
            picked.append(row)
        if len(picked) == count:
            break
    if u["music"]:
        return {"query": query, "understood": u, "match": "none", "results": [],
                "next": "this asks for music, which the library does not hold: the game's track is generated (the Skill's section 5), not searched for"}
    # Asked for a kind the library does not have (a fox among the animals): another animal is no answer.
    if u["absent_kinds"] and u["events"] and all(taxonomy.get(name, {}).get("kinds") for name in u["events"]):
        have = sorted({w for name in u["events"] for w in _cache["kind_vocab"].get(name, ()) if _cache["share"].get(name, {}).get(w, 0) > 0})
        return {"query": query, "understood": u, "match": "none", "results": [],
                "next": f'the library has no {", ".join(u["absent_kinds"])} among these ({", ".join(list(u["events"]))}); it has: {", ".join(have[:30])}. '
                        "Synthesize it in code, or leave the cue silent and record it as missing"}
    if not picked and loop and not u["events"]:
        return {"query": query, "understood": u, "match": "none", "results": [],
                "next": "a loop of what? Name what makes the sound (wind, rain, a crowd, an engine, machinery). If this is the game's music, it is generated (the Skill's section 5), not searched for"}
    if not picked:
        return {"query": query, "understood": u, "match": "none", "results": [],
                "next": "nothing in the library: rephrase once with the thing and the action; then synthesize it in code, or leave the cue silent and record it as missing"}
    best = picked[0]
    if level != "near":
        level = ("exact" if not best[4] else "event") if best[5] else "words"
    takes_of = defaultdict(list)
    for e in index:
        if e["qc"]["grade"] != "X":
            takes_of[e["series"]].append(e["id"])
    results = []
    for _, _, e, hit, unmet, in_event in picked:
        results.append({"id": e["id"], "event": e["event"], "what": e.get("text", e["id"]), "style": e["style"],
                        "theme": e.get("theme", []), "looks": e.get("looks", []), "seconds": e["measure"]["seconds"], "loop": e["loop"],
                        "grade": e["qc"]["grade"], "matched_words": hit, "unmet": unmet,
                        "takes": takes_of[e["series"]][:8],
                        "warnings": [k for k, v in e["qc"]["checks"].items() if v != "pass"]
                        + (["style_unconfirmed"] if e.get("style_ok") is False or e.get("label", {}).get("style_agrees") is False else [])})
    out = {"query": query, "understood": u, "match": level, "results": results}
    if level == "event":
        out["next"] = f'no sound carries {best[4]}: use the result if the word does not matter; if it does, search once more with other words, then synthesize it in code or leave the cue silent'
    elif level == "words":
        out["next"] = "the request named no known event; these only share words with it, by file name. Check the result's `what` before using it"
    elif level == "near":
        out["next"] = "nothing for the event itself under these filters; these are from a neighbouring event. Use one only as a stand-in"
    return out


# ---------------------------------------------------------------------------------------------
# match: the whole sound table at once, each cue asked by fields instead of a phrase.
#   event  one name from the event list (find_sound.py events): what kind of sound it is
#   thing  what makes it, when that matters ("basketball", "seagull")       → must be carried
#   on     the surface, material or place ("grass", "metal", "cave")        → must be carried
#   feel   up to two measured words ("soft", "heavy", "short", "bright")     → ranks
# and the game's own direction, given once: look, theme, scale, tone, pace. The answer for each
# cue is a short list of candidates to choose from, not one sound: the chooser reads what each
# is and takes one, or none.
SYNTH = Path(__file__).resolve().parent.parent / "assets" / "synth" / "synth_presets.json"


def presets():
    """The sounds that can be made in code: measured presets for sfx_synth.js."""
    if "presets" not in _cache:
        _cache["presets"] = ({k: v for k, v in json.loads(SYNTH.read_text(encoding="utf-8")).items() if not k.startswith("_")}
                             if SYNTH.exists() else {})
    return _cache["presets"]


def presets_for(event, things, look, wants_loop):
    """Presets of the cue's event, and presets of any event that stand for the thing asked."""
    out = []
    for pid, p in presets().items():
        covers = [w for w in things if w in {stem(x) for x in p.get("things", [])} | set(p.get("things", []))]
        near = set(_cache["taxonomy"].get(event, {}).get("near", []))
        if p["event"] != event and p["event"] not in near and not (things and len(covers) == len(things)):
            continue
        if bool(p.get("loop")) != bool(wants_loop) and p["event"].split(".")[0] not in ("ambience", "vehicle", "life", "creature"):
            continue
        out.append((-(len(covers) * 2 + (p["event"] == event) + (0.5 if look in p.get("looks", []) else 0)), pid, p, covers))
    out.sort(key=lambda r: r[:2])
    return [{"preset": pid, "event": p["event"], "what": f'{p["what"]} | made in code, {p["seconds"]:.2f} s{", loop" if p.get("loop") else ""}',
             "missing": [w for w in things if w not in covers]} for _, pid, p, covers in out[:3]]


SCALE = {"tiny": "small", "small": "small", "normal": None, "medium": None, "big": "large", "large": "large", "huge": "large"}
REPEATS = {"movement", "impact", "interface", "combat"}     # roles whose cues fire again and again
# A moment that goes on (a log rolling, a crate dragged, an engine running) is not a single hit: a hit
# taken for it is heard as wrong, so `take` refuses it even as a stand-in.
CONTINUOUS = {"roll", "rolling", "drag", "dragging", "slide", "sliding", "scrape", "scraping", "grind", "grinding", "rumble",
              "engine", "motor", "hum", "humming", "whir", "pour", "pouring", "flow", "spin", "spinning"}
HITS = {"impact", "destroy", "melee", "ui"}
# What a cue's `when` says about the moment. A glad moment should not get a groan, nor a sad one a laugh.
GLAD = set("cheer celebrate celebration happy joy laugh giggle win victory success yay hooray free rescue save reward delight "
           "love applaud clap proud relief thank welcome congratulate".split())
UPSET = set("hurt pain die death dead lose loss fail sad scream scare fear damage injure groan moan angry defeat panic crush".split())
NOT_A_THING = set("set pack sound sfx effect general misc movement type single multiple standard mono stereo expression".split())
# Families whose events are named after things (a car, a key, a sword). The other families are
# named after how something sounds (a blip, a crunch, a thud): such a word on a sound says
# nothing about what the sound is of.
THING_FAMILIES = {"object", "vehicle", "creature", "casual", "melee", "ranged", "music"}


def roots(w):
    """A word and its plain forms, for words the library does not know (cheers, rescued, laughing)."""
    out = {w}
    for end in ("s", "es", "ed", "ing"):
        if w.endswith(end) and len(w) - len(end) > 2:
            out.add(w[:-len(end)])
            out.add(w[:-len(end)] + "e")
    return out


def told_by(cue):
    """The words of the cue's `when` and id that could name a sound, and the mood of the moment."""
    words = [w for w in words_of((cue.get("when") or "") + " " + (cue.get("id") or "").replace("_", " "))
             if w not in STOP and w not in FILLER and w not in PREPOSITIONS and len(w) > 2]
    forms = set().union(*[roots(w) for w in words]) if words else set()
    return words, ("positive" if forms & GLAD else "negative" if forms & UPSET else None)


def particular(e, event, asked=()):
    """The particular things a sound is of, beyond what its event already says: a *car* door, a
    *key* in a lock, a *dog* among the animals. A word counts when it names a thing: an event of
    a family named after things, or one kind inside an umbrella event. The event's own words,
    the pack's name, world words and words most of the event's sounds carry do not count. A
    voice is described by who and what it does, not by a thing."""
    if e["group"] == "voice":
        return []
    t = _cache["taxonomy"][event]
    kinds = _cache["kind_vocab"].get(event, set())
    own = (set(t.get("say", [])) | {event.split(".")[1]}) - kinds
    own |= {stem(w) for w in own}
    title = set(words_of((e["source"].get("title") or "") + " " + e["source"]["pack"].replace("-", " ")))
    share, said = _cache["share"].get(event, {}), _cache["said"]

    def names_a_thing(w):
        return any(name != event and name.split(".")[0] in THING_FAMILIES for form in (w, stem(w)) for name, _ in said.get(form, []))

    f = e.get("facets", {})
    out = [w for w in f.get("thing", [])
           if w not in own and stem(w) not in own and w not in title and w not in NOT_A_THING and w not in asked
           and w not in THEME_WORDS and names_a_thing(w) and share.get(w, 0) < 0.35]
    out += [w for w in f.get("being", []) + f.get("thing", []) if w in kinds and w not in asked and w not in out]
    return out


def line_of(e):
    """One line a reader can choose by: the scene facets first, then how it was made and measured."""
    f = e.get("facets", {})
    parts = [" ".join(f.get("being", []) + f.get("thing", [])), " ".join(f.get("action", [])),
             ("on " + " ".join(f["material"])) if f.get("material") else "", ("in " + " ".join(f["place"])) if f.get("place") else ""]
    said = ", ".join(p for p in parts if p) or " ".join(e.get("tags", [])[:4]) or e["event"].split(".")[1]
    made = {"clean": "designed", "raw": "recorded", "retro": "retro synth", "voice": "voice", "musical": "played", "generated": "generated"}[e["style"]]
    fits = f', fits {"/".join(e["looks"])}' if e.get("looks") else ""
    return (f'{said} | {made}{fits}, {e["measure"]["seconds"]:.2f} s{", loop" if e["loop"] else ""}, {f.get("scale", "")}'
            f'{", " + f["space"] if f.get("space") else ""}, {f.get("takes", 1)} take{"s" if f.get("takes", 1) != 1 else ""}'
            f' | {e["source"].get("title") or e["source"]["pack"]}')


def match_cue(cue, direction, used_packs=(), count=6):
    index, taxonomy = load()
    event = cue.get("event")
    if event not in taxonomy:
        close = sorted({name for w in words_of(str(event) + " " + cue.get("ask", "")) for name, _ in _cache["said"].get(w, [])})[:8]
        return {"id": cue.get("id"), "level": "bad_event", "candidates": [],
                "advice": f'"{event}" is not in the event list; nearest: {", ".join(close) or "run find_sound.py events"}'}
    need = {"thing": [stem(w) for w in words_of(cue.get("thing") or "") if w not in STOP],
            "on": [stem(w) for w in words_of(cue.get("on") or "") if w not in STOP]}
    kinds = _cache["kind_vocab"].get(event, set())
    feel = [w for w in words_of(" ".join(cue.get("feel") or [])) if w in WANT]
    order = LOOKS.get(direction.get("look"), LOOKS[None])
    scale = SCALE.get(direction.get("scale"))
    wants_loop = bool(cue.get("loop"))
    ambience = event.split(".")[0] in ("ambience", "vehicle")
    low, high = (cue.get("seconds") or [0, 1e9])[:2] if isinstance(cue.get("seconds"), list) else (0, 1e9)
    weight = _cache["tag_weight"]
    told, mood = told_by(cue)
    # In an umbrella event, a kind named only in `when` ("a bird sings") is the thing asked for.
    if not need["thing"] and kinds:
        need["thing"] = [w for w in told if w in kinds][:1]
    told = [w for w in told if w not in need["thing"] and w not in need["on"]]

    def carried(e, words):
        tags = set(e.get("tags", []))
        return [w for w in words if w in tags]

    inside, elsewhere = [], []
    for e in index:
        if e["qc"]["grade"] == "X" or not (low <= e["measure"]["seconds"] <= high):
            continue
        if wants_loop and not (e["loop"] or (ambience and e["measure"]["seconds"] >= 8)):
            continue
        if not wants_loop and e["loop"] and not ambience:
            continue
        thing, on = carried(e, need["thing"]), carried(e, need["on"])
        if e["event"] != event:
            # a sound of another kind comes in only when it carries every thing asked for
            if need["thing"] and len(thing) == len(need["thing"]) and (not need["on"] or on):
                elsewhere.append((-(len(thing) * 4.0 + len(on) * 2.0 - GRADE_COST[e["qc"]["grade"]]), e["id"], e, thing, on))
            continue
        f, ch = e.get("facets", {}), character_of(e)
        score = sum(6.0 * max(weight.get(w, 1.0), 0.75) for w in thing) + sum(5.0 * max(weight.get(w, 1.0), 0.75) for w in on)
        # no thing asked for in an umbrella event: the plain sound, not one particular kind
        if not need["thing"] and set(e.get("tags", [])) & kinds:
            score -= 3.0
        # a sound of some other particular thing (a car's door) stands behind the plain one, both
        # when the cue names no thing and when it names one this sound does not carry
        if len(thing) < len(need["thing"]) or not need["thing"]:
            odd = particular(e, event, need["thing"])
            # (a kind inside an umbrella event already stood back above when no thing was asked)
            score -= 4.0 if [w for w in odd if need["thing"] or w not in kinds] else 0
        # what the cue's `when` says: a word the sound carries (opens, not closes), and the mood
        tags = set(e.get("tags", []))
        score += min(2.5, sum(max(weight.get(w, 1.0), 0.75) for w in told if w in tags))
        if mood and f.get("valence") in ("positive", "negative"):
            score += 2.0 if f["valence"] == mood else -2.0
        for w in feel:
            aspect, values = WANT[w]
            score += 1.5 if ch[aspect] in values else -1.5
        style = e["style"]
        if style == "voice":
            score -= 8.0 if e["group"] not in ("voice", "life", "creature") and not cue.get("voice") else 0.0
        else:
            cost = look_cost(e, direction.get("look"), order)
            score -= cost or 0.0
        if direction.get("theme"):
            score += 2.0 if direction["theme"] in e.get("theme", []) else (-1.0 if e.get("theme") else 0)
        if scale:
            score += 1.0 if f.get("scale") == scale else (-1.0 if f.get("scale") not in (scale, "medium") else 0)
        if direction.get("tone") == "cute":
            score += 0.7 if ch["bright"] == "bright" else 0
        elif direction.get("tone") in ("scary", "dark"):
            score += 0.7 if ch["bright"] == "dark" else 0
        if direction.get("pace") == "fast" and f.get("role") in REPEATS:
            score += 0.5 if f.get("rapid") else 0
        if f.get("role") in REPEATS:
            score += 0.3 * min(f.get("takes", 1), 5)
        if ambience and not wants_loop:
            score -= (2.0 if e["loop"] else 0) + (2.0 if e["measure"]["seconds"] > 10 else 0)
        if wants_loop and e["loop"]:
            score += 1.5       # made to loop, before a long recording that only can
        score -= GRADE_COST[e["qc"]["grade"]]
        score -= 1.0 if e.get("style_ok") is False else 0
        score += 1.0 if e["source"]["pack"] in used_packs else 0
        inside.append((-score, e["id"], e, thing, on))
    # An animal or a monster the library does not have: another one is not offered in its place.
    absent = None
    if kinds and need["thing"] and event.split(".")[0] == "creature" and not any(r[3] for r in inside):
        absent = sorted(w for w in kinds if _cache["share"].get(event, {}).get(w, 0) > 0 and stem(w) == w)
        inside = []
    # A generated sound stands behind an open-licence one that carries as much.
    best_open = max((len(r[3]) + len(r[4]) for r in inside if r[2]["style"] != "generated"), default=-1)
    inside = [(r[0] + 5.0,) + r[1:] if r[2]["style"] == "generated" and len(r[3]) + len(r[4]) <= best_open else r for r in inside]
    inside.sort(key=lambda r: r[:2]); elsewhere.sort(key=lambda r: r[:2])

    def pick(rows, n):
        # One per recording series and at most two per pack: the chooser needs different sounds to
        # choose between, not six doors of the same car.
        out, seen, packs = [], set(), Counter()
        for _, _, e, thing, on in rows:
            if e["series"] in seen or packs[e["source"]["pack"]] >= 2:
                continue
            seen.add(e["series"]); packs[e["source"]["pack"]] += 1
            missing = [w for w in need["thing"] if w not in thing] + [w for w in need["on"] if w not in on]
            item = {"id": e["id"], "event": e["event"], "what": line_of(e), "missing": missing}
            odd = particular(e, e["event"], need["thing"]) if missing else []
            if odd:
                item["is"] = odd      # asked an oven door, this is a car's: another thing, not a nearer one
            out.append(item)
            if len(out) == n:
                break
        return out

    candidates = pick(inside, count)
    others = pick(elsewhere, 3) if not candidates or candidates[0]["missing"] else []
    if not candidates and not others:
        # nothing filed under this event: its neighbours in the taxonomy, offered as another kind
        near = set(taxonomy[event].get("near", []))
        rows = sorted(((-(len(carried(e, need["thing"])) * 4.0 - GRADE_COST[e["qc"]["grade"]]), e["id"], e, carried(e, need["thing"]), carried(e, need["on"]))
                       for e in index if e["event"] in near and e["qc"]["grade"] != "X" and bool(e["loop"]) == wants_loop), key=lambda r: r[:2])
        others = pick(rows, 3)
    asked = need["thing"] + need["on"]
    code = presets_for(event, need["thing"], direction.get("look"), wants_loop)
    # The cue's `when` names a sound that is another event of the same family, and this event has
    # none of it ("wind through the square" asked as ambience.nature): show that event's sounds too.
    other = None
    if not need["thing"] and not cue.get("_hinted"):
        family, near = event.split(".")[0], set(taxonomy[event].get("near") or [])
        share = _cache["share"].get(event, {})
        for w in told:
            for name, rank in _cache["said"].get(w, []):
                # only the other event's own name counts ("wind" for ambience.wind), not every word it answers to
                if (name != event and w in (name.split(".")[1], stem(name.split(".")[1]))
                        and (name.split(".")[0] == family or name in near) and share.get(w, 0) < 0.2):
                    r = match_cue({**cue, "event": name, "_hinted": True}, direction, used_packs, 3)
                    if r.get("candidates"):
                        other = {"event": name, "because": w, "candidates": r["candidates"]}
                    break
            if other:
                break
    if not candidates and not others and absent is not None:
        level = "none"
        advice = (f'no {" ".join(need["thing"])} among the {event} sounds (it has: {", ".join(absent[:14])}). Another one is not a '
                  "stand-in: make it in code if a preset fits, else generate it")
    elif not candidates and not others:
        level, advice = "none", "nothing of this kind in the library: make it in code if a synth does this kind, else generate it"
    elif candidates and not candidates[0]["missing"]:
        level, advice = "exact", "choose among the candidates that miss nothing; read each line"
    elif others:
        level = "elsewhere"
        advice = (f'no {event} sound carries {", ".join(candidates[0]["missing"]) if candidates else ", ".join(asked)}; the sounds under '
                  '"elsewhere" do, but are filed as another kind: read them. Take one only if it is the sound you need')
    else:
        level = "kind"
        advice = (f'sounds of this kind, but none carries {", ".join(candidates[0]["missing"])}. Take one only if that difference '
                  "will not be heard as wrong in this game; otherwise make it in code (a synth kind) or generate it (a real thing)")
    if code and level != "exact":
        full = [c["preset"] for c in code if not c["missing"]]
        advice += (f'. In code: preset {", ".join(full)} is made for this' if full and need["thing"] else
                   f'. In code: {", ".join(c["preset"] for c in code)} (see `in_code`)')
        if level == "none":
            level = "code"
    if any(c.get("is") for c in candidates):
        advice += ('. A candidate with `is` is of another particular thing than the one asked: it is not a nearer match, '
                   "take it only if nobody would tell")
    if other:
        advice += (f'. The cue\'s `when` says "{other["because"]}": {other["event"]} has that (see `other_event`). '
                   "If that is the sound, change the cue's `event` to it")
    return {"id": cue.get("id"), "event": event, "asked": {k: v for k, v in need.items() if v}, "level": level,
            "candidates": candidates, **({"elsewhere": others} if others else {}), **({"other_event": other} if other else {}),
            **({"in_code": code} if code else {}), "advice": advice}


def cmd_match(args):
    table = json.loads(Path(args.cues).read_text(encoding="utf-8"))
    direction = {k: table.get(k) for k in ("look", "theme", "scale", "tone", "pace")}
    used, out = set(), []
    for cue in table["cues"]:
        r = match_cue(cue, direction, used, args.count)
        out.append(r)
    result = {"direction": direction, "cues": out,
              "next": ("For each cue write `pick` (one candidate id), or `source: \"code\"` with `preset` (one from in_code) or without "
                       "(your own code), or `source: \"missing\"`. A pick with `missing` words, or filed under another event, also needs "
                       "`stand_in: true`. `takes: 3` on a cue that repeats (steps, hits, shots) copies that many takes of the pick. "
                       "Then run take --cues <table> --out <audio dir> --code-out <source dir>")}
    text = json.dumps(result, ensure_ascii=False, indent=1)
    if args.out:
        Path(args.out).write_text(text, encoding="utf-8")
        levels = Counter(r["level"] for r in out)
        print(f"{len(out)} cues: " + ", ".join(f"{k} {v}" for k, v in levels.most_common()) + f" → {args.out}")
    else:
        print(text)


def cmd_search(args):
    seconds = None
    if args.seconds:
        low, _, high = args.seconds.partition("-")
        seconds = (float(low or 0), float(high or 1e9))
    out = search(args.query, args.look, args.theme, seconds, args.loop, args.count, set(args.used_pack or ()), args.event,
                 [s.strip() for s in args.style.split(",")] if args.style else None)
    print(json.dumps(out, ensure_ascii=False, indent=1))


def cmd_events(args):
    """The event list: name, when a game needs it, how many sounds, and what the library has under it
    (beings, things, materials, places: the words a cue's `thing` and `on` can ask for)."""
    index, taxonomy = load()
    table, has = defaultdict(Counter), defaultdict(Counter)
    for e in index:
        if e["qc"]["grade"] != "X":
            table[e["event"]][e["style"]] += 1
            f = e.get("facets", {})
            for w in set(f.get("being", []) + f.get("thing", []) + f.get("material", []) + f.get("place", [])):
                has[e["event"]][w] += 1
    wanted = set(words_of(" ".join(args.words))) if args.words else None
    for event in sorted(taxonomy):
        t = taxonomy[event]
        if event.startswith("misc.") or (wanted and not (wanted & set(t.get("say", []) + [event.split(".")[1]]))):
            continue
        c = table.get(event, Counter())
        n = sum(c.values())
        words = [w for w, k in has[event].most_common(40) if k >= (2 if n > 30 else 1) and not w.isdigit()][:22]
        code = [pid for pid, p in presets().items() if p["event"] == event]
        if args.markdown:
            print(f'| `{event}` | {t.get("use", "")} | {n} | {", ".join(words)} | {", ".join(code)} |')
        else:
            print(f'{event}\t{t.get("zh", "")}\t{n}\t' + " ".join(f"{k}:{v}" for k, v in c.most_common())
                  + f'\t{t.get("use", "")}\thas: {", ".join(words)}')


def cmd_take(args):
    index, taxonomy = load()
    by_id = {e["id"]: e for e in index}
    dest = Path(args.out)
    dest.mkdir(parents=True, exist_ok=True)
    credits = set()
    opened = {}
    ids = list(args.ids)
    table = None
    if args.cues:
        # The sound table's picks. A pick filed under another event than the cue's is a stand-in:
        # it is taken only when the cue says so (`stand_in: true`), and is listed as one.
        table = json.loads(Path(args.cues).read_text(encoding="utf-8"))
        known_presets, stand_ins, in_code, off_look = presets(), [], [], []

        def refuse(cue, why):
            # a pick that is not taken leaves no file behind from an earlier run
            print(f'{cue["id"]}: {why}', file=sys.stderr)
            for k in ("files", "credit", "differs"):
                cue.pop(k, None)
            if cue.get("source") == "library":
                cue.pop("source")

        for cue in table["cues"]:
            if cue.get("source") == "code":
                if cue.get("preset") and cue["preset"] not in known_presets:
                    close = [p for p in known_presets if set(cue["preset"].split("_")) & set(p.split("_"))][:5]
                    print(f'{cue["id"]}: no preset "{cue["preset"]}"; nearest: {", ".join(close) or "see references/synth-presets.md"}', file=sys.stderr)
                elif cue.get("preset"):
                    in_code.append(cue["preset"])
                continue
            sound = cue.get("pick")
            if not sound:
                continue
            e = by_id.get(sound)
            if not e:
                refuse(cue, f"unknown id {sound}"); continue
            said = {stem(w) for w in words_of(" ".join(str(cue.get(k) or "") for k in ("thing", "on", "when", "ask", "id")).replace("-", " ").replace("_", " "))}
            moving = sorted(CONTINUOUS & said)
            if moving and e["event"].split(".")[0] in HITS and not (CONTINUOUS & set(e.get("tags", []))):
                refuse(cue, f'{sound} is a single hit ({e["event"]}, {e["measure"]["seconds"]:.2f} s) and the moment goes on ({", ".join(moving)}): '
                            'a hit does not stand in for it. Generate it or make it in code')
                continue
            if e["event"] != cue.get("event") and not cue.get("stand_in"):
                refuse(cue, f'{sound} is {e["event"]}, the cue asks {cue.get("event")}. If that is the sound the moment needs, change the '
                            'cue\'s event to it; to use it as a stand-in set "stand_in": true and say so when you hand over')
                continue
            # the thing or surface the cue names and this sound does not carry
            tl = e.get("tags", [])
            # a word that names the sound's own event ("game over" for a lose sting, "coin" for a coin
            # sound) is carried by the event itself; "game over" is read as one word, gameover
            tags = set(tl) | {tl[i] + tl[i + 1] for i in range(len(tl) - 1)} | set(taxonomy.get(e["event"], {}).get("say", []))
            lacks = [w for w in dict.fromkeys(stem(w) for w in words_of((cue.get("thing") or "") + " " + (cue.get("on") or "")) if w not in STOP)
                     if w not in tags]
            odd = particular(e, e["event"], lacks) if lacks and e["event"] in taxonomy else []
            if lacks and not cue.get("stand_in"):
                refuse(cue, f'{sound} does not carry {", ".join(lacks)}' + (f' (it is of: {", ".join(odd)})' if odd else "")
                            + '. Set "stand_in": true only if that will not be heard as wrong; otherwise a preset in code, or "source": "missing"')
                continue
            if lacks or e["event"] != cue.get("event"):
                f = e.get("facets", {})
                said = line_of(e).split(" | ")[0]
                plain = "" if f.get("being") or f.get("thing") else "a plain " + e["event"].split(".")[1].replace("_", " ") + ": "
                cue["differs"] = (f'asked {", ".join(lacks)}; ' if lacks else "") + "this is " + plain + said + (
                    f' ({e["event"]})' if e["event"] != cue.get("event") else "")
                stand_ins.append(f'{cue["id"]} ({cue["differs"]})')
            else:
                cue.pop("differs", None)
            # several takes of one recording, for a cue that fires again and again
            want = cue.get("takes") if isinstance(cue.get("takes"), int) else 1
            series = [i for i in _cache["takes_of"].get(e["series"], []) if by_id[i]["event"] == e["event"]]
            chosen = [sound] + [i for i in series if i != sound][:max(0, min(want, 8) - 1)]
            ids += chosen
            # a sound made for another look than the game's: a retro blip in a cartoon or realistic game, or
            # a recording in a pixel game. Recorded foley in a cartoon game is common and is not flagged.
            look, fits = table.get("look"), e.get("looks") or []
            off = fits and e["style"] not in ("voice", "musical") and (
                (look == "pixel" and "pixel" not in fits) or (look in ("cartoon", "realistic") and fits == ["pixel"]))
            if off:
                cue["look_differs"] = f'{"/".join(e["looks"])} sound in a {look} game'
                off_look.append(f'{cue["id"]} ({cue["look_differs"]})')
            else:
                cue.pop("look_differs", None)
            cue["source"] = "library"
            cue["files"] = [i + Path(by_id[i]["file"]).suffix for i in chosen]
            cue["credit"] = f'{e["source"].get("title") or e["source"]["pack"]} by {e["source"]["author"]} ({e["source"]["licence"]})'
    for sound in dict.fromkeys(ids):
        e = by_id.get(sound)
        if not e:
            print(f"unknown id {sound}", file=sys.stderr)
            continue
        group = e["group"]
        if group not in opened:
            opened[group] = zipfile.ZipFile(LIB / f"{group}.zip")
        target = dest / (sound + Path(e["file"]).suffix)
        target.write_bytes(opened[group].read(e["file"]))
        credits.add(f'{e["source"].get("title") or e["source"]["pack"]} by {e["source"]["author"]} ({e["source"]["licence"]})')
        print(target)
    if table is not None:
        # generated sounds keep their own credit in the cue
        credits.update(c["credit"] for c in table["cues"] if c.get("source") == "generated" and c.get("credit"))
    print("credits:", "; ".join(sorted(credits)))
    if table is not None:
        Path(args.cues).write_text(json.dumps(table, ensure_ascii=False, indent=1), encoding="utf-8")
        left = [c["id"] for c in table["cues"] if not c.get("files") and c.get("source") not in ("code",)]
        coded = [c["id"] for c in table["cues"] if c.get("source") == "code"]
        print(f'with a file: {sum(1 for c in table["cues"] if c.get("files"))}; made in code: {len(coded)}; '
              f'without a sound: {", ".join(left) or "none"}')
        if stand_ins:
            print("stand-ins, to name when you hand over: " + "; ".join(stand_ins))
        if off_look:
            print("made for another look than the game's (replace them from the same event, or name them when you hand over): " + "; ".join(off_look))
        if in_code:
            synth = SYNTH.parent
            if args.code_out:
                code_dest = Path(args.code_out)
                code_dest.mkdir(parents=True, exist_ok=True)
                for name in ("sfx_synth.js", "synth_presets.json"):
                    shutil.copy(synth / name, code_dest / name)
                print(f'presets in code ({", ".join(dict.fromkeys(in_code))}): sfx_synth.js and synth_presets.json copied to {code_dest}; '
                      "how to play them is in references/synth-presets.md")
            else:
                print(f'presets in code ({", ".join(dict.fromkeys(in_code))}): the engine is not in the game yet. Run take again with '
                      f"--code-out <the game's source folder, e.g. src/audio>, or copy {synth}/sfx_synth.js and synth_presets.json there")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = parser.add_subparsers(dest="cmd", required=True)
    s = sub.add_parser("search")
    s.add_argument("query"); s.add_argument("--look", choices=["pixel", "cartoon", "realistic"]); s.add_argument("--theme")
    s.add_argument("--seconds"); s.add_argument("--loop", action="store_true"); s.add_argument("--count", type=int, default=3)
    s.add_argument("--used-pack", action="append"); s.add_argument("--event"); s.add_argument("--style")
    s.set_defaults(fn=cmd_search)
    ev = sub.add_parser("events"); ev.add_argument("words", nargs="*"); ev.add_argument("--markdown", action="store_true")
    ev.set_defaults(fn=cmd_events)
    m = sub.add_parser("match")
    m.add_argument("cues"); m.add_argument("--out"); m.add_argument("--count", type=int, default=6)
    m.set_defaults(fn=cmd_match)
    t = sub.add_parser("take")
    t.add_argument("--out", required=True); t.add_argument("--cues"); t.add_argument("--code-out"); t.add_argument("ids", nargs="*")
    t.set_defaults(fn=cmd_take)
    args = parser.parse_args()
    args.fn(args)
