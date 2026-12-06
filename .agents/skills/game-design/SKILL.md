---
name: game-design
description: >
  Game design and quantitative balancing for games: core and meta gameplay loops, design pillars,
  mechanic specification, resource economies, risk-reward, difficulty curves, and statistical or
  simulation-based balancing. Use when designing new mechanics, defining progression/economies,
  or balancing stats, cards, enemies, bosses, and rewards. Not for writing GDD files (`game-docs`),
  throwaway prototypes (`prototype-fast`), or level room layouts (`level-design`).
---

# Game Design & Balancing

Turn game ideas into coherent mechanics with clear player choices, healthy feedback loops, and
mathematically verified balance tables.

## When to use

- Designing a new mechanic, combat loop, progression loop, or resource economy.
- Balancing unit/enemy/boss stats, cooldowns, costs, drop rates, or difficulty curves.
- Auditing dominant strategies ("no-brainer" picks), dead options, snowballing, or stalemates.

**Not this skill:** writing/syncing GDD markdown (`game-docs`), 1-hour greybox spikes
(`prototype-fast`), spatial layout and softlock checks (`level-design`), or engine-specific
implementation (`phaser-core`). For genre-specific templates, pair with the matching genre skill
(`card-game`, `rpg`, `roguelike`, `tower-defense`, `platformer`, `puzzle`).

## Core workflow

1. **Inspect existing rules, constants, and data tables first.** Read the live balance constants
   and tests in the codebase so design changes match actual implementation.
2. **Define the Core Loop & Player Agency:**
   - **Verb -> Feedback -> Consequence -> Choice.** Every mechanic must create meaningful
     decisions (trade-offs, timing, positioning, information, or resource cost).
   - Identify the **design pillars** (2-4 sentences max) and reject additions that dilute them.
3. **Establish a Power Budget & Baseline Reference:**
   - Pick one anchor unit/action (e.g. basic attack = 100 power = 10 dmg / 1.0s CD, or 1 mana =
     X damage / Y block).
   - Price every ability, unit, card, or upgrade against that baseline; deviations require an
     explicit drawback, condition, or higher tier cost.
4. **Check Systemic Loops (Positive & Negative Feedback):**
   - Positive feedback (snowballing) accelerates toward an ending; negative feedback (rubber-banding,
     upkeep, comeback tools) keeps matches tense. Pair both intentionally so games neither drag
     forever nor end on turn 1.
5. **Verify Numbers Mathematically or by Simulation:**
   - Compute Time-to-Kill (TTK), effective HP, expected value (EV) per resource, and win/loss
     bounds.
   - Write a small deterministic Node/Vitest simulation or Monte-Carlo script (1,000+ iterations)
     to check edge cases, win-rate skew, or economy inflation before shipping.

## Patterns

### 1. Mechanic Spec Template (before coding)

```markdown
- **Mechanic:** <name>
- **Player Fantasy / Goal:** <what meaningful choice it adds>
- **Trigger & Cost:** <input/condition + cooldown/resource cost>
- **Resolution & Counterplay:** <how opponents/environment can react or mitigate>
- **Failure / Edge Cases:** <simultaneous triggers, cap limits, zero-resource state>
- **Starting Numbers [ASSUMPTION]:** <explicit values + target TTK / winrate / duration>
```

### 2. Balancing Checklist

- **No strictly dominated choices:** If Option A costs the same as Option B and beats it in
  every situation, differentiate their niches (range, burst vs sustained, tempo vs value, risk).
- **Clear TTK & pacing targets:** Normal encounters, elites, and bosses each have an explicit
  target turn/second range; verify stats hit those bands instead of guessing.
- **Risk-reward parity:** High-reward plays carry real cost, telegraphing, or vulnerability;
  low-risk plays are steady but lower ceiling.
- **Hidden-information / strategy games:** Ensure bluffing/mindgames have readable tells,
  meaningful information leaks, and bounded variance so skill decides outcomes over luck.

## Gotchas

- **Balancing by feel alone** → silent outliers (e.g. a 1.5x multiplier stacking exponentially).
  Always run a tabular or Monte-Carlo check across levels/turns.
- **Adding complexity without adding decisions** → extra currencies, stats, or mechanics that
  only have one optimal play clutter UI and code without deepening gameplay.
- **Runaway snowballing** → early lead gives extra economy + extra combat power with no cap or
  catch-up mechanism, making the second half of a match pointless.
- **Stalemate loops** → infinite healing/blocking or symmetrical passive play with no turn timer,
  fatigue, or escalating objective.

## Verify

1. Produce a balance/comparison table showing baseline vs new values, costs, TTK / EV, and trade-offs.
2. When formulas or randomized mechanics change, run a deterministic simulation test (`vitest` or
   `node -e` / script) verifying bounds, invariants, and absence of infinite loops or NaNs.
3. Confirm with `game-director` / `qa-tester` that code constants match the verified table.

## Related skills

- `game-docs`: persisting approved design specs and numbers into the project GDD.
- `prototype-fast`: rapidly testing whether a new mechanic is actually fun.
- `card-game`, `rpg`, `roguelike`, `tower-defense`, `platformer`, `puzzle`: genre-specific formulas.
- `level-design`: pacing and spatial difficulty curves.
