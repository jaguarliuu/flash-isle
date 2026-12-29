# Sounds made in code

Seventy presets for `assets/synth/sfx_synth.js`: sounds a synth does well (blips, beeps, buzzes,
sweeps, pops, whooshes, thuds, bells) and the kinds the library lacks (tyres, balls, insects, a
referee's whistle, a small engine). Use one when `find_sound.py match` lists it under `in_code`,
or when a sound must follow the game (a pitch that rises with a combo, an engine that follows
speed). Do not write synth numbers of your own unless no preset is close: a preset was rendered
and measured, a blind one was not.

## Use

`find_sound.py take --cues … --code-out src/audio` copies `assets/synth/sfx_synth.js` and
`assets/synth/synth_presets.json` into the game's source when a cue uses a preset (or copy the
two files there yourself), then:

```js
import { play } from "./audio/sfx_synth.js";
import presets from "./audio/synth_presets.json";

play(audio.context, audio.bus("sfx"), presets.coin);                               // one shot
play(audio.context, audio.bus("sfx"), presets.coin, { rate: 1 + streak * 0.06 });  // pitch follows the game
const engine = play(audio.context, audio.bus("sfx"), presets.engine_small_loop, { gain: 0.5 });
engine.playbackRate.value = 0.8 + speed * 0.9;                                     // a loop: keep it, steer it, stop() it
```

- Every preset is levelled like the library's sounds, so the same bus volumes hold.
- Vary a sound that repeats with `rate` between 0.94 and 1.06, not by editing the preset.
- In the sound table, write `"source": "code", "preset": "<id>"` for the cue.
- A preset may be changed for the game (a lower `f` for a bigger thing, a longer `seconds`), but
  then check it: render it in the page and look at its length and level.

## What was checked

Each preset was rendered with the same code the game runs and put through the file check a
library sound gets (length for its event, how soon it is audible, one sound, a complete tail, no
clipping, the loop seam): 69 pass, 1 is usable with a note (`wind_gust` is a single gust in an
event of loops). Against the library's own sounds of the same event, 32 of the 54 that can be
compared sit inside the library's range of brightness and length; 22 sit outside, mostly because
a synthesised thud or whoop is purer and darker than a recording. **None was listened to.** Tell
the person which cues are made in code, so they know what to listen for.

## The presets

