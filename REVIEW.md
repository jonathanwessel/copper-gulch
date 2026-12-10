# Copper Gulch fresh-eyes review: Evaluation 3 (2026-12-10)

PLAN.md M8, Evaluation 3 part 1. The build is 2026.12.10-1. Its release bots (`.checks/bots-pick`, every one green)
and its full screenshot run (`.checks/shots-pick`, 232 scenes at phone, landscape and desktop) were read again. The
new model contact sheet was added too (`node tools/sheet.js <dir>`: every building at its first and top level, every
tower finish, every raider and the Capital's six buildings).

Four subagents read the work. They got only the pictures and the bot tables, never the code.
- Three of them read the screenshots in play order, one stretch each: the first hour (55 shots), the middle game
  (50 shots) and the late game (48 shots). Each covered all three sizes.
- The fourth read the contact sheet and the bot tables.

Each reader played a 12-year-old and sorted every finding into a tier.
- STUCK: cannot tell what to tap next.
- WRONG FACT: the screen says something false, or two things on it disagree.
- WORDS: reads like a manual, uses jargon, or reads two ways.
- LOOK: looks off, but nothing is hidden or wrong.

The review before this one, the newcomer's first play of 2026-11-23, is in git history.

## What the reads found, by theme (tiers as read; each fix box probes its items first, rule 12)

### 1. What the goal points at is unmarked or outshone (STUCK, all three stretches)
- **The lot a goal names is not marked** (first hour: path, mortar, pit, foreman). The goal says "Tap the Sawmill lot, then tap Build". Every fenced plot looks alike, and nothing on screen says Sawmill. The reader tapped a Mortar pit by mistake.
- **A running timer shines louder than the goal's button** (why-tower, why-income and orders, at phone and land). The goal says "Tap Map". Research ("Research 0:02") and To arms ("Back in 0:01") glow gold, while Map has only a small red dot. This item was on the polish list, and both the first-hour and the middle-game reads flagged it again, so it moves here.
- **Resume waves outshines the towers it must wait for** (wall-strip, auto and badges-banner). The goal says "Tap towers and upgrade them, then tap Resume waves. 0 / 8 upgrades", and the gold Resume waves reads as the next tap.
- **A save goal at +0/s while the town is on hold** (ridge-held). The goal says "Save coins to open Iron Ridge. 4.00K / 15K" while the Gulch reads "Wave 21 On hold" and +0/s, and nothing says to resume first.
- **Radium's Tesla goal names no town** (radium-jam, radium-giant). It reads "Raise a Tesla Coil to level 5, pick its upgrade" while the Mesa already has a level-19 coil.

### 2. Facts that disagree on one screen (WRONG FACT)
- **A badge earned and not earned** (chip against menu). The toast says "New badge. Bandit wagon. You beat the bandit wagon." The Badges list says "Bandit wagon. Not yet." Probe first whether the shot set the state by hand (rule 28).
- **The vault's hits** (built). The toast says "The vault can take 31 hits now" while the heart beside it reads 26. The heart is never called hits.
- **The foreman card before hiring** (foreman). "A foreman upgrades this building for you." sits right above "Hire foreman", so it reads as one already hired.
- **Three ways out of a wall** (map-wall, map-lost, auto-retry). For one town at wave 18 they read "make 8 tower upgrades, then tap Resume waves", "Tap Play Copper Gulch, then Resume waves" and "Tries again after a tower goes up a level".
- **To arms' lost income** (arms). "Income lost About 11.6K coins" for 40 seconds, beside +1.0/s in the top bar. Probe whether the shot set the coins by hand.
- **Who can hit airships** (mesa-airship-card against airfield-sheet). The card says "Hit only by Tesla Coil", while the Airfield says its planes shoot raiders in the sky.
- **Glowrock's good** (glowrock). Its bar shows Bauxite 48 while the Radium card says "Glowrock sends pitchblende".
- **Wave 38 in a town that just started over** (conv-charter). After the Convention, an empty Copper Gulch reads "Wave 38 in 0:34". Probe whether this is the shot or the game.
- **Three wave numbers for one town** (mesa-laws). The banner says "lost wave 20", the label says "Wave 18 On hold" and the sheet says "best wave 19". This was on the polish list as true states, but it was read as a contradiction again, so it moves here.
- **The Goods button missing in one controller shot** (pad against pad-tip). Menu moves into its place, so LB and RB step through buttons that move.

### 3. The Convention reads as a loss (STUCK, late game)
- On one sheet, "You have 45 deeds · 1125% more coins" sits above "Legacy after calling 100% more coins". Nothing says Legacy comes from deeds, nor what stays (research, the Airfield, badges).
- The gone list names only "other towns, coins, deeds, perks, laws and shares".
- "Your perk: Old Trails" over "Pick one of these two: Capital Plans" reads as a swap.
- The goal still says "Tap Perks, then tap Call the Convention".

### 4. Two switches that seem to fight (WORDS, read in three stretches)
- "Sell spare timber: Always" sits right above "Save timber for towers: On" (card, falls-power, ridge-stall-card and why-price). Clay reads "All for towers" while its switch says Always.
- The three-bar icon on the sell switch reads as phone signal.

### 5. The models (contact sheet)
- **Top-level buildings do not grow.** At tier 4 each building is its level-1 model on a gray slab with corner posts. Every building tested: Lumber Camp, Steel Mill, Refinery and Rocket Works.
- **A level-20 tower hides its level-5 path.** "aa 20" and "ba 20" look the same for the Crossbow, the Cannon, the Mortar and the Tesla Coil. The level-10 paths differ only by small parts.
- **The Snake Oil Still's eight looks are one copper pot.**
- **Vehicle bosses read as people.** The war wagon looks like a dark standing figure, the armored train like a capsule a bandit's size, and the steamer like a gravestone.
- **Clones.** The brick workshops, the mines, the pits and the Capital's market (against the Sawmill) look alike.

These go to "Sharper buildings and people" part 3, where graphics wait behind gameplay (owner, 2026-11-22).

### 6. The bot tables
- **Shares first plays the active game until the Stock Exchange.** Its runs match the active player's to the number until 11-12 h, so its Capital and Falls milestones measure the active player.
- **A hidden Falls wall for some seeds.** Defense seed 5 sat at Falls wave 45 from 9 h to 17 h, and swarm seed 5 at 47 from 11 h to 15 h. The medians (10% and 15% behind) hide them.
- **The climb probe's seed 5.** Silver Falls never opens, with 51 of 52 waves and a 25-minute strip step. Coins lost to falls read 196.6K and 230.6K on seeds 4 and 5, against a 175K line, yet the probe passed.
- **The stall probe.** Seed 6's Steel Mill stalled 1428 s on pig iron, while the verdict reads "every workshop runs within 300 s".
- **Idle runs.** Silver Falls never opens in 12 h, contracts pay 0 after the first hour, and seeds 2, 3 and 5 research nothing.
- **Radium's newcomer** never sees the Glowrock step, and on 3 of 6 seeds never sees the Tesla step.

## The polish list, judged as a whole (rule 26)
The three screenshot reads went through the whole game without the list in hand. Items they found again move into the fix boxes above:
- the gold timers louder than Map;
- the three wave numbers after a loss;
- To arms with no hint of what it does (now read as STUCK in the first hour);
- the boss bar's unlabeled shield.

These were read again as LOOK only, and stay on the list for the graphics boxes:
- the Jammer's rings over towers;
- the goal's label fading over the road in a fight;
- the airfield's plane mark.

Added by the release read of 2026.12.10-3 (fix 3a), LOOK only, so they wait here while the fix boxes are over the cap:
- the gold "Turn off" of a switch that is on, inside the Auto sheet, read as the next tap beside "Tap towers" (auto);
- a quiet "Build" pill on the next lot just under the goal's "Sawmill · Build" tag, so two Build words stack (foreman).

Every other item on the list was not seen again by three fresh reads at three sizes. They are closed as reading well enough.

## The late game past the Convention's offer (Evaluation 3 part 2)
See PLAN.md. In short, a player who skips the Convention climbs on with no wall and no sink, and this is decided in the open. The numbers were the one thing that broke. The suffixes ended at Qi (10^18), so a steam giant at wave 230 read "2214Qi".
