# Original sound effect prompts
Use the current audio tool constraints and verify output format.
## The shape of a prompt

Describe the action, where it happens and how it is performed, not a category:

```
<what makes the sound and what it is made of> <does what>, <character>, <how it starts and ends>, <the space>, single sound, no music, no voice
```

- **Character** comes from the game's art direction (table below): the same event sounds
  different in a toy world and in a haunted manor.
- **How it starts and ends**: "sharp attack", "immediate", "short tail", "stops dead",
  "rings for one second". A game sound must start at once.
- **The space**: "close, dry, no reverb" for anything the player triggers; a space only for
  things that are far or large.
- Ask for one thing. Counts ("four knocks") are not followed reliably: generate one knock and
  repeat it in code.
- The shortest length is 0.5 s. For a click, a tick or a pop ask for 1 s and "very short", then
  cut the silence (`check_audio.py` reports it): at 0.5 s the smallest sounds come back empty.
- Ask for the sound at a normal level and turn it down in the game. Words that mean quiet
  ("soft, gentle, small, muted") stacked on a short sound give a file with nothing in it. Use at
  most one of them, and for anything under a second add "clearly audible, close".
- Always `options.format: "wav"` and an `out` ending in `.wav`, so the file can be measured and a
  loop has no gap.

| The direction says | Character words |
|---|---|
| toy, plastic, candy, playful, cartoon | cartoonish, exaggerated, bright, rounded, bouncy, clean |
| storybook, cozy, paper, pastel | warm, rounded, mellow, wooden, clear |
| pixel, chiptune, retro | 8-bit, square wave, crunchy, arcade |
| sci-fi, moon base, neon | synthetic, sleek, digital, glassy |
| realistic, gritty | natural, recorded, detailed, weighty |
| haunted, gothic, horror | dark, hollow, distant, cold |

## Recipes by event

Replace `<character>` with the words above. Lengths are what to ask for.

| Event | Prompt | Seconds | Loop |
|---|---|---|---|
| Jump | A quick springy upward whoosh as a small character jumps, `<character>`, immediate start, rising pitch, stops dead, close and dry, single sound, no music, no voice | 0.5 | no |
| Land | A soft thud of small feet landing on `<ground>`, `<character>`, sharp start, very short tail, close and dry, single sound | 0.5 | no |
| Footstep | One footstep on `<grass / wood / stone / snow / metal>`, `<character>`, close and dry, single step, no ambience | 0.5 | no |
| Pick-up, coin | A coin picked up: one bright metallic ping with a tiny upward shimmer, `<character>`, immediate start, short ring, dry, single sound | 0.5 | no |
| Reward, match, pop | A satisfying soft pop with a small sparkle, `<character>`, immediate start, very short, dry, single sound | 0.5 | no |
| Power-up, level up | A rising magical sweep ending in a bright chime, `<character>`, starts at once, one second, dry | 1.0 | no |
| Error, denied | A low double buzz meaning "not allowed", `<character>`, immediate start, short, dry, no voice | 0.5 | no |
| Whoosh, swing, throw | A fast swish of air as something is swung past, `<character>`, immediate start, half a second, close and dry, no impact | 0.5 | no |
| Hit, bump | A solid `<material>` knock as two objects bump, `<character>`, sharp attack, very short tail, close and dry, single hit | 0.5 | no |
| Hurt | A short `<character>` "oof" of a small creature being bumped, no words, close and dry, single sound | 0.6 | no |
| Explosion | A `<small / large>` explosion: sharp crack then a low boom and falling debris, `<character>`, immediate start, outdoors, one event | 2.0 | no |
| Break | A `<wooden crate / glass / clay pot>` smashing into pieces, `<character>`, sharp start, short scatter of debris, close | 1.2 | no |
| Door | A `<wooden / metal / sliding sci-fi>` door opening, `<character>`, starts at once, one second, small room | 1.2 | no |
| Animal | One short `<meow / bark / bleat / quack / ribbit / chirp>` of a `<animal>`, `<character>`, close and dry, single call, no background | 0.8 | no |
| Engine | A small `<kart / car / motorbike>` engine running at a steady `<idle / mid speed>`, even and continuous, no gear changes, no tyre noise | 6 | yes |
| Skid | Tyres skidding on asphalt in a tight turn, `<character>`, one continuous squeal, close | 1.5 | no |
| Ambience | `<Steady light rain on leaves / wind over open grass / forest birds at morning / waves on a pebble beach / a quiet city street at night>`, even and continuous, no sudden events, no music | 20 | yes |
| Timer tick | One clear clock tick, clearly audible and close, `<character>`, immediate, very short, dry | 1.0, then cut | no |
| Countdown warning | A single urgent beep, `<character>`, immediate start, short, dry | 0.5 | no |
| UI click | A clear button click, clearly audible and close, `<character>`, immediate, very short, dry | 1.0, then cut | no |
| Magic | A spell cast: a quick shimmer rising into a soft burst of `<fire / ice / light>`, `<character>`, starts at once, one second | 1.2 | no |

## Three takes that differ

A repeated event needs variants. Do not send the same prompt three times; change one word:
"small / medium / slightly heavier", or "low / middle / higher pitch". Save them as
`<event>-1.wav`, `-2.wav`, `-3.wav`; the game plays them in turn.
