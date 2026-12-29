# What a game gives a sound to

Read from 123 finished web games: a game names a median of 16 sounds (4 at the low end, 27 at the
high end). The table is how many of those games have each sound; start a new game's table from
the top and stop where the game has no such moment.

| In this many of 123 games | Cue | The library calls it | Notes |
|---|---|---|---|
| 98 | Interface click, select, toggle | `ui.click` | the most common sound of all; keep it short and quiet |
| 83 | Win, level complete | `jingle` | a sting, not music |
| 59 | Hit, bump, knock | `impact.generic`, or the material: `impact.wood`, `impact.metal`, `impact.glass`, `impact.soft` | choose the material of the thing that is hit |
| 55 | Lose, game over | `jingle` | falling notes |
| 55 | Reward: pop, match, star, upgrade | `reward.pop`, `reward.powerup` | in a combo, raise the pitch each step: make it in code or vary `pitch` |
| 53 | Land, place, drop, snap into place | `impact.soft`, `ui.drop` | |
| 47 | Whoosh: throw, swing, dash, launch | `move.whoosh` | |
| 46 | Not allowed, wrong, miss | `ui.error` | low and short |
| 39 | Door, lid, drawer, page, lock | `object.door`, `object.lock`, `object.paper` | |
| 28 | An animal's call | `creature.animal` | name the animal in the request; the library has cats, dogs, birds, frogs and farm animals, and answers `event` with the animal in `unmet` when it has none: leave that cue missing and say so (the person may ask for it to be generated) |
| 26 | Splash, pour, bubble | `liquid.splash`, `liquid.bubble` | |
| 26 | Break, crack, snip, chop, dig | `destroy.wood_break`, `destroy.glass_break`, `destroy.rock_break`, `melee.blade` | |
| 25 | Coin, buy, sell | `reward.coin` | |
| 24 | Jump, hop, bounce | `move.jump`, `object.spring` | |
| 24 | Magic, sparkle, poof, grow | `magic.cast`, `magic.fire`, `magic.teleport` | |
| 22 | Footstep | `move.footstep` | pick by ground; three or more takes |
| 21 | Explosion, burst, firework | `destroy.explosion` | |
| 20 | Hurt, damage | `life.hurt` | |
| 18 | Shot, laser, arrow, cannon | `ranged.gunshot`, `ranged.laser`, `ranged.cannon` | |
| 18 | Timer, countdown, warning | `ui.timer`, `life.low_health`, `ambience.alarm` | |

Half of those games also play music in the background.

Nearly half of the names fit none of these rows: confetti, steam, dust, shutter, sizzle, stamp.
They are the sounds of what makes each game itself. List them too: search the library with the thing and the action, make the simple ones in code, and name the ones left missing when you hand over.

## By kind of game

| Kind | Cues beyond the common ones |
|---|---|
| Platformer, runner | jump, land, footsteps, coin with rising streak, spring, fall, checkpoint |
| Shooter | shot per weapon, reload, empty, bullet impact, enemy down, low-health warning |
| Racing, driving | engine loop whose pitch follows speed (code, or a looping file with `playbackRate`), skid, crash, boost, countdown beeps |
| Action, fighting | swing and hit as a pair, three weights of hit, block, knock-down, an announcer |
| Adventure, RPG | footsteps by ground, doors, chest, pick-ups, spells, creatures, an ambience loop per place |
| Tower defence, strategy | place, one shot per tower kind, enemy down, coins, wave start, a leak warning |
| Puzzle, match | select, drop, match with rising pitch, invalid move, time warning, praise |
| Card, board | card slide, shuffle, deal, dice, chips, a piece set down, turn change |
| Clicker, merge, idle | tap (very short, it plays many times a second), coin, merge, upgrade |
| Simulation, cooking, farm | material sounds of each tool, liquids, animals, a place's ambience |
| Sports | the ball being struck, a bounce, a whistle, a crowd that rises with the score |
| Horror, stealth | an ambience drone, creaks, a heartbeat, a sting for the scare; leave room for silence |
