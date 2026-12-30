# How the engine works

Everything below is plain arithmetic over word lists. The same input always gives the same output, and each score
lists the messages and features it came from. The code is in [`site/src/engine`](../site/src/engine).

## 1. From text to features

Text is lower-cased, accents are removed, and it is split into words, clauses and sentences. A phrase from the
lexicon (22 categories per language) matches leftmost-longest and never across a sentence end.

- **Negation.** "Not sorry", "it's not your fault" and "I don't agree" score nothing for apology, blame and agreement.
- **Absolutes** count fully next to "you", half without it, and one fifth next to a warm phrase ("I'll always love you").
- **Details** are found with patterns: amounts, dates, times, references, other numbers, and `[placeholders]`.
- **Intensity** adds repeated punctuation, words in capitals, and hostile emoji.
- **Delay** is the time since the other side's last message, when the transcript has times.

A weighted count `n` is turned into a value between 0 and 1 with `s(n) = 1 − e^(−n/1.5)`. It doesn't depend on message
length, so padding a message with extra words can't hide an ultimatum.

## 2. The three scores (0–100)

**Tension**

```
heat    = Σ messages Σ features  w · s(n) · 0.75^age
cooling = the same sum over apology 1, acknowledgement 0.8, thanks 0.5, warmth 0.5, agreement 0.4
tension = 100 · (1 − e^(−max(0, heat − 0.5·cooling) / 3))
```

| Feature | Weight | Feature | Weight |
|---|---|---|---|
| ultimatum | 2.2 | absolutes | 0.8 |
| denying reality | 1.8 | brushing off | 0.8 |
| "you" blame | 1.6 | demand | 0.5 |
| guilt | 1.2 | deflection | 0.4 |
| intensity, sarcasm, pressure | 1.0 each | refusal | 0.3 |
| | | reply after more than a day | 0.2 |

`age` counts the later messages, and messages older than six steps drop out. A message with an ultimatum doesn't age the
ones before it. That is why adding an ultimatum can never lower tension.

**Clarity**

```
clear   = specifics 1 + concrete ask 0.8 + "I" statements 0.8 + proposals 0.5   (each as w · s(n) · 0.75^age)
fog     = hedging 1 + stalling 0.4
clarity = 35 + 65 · (1 − e^(−clear/1.6)) − 35 · (1 − e^(−fog/1.5))
```

A message with a date, an amount or another detail doesn't age the ones before it, so adding a date can never lower
clarity.

**Goal progress** is a checklist. Each goal in [`goals.ts`](../site/src/engine/goals.ts) has rules worth 100 points in
total, for example "you name the amount" (15) or "they agree after you asked" (25). The panel shows which are met and
which are missing.

## 3. Moves

There are nine kinds of move (acknowledge, clarify, propose, set a boundary, cool down, ask, apologise, decline, close)
in three tones. Templates take the name, topic, amount and day from the transcript. A fact the transcript doesn't
contain stays a `[placeholder]` for you to fill in. Moves that make no sense yet are left out, with the reason:
"close" needs an agreement, "apologise" needs something harsh in your last messages or a repair goal, and so on.

## 4. The futures tree

1. **Response model.** The chance that they agree, concede, deflect, escalate, ask or stall is a softmax over a table
   (`BASE` in [`style.ts`](../site/src/engine/style.ts)). Tone, the heat of your message, the tension of the thread and
   how often they escalate shift it.
2. **Their history.** The result is mixed with what they did earlier in the thread, first overall (weight `n/(n+12)`),
   then after the same kind of move (weight `n/(n+6)`). A heated draft lowers both weights.
3. **Search.** From your reply: their three likeliest answers, your three most useful follow-ups to each, and their
   three likeliest answers to those. Every node is a real sentence scored with the formulas above.
4. **Choice.** Expectimax over `goal progress − 0.6 · tension` at the end of each line: your moves take the maximum,
   their answers the probability-weighted average of the ones kept.

The probabilities are hand-set starting points, not measurements of real people. Read them as "more likely" and "less
likely".

## 5. The stress test

Nobody has measured the weights above, so the page tests how much its advice depends on them. It builds 200 altered
models. In each one:

- every heat, cooling and goal weight, and the 0.6 tension penalty, is multiplied by a random factor between 1/1.5 and 1.5;
- every entry of the response table moves by up to ±0.5 log-odds.

The page then counts how often each suggestion comes first. Suggestions within 0.05 points of each other share the win.
At 80% or more it says the advice holds up, from 60% that it mostly does, and below that it is a close call.

The other person's real behaviour in the thread isn't altered, and neither are the word lists, the shape of the formulas
or the moves in each tree. So a high share means “not an accident of these weights”. It doesn't mean “right”. The idea
builds on [stochastic multicriteria acceptability analysis](https://arxiv.org/pdf/2304.06650), which ranks options under
random weights.

## 6. Smallest changes

For your own draft, the page tries single edits: a softer word for “always” and “never”, one punctuation mark for
several, lower case for shouting, or leaving out one heated sentence. Each edited draft gets a full search. The page shows
up to three that raise the line value by at least 0.5 and don't raise tension.

## 7. Manipulation flags

Five tactics are flagged in both sides' messages and in your draft: guilt-tripping, pressure, gaslighting phrases,
moving goalposts and brushing off. A flag comes from a strong lexicon phrase, a pattern, or, for goalposts, from the
order of messages: a condition is set, the other side reports it done, and something more is asked.

Phrases in quotation marks and harmless uses ("I'm at work right now") are skipped. Precision and recall on a labelled
phrase set are in [`results/engine.json`](../results/engine.json). The 97 `exam` phrases were written after the rules
were frozen and haven't been used to adjust them. Every flag on them was right, but only 19% of the manipulative ones
were caught: fixed turns of phrase can't see what is only implied. The same author wrote the rules and the phrases.

## 8. Rehearsal

Your draft is read as the closest move, the response model above gives the probabilities, and a random generator seeded
with the thread and the draft picks the answer. The same draft gets the same answer; "another outcome" draws again.