| Preset | Event | What it is | Seconds | Stands for | Looks |
|---|---|---|---|---|---|
| `ui_click` | `ui.click` | a short dry click | 0.06 |  | any |
| `ui_hover` | `ui.hover` | a faint high tick | 0.04 |  | any |
| `ui_confirm` | `ui.confirm` | two rising notes | 0.24 |  | any |
| `ui_back` | `ui.close` | two falling notes | 0.22 |  | any |
| `ui_error` | `ui.error` | a low double buzz | 0.30 | buzz, buzzer, wrong | any |
| `ui_error_soft` | `ui.error` | a gentle falling uh-oh | 0.44 | uhoh, deny | cartoon |
| `ui_toggle` | `ui.toggle` | a double click | 0.09 |  | any |
| `ui_open` | `ui.open` | a short rising sweep | 0.18 |  | any |
| `ui_close` | `ui.close` | a short falling sweep | 0.18 |  | any |
| `ui_type` | `ui.type` | one key tick | 0.04 |  | any |
| `notification` | `ui.confirm` | a two-note bell | 0.60 | notification, ding, bell | any |
| `coin` | `reward.coin` | two rising square notes, the arcade coin | 0.30 |  | pixel, cartoon |
| `coin_bell` | `reward.coin` | a small bright bell, two partials | 0.40 |  | cartoon, realistic |
| `cash_register` | `reward.coin` | a drawer knock then two bell rings | 0.50 | cash, register, purchase, sale | any |
| `gem` | `reward.gem` | four bell notes climbing | 0.52 |  | any |
| `powerup` | `reward.powerup` | a six-note square arpeggio up | 0.62 |  | pixel, cartoon |
| `powerup_sweep` | `reward.powerup` | a rising buzzy sweep | 0.50 |  | any |
| `pop` | `reward.pop` | a quick rising pop | 0.12 | pop, bubble, balloon | any |
| `bubble` | `liquid.bubble` | one rising bubble | 0.14 |  | any |
| `sparkle` | `magic.cast` | six scattered high bell blips | 0.70 | sparkle, twinkle, glitter, shine | any |
| `confetti_pop` | `jingle.win` | a pop, then paper flutter | 0.50 | confetti, party | any |
| `level_up` | `jingle.win` | four rising notes ending on a bell | 0.75 | levelup | any |
| `win_jingle` | `jingle.win` | a six-note fanfare with bass | 1.30 | fanfare | pixel, cartoon |
| `lose_jingle` | `jingle.lose` | four falling notes and a low drop | 0.90 |  | any |
| `jump` | `move.jump` | a soft rising whoop | 0.20 |  | cartoon |
| `jump_retro` | `move.jump` | a rising square chirp | 0.18 |  | pixel |
| `land` | `move.land` | a low thud with dust | 0.18 |  | any |
| `body_fall` | `move.land` | a heavy body thump | 0.34 | body, thud, fall | any |
| `footstep` | `move.footstep` | a soft dull step | 0.07 |  | any |
| `whoosh` | `move.whoosh` | air passing, up then down | 0.35 |  | any |
| `dash` | `move.whoosh` | a short bright rush | 0.22 | dash, boost | any |
| `fall_whistle` | `move.fall` | a long falling whistle | 0.90 | whistle, slide | cartoon, pixel |
| `slide_whistle_up` | `move.jump` | a rising slide whistle | 0.50 | whistle, slide | cartoon |
| `slip` | `move.whoosh` | a wobbling upward zip | 0.40 | slip, zip | cartoon |
| `boing` | `object.spring` | a springy wobble dying away | 0.50 | boing, spring, bounce | cartoon |
| `hit` | `impact.generic` | a short punchy hit | 0.14 |  | any |
| `hit_heavy` | `impact.generic` | a deep heavy impact | 0.30 | heavy, thump | any |
| `laser` | `ranged.laser` | a falling zap | 0.22 |  | pixel, cartoon |
| `explosion` | `destroy.explosion` | a crack, then a long low rumble | 1.00 |  | any |
| `magic_cast` | `magic.cast` | a rising shimmer | 0.60 |  | any |
| `teleport` | `magic.teleport` | a fast rising warble | 0.50 |  | any |
| `whip_crack` | `move.whoosh` | a swish, then a sharp crack | 0.30 | whip, crack | any |
| `hurt` | `life.hurt` | a falling wobbly square | 0.22 |  | pixel, cartoon |
| `heartbeat` | `life.heartbeat` | lub-dub, loops at 70 a minute | 0.89 loop | heartbeat, pulse, health, low | any |
| `alarm` | `ambience.alarm` | two alternating tones, loops | 0.83 loop | alarm, warning, siren | any |
| `countdown_beep` | `ui.timer` | one short beep | 0.14 | countdown, beep | any |
| `countdown_go` | `ui.timer` | one long higher beep | 0.45 | countdown, go, start | any |
| `timer_tick` | `ui.timer` | one clock tick | 0.04 | tick, clock | any |
| `time_up` | `ui.timer` | three falling beeps | 0.60 | time, hurry, warning | any |
| `tire_screech` | `vehicle.brake` | a narrow squeal that dies away | 0.80 | tire, tyre, screech, skid, brake | any |
| `tire_drift_loop` | `vehicle.brake` | a held tyre squeal, loops while drifting | 1.00 loop | tire, tyre, drift, skid, screech | any |
| `ball_bounce` | `impact.ball` | a small rubber ball bounce | 0.16 | ball, bounce | any |
| `basketball_bounce` | `impact.ball` | a heavy ball on a hard floor, with a ring | 0.30 | basketball, ball, bounce, dribble | any |
| `ball_kick` | `impact.ball` | a boot on a ball | 0.20 | football, soccer, ball, kick | any |
| `net_swish` | `impact.ball` | a ball through a net | 0.30 | net, swish, basketball, goal | any |
| `insect_buzz_loop` | `creature.insect` | a steady wing buzz, loops | 0.71 loop | insect, bee, fly, buzz, swarm, mosquito | any |
| `wing_flutter` | `creature.insect` | a short soft flutter | 0.40 | wing, flutter, moth, butterfly, bird | any |
| `referee_whistle` | `vehicle.horn` | a trilled pea whistle | 0.55 | whistle, referee | any |
| `gear_ratchet` | `object.tool` | eight quick metal clicks | 0.45 | gear, ratchet, clockwork, crank, winding | any |
| `engine_small_loop` | `vehicle.car` | a small motor putter, loops; set the play rate to follow speed | 0.62 loop | engine, motor, mower, kart, toy, small | any |
| `conveyor_loop` | `ambience.machine` | a low belt hum with ticking rollers, loops | 1.00 loop | conveyor, belt, factory | any |
| `wind_gust` | `ambience.wind` | one gust rising and falling | 1.40 | gust, updraft | any |
| `wind_loop` | `ambience.wind` | steady wind with a slow swell, loops | 3.00 loop |  | any |
| `rain_loop` | `ambience.rain` | steady rain, loops | 2.00 loop |  | any |
| `splash` | `liquid.splash` | a small splash | 0.40 |  | any |
| `water_drip` | `liquid.splash` | one drop into water | 0.12 | drip, drop, droplet | any |
| `pen_scratch` | `object.paper` | a pen stroke on paper | 0.35 | pen, pencil, scratch, draw, brush, ink | any |
| `sizzle_loop` | `ambience.fire` | frying with small crackles, loops | 1.20 loop | sizzle, fry, cooking | any |
| `sand_pour` | `impact.soft` | sand running out | 0.90 | sand, pour, grain | any |
| `camera_shutter` | `ui.click` | two mechanical clicks | 0.12 | camera, shutter, photo | any |
