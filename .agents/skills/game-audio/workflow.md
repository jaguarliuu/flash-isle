闪游岛轻量版收录 512 个标注为 CC0 的短音效，覆盖 84 类事件。保留原始来源和搜索工具，未收录音乐、语音及环境长循环。需要完整音效库时，从[原始技能页](https://meshy.land/zh/skills/game-audio)自行取得资源，解压后将 GAME_AUDIO_LIB 指向包含 index.json.gz 和分类 ZIP 的目录。

## 1. Write the sound table first

When the game is playable, write `public/audio/cues.json`: the game's sound direction once, then
one entry for every moment that should make a sound. A small game has 10 to 20. Read the game's
code for them: every input the player gives, every change of state, every reward and every failure.

```json
{ "look": "cartoon", "theme": "nature", "scale": "small", "tone": "cute", "pace": "calm",
  "cues": [
    { "id": "land",  "event": "move.land",   "on": "grass", "feel": ["soft"], "when": "the player touches the ground" },
    { "id": "gull",  "event": "creature.animal", "thing": "seagull", "when": "a gull is knocked off the castle" },
    { "id": "coin",  "event": "reward.coin", "feel": ["bright"], "when": "a coin is collected; pitch rises with the streak" },
    { "id": "waves", "event": "ambience.water", "thing": "sea", "loop": true, "when": "all through the beach level" }
  ] }
```

**The direction is the game's, decided once from `art/direction.md` and how the game plays.**
The same event sounds different in different games; these five fields are how the search knows
which game this is.

| Field | Values | It decides |
|---|---|---|
| `look` | `pixel` (pixel or arcade art), `cartoon` (every other stylised look, flat 2D included), `realistic` | retro synth, designed, or recorded sounds first. One game, one look |
| `theme` | fantasy, scifi, horror, military, nature, modern, casual, arcade (optional) | sounds made for that world first |
| `scale` | `small` (toys, bugs, tiny characters), `normal`, `large` (mechs, giants, heavy vehicles) | light and bright, or heavy and deep |
| `tone` | `cute`, `neutral`, `serious`, `scary` | brighter or darker sounds |
| `pace` | `calm`, `fast` | for a fast game, short sounds that can fire many times a second |

**Each cue names an event, then only what the ear would miss.**

- `event`: one name from [references/events.md](references/events.md) (110 events, each with when a
  game needs it, what the library has under it, and the presets that make it in code). Choose the
  event for what the player hears happen.
- `thing`: who or what makes the sound, whenever the game shows it and another one would be heard
  as wrong: `"seagull"`, `"basketball"`, `"whistle"`, `"mower"`, `"sword"`. Say it even when the
  event's `Has` column does not list it. Do not bend the cue toward what the library has (a
  referee's whistle is not a `ui.tone`): a thing the library lacks comes back as such, a preset
  in code may cover it, and the miss is recorded so the library can grow.
- `on`: the surface, material or place (`"grass"`, `"metal"`, `"cave"`), on the same condition.
- `feel`: at most two of short, quick, long, big, heavy, small, light, deep, low, high, bright,
  soft, gentle, hard, sharp. These are measured, so they rank reliably.
- `loop: true` for a bed that repeats under the scene (wind, rain, a crowd, machinery).
- `when`: the moment in the game, in plain words. The search reads it too: "the door *opens*"
  brings opening doors before closing ones, "a villager *cheers*" brings glad voices before
  gasps, and a kind named only here ("a *bird* sings") is taken as the thing. It does not replace
  `thing`: what must not be another thing goes in `thing`.
- `takes: 3` on a cue that fires again and again with the same recording (steps, hits, shots, a
  creature's call): that many takes of the pick are copied, to play in turn.
- One sound per cue: "kitchen chatter and a bell" is two cues. **Music is not a cue**: no
  background-music entries here; the track is made in section 5.
- The usual cues by kind of game are in [references/cue-sheets.md](references/cue-sheets.md).

## 2. Fill each cue: library, code, generation

A cue the library matches exactly takes the library's sound. A cue it does not match goes by what
the sound is, not by how close the nearest candidate looks:

| the cue is | not matched exactly → |
|---|---|
| a sound a synth does well (a click, beep, blip, chime, pop, power-up, sweep, whoosh, a short sting) | code: a preset |
| a real thing the player watches (an animal, a crowd, a vehicle, a particular object, a voice) | generate it |
| a plain background moment the player will not single out (a generic step, a plain door) | a library stand-in is fine |

Unfilled cues stay missing.

1. **Match the whole table at once** (free, instant):
   `python -X utf8 "$S/scripts/find_sound.py" match public/audio/cues.json --out audio-candidates.json`
   Every cue comes back with a `level` and up to six `candidates`, each a line saying what it is:
   who or what, the action, the material, how it was made, its length, its size, how many takes.

   | level | what it means | do |
   |---|---|---|
   | `exact` | sounds of this event that carry the thing and the surface you named | read the lines and pick the one that fits this game |
   | `kind` | sounds of this event, but none carries what `missing` lists: a bounce, not a *basketball* | pick one only if that difference will not be heard as wrong; otherwise go to step 3 |
   | `elsewhere` | the thing exists, filed under another event (listed under `elsewhere`) | read those lines; pick one with `"stand_in": true` only if it is the sound you need |
   | `none` | the library has nothing of this kind, or not this animal (another animal is never offered in its place) | go to step 3 |
   | `bad_event` | the event name is not in the list | choose one of the names it suggests |

   Two more things may come with a cue. A candidate with `is` is of another particular thing
   than the one asked (asked an oven door, this is a *car's*): it is not a nearer match. And
   `other_event` appears when the cue's `when` names a sound filed as another event of the same
   family ("wind through the square", asked as `ambience.nature`): if that is the sound, change
   the cue's `event` to it and pick from there.

2. **Choose.** You are the last check: the search ranks by name and measurement, and one result
   in six is not what its rank suggests. For each cue write `"pick": "<candidate id>"`, or
   `"source": "code"`, or `"source": "missing"`. Prefer candidates from packs you already picked
   from, so the game sounds like one world, and ones with several takes for sounds that repeat.
   A wrong sound is worse than no sound: when no candidate is the thing, do not pick.
   A pick that misses a word you asked for, or is filed under another event, is a stand-in: it
   is taken only with `"stand_in": true`. Set it when the player would not tell the difference
   (a plain door for an oven door), never for another thing or another feeling (a car door for
   an oven door, a gasp for a cheer): those cues go to code or generation (the table above). A
   moment that goes on (a log rolling, a crate dragged, an engine running, water pouring) is never
   stood in by a hit: `take` refuses it.
3. **Code** for a sound that must follow the game (a pitch that rises with a combo, an engine
   that follows speed) and for the kinds a synth does well: blips, beeps, buzzes, sweeps, pops,
   whooshes, tyre squeal, a ball's bounce, an insect's buzz. The measured presets are in
   [references/synth-presets.md](references/synth-presets.md); do not write synth numbers blind.
4. For original effects when needed use Sound or leave missing. Check any generated files.
5. **Take the picks**:
   `python -X utf8 "$S/scripts/find_sound.py" take --cues public/audio/cues.json --out public/audio --code-out src/audio`
   It copies the files (and the takes asked for), writes `source`, `files`, `credit` and, for a
   stand-in, `differs` into each cue; copies the synth and its presets into `--code-out` when a
   cue uses a preset; refuses a pick that needs `stand_in` and has none, and a hit taken for a
   moment that goes on; and prints the stand-ins, the picks made for another look than the game's
   (`look_differs` in the cue: a retro blip in a cartoon game; replace it from the same event if
   you can), and the cues still without a sound. A cue left `missing` keeps its fields: the list of misses is what the
   library is extended from.

Run `take` once more after step 4: it leaves the generated cues as they are and prints the count
of cues still without a sound.

For one quick lookup outside the table, `python -X utf8 "$S/scripts/find_sound.py" search "coin pickup, bright" --look cartoon`
takes a phrase and answers the same way.

## 3. Check every file you did not take from the library

```
python -X utf8 "$S/scripts/check_audio.py" <file.wav> --event move.jump --want-seconds 0.5
python -X utf8 "$S/scripts/check_audio.py" public/audio --cues public/audio/cues.json     # a folder: one line a file
```

Library sounds were checked when they entered it, and the folder check passes them by. A
supplied or generated WAV is checked here:
length for its event, how soon it becomes audible, one sound and not several, not cut off, not
clipped, and for a loop whether its seam clicks. `redo` means do not use it as it is (for a generated file: change the prompt and generate once
more); `usable` names what to fix (usually: cut the silent lead-in). The event names are listed by
`python -X utf8 "$S/scripts/find_sound.py" events`.

If music arrives as MP3, that script cannot read it. Check it where it will play: copy
`scripts/check_music.html` next to the game's `index.html`, open
`check_music.html?file=audio/music-level.mp3&bpm=120&bars=28` in the game's preview and read the
JSON on the page (the page title becomes `music-check: ok`, `usable` or `redo`). It gives the
length against what was asked, the measured tempo, whether the track has an intro or an ending
(either breaks a loop), holes, `loop_plan` (where to set the loop points so that neither is
heard) and the gain that puts the track under the effects. Delete the page before the game ships.

## 4. Wire it in

- Load each file once, decode it, and play it through the project’s audio buses (`sfx`, `ui`,
  `music`) so the person's volume and mute apply.
- A cue's `files` is a list. With several takes, play them in turn, each with a pitch varied by
  a few percent; with one, vary the pitch alone.
- A cue with `"source": "code"` and a `preset` plays through `sfx_synth.js` (copied by `take
  --code-out`); the three lines of use are in [references/synth-presets.md](references/synth-presets.md).
- Volumes by kind, as a start: interface 0.5, the player's own actions 0.8, hits and rewards 1,
  ambience 0.3, music 0.4. Library sounds share one loudness, so these numbers hold across packs.
- A cue that fires many times a second (a machine gun, a swarm) plays at most once every 50 ms.
- A cue with `"play": [start, seconds]` plays only that part of its file (Web Audio:
  `source.start(0, start, seconds)`).


Keep credits and flag substitutions. Only claim tests actually performed.

Optional prompt examples for original audio only: [SFX](references/sfx-prompts.md), [music](references/music-prompts.md). Use the available audio tool’s actual constraints.
