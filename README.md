# Checkmate

> See three moves ahead in a hard conversation.

**[Open Checkmate](https://checkmate.shantpaulchanditala.workers.dev)**

Paste a conversation, or drop in screenshots of it, and say what you want: your money back, a repaired friendship, a
boundary. Checkmate scores where things stand, suggests replies and shows how the other person might answer each one. It
works in English and French, runs in your browser and explains every score.

![The coach: a conversation about a missing deposit on the left, and meters for tension, clarity and goal progress on the right](docs/coach.png)

## What it does

- **Scores the conversation.** Tension, clarity and goal progress, from 0 to 100. “Why?” lists the messages behind each
  score.
- **Looks ahead.** For each reply, it shows the three likeliest answers, your three best follow-ups and three answers to
  each of those.
- **Says how far to trust it.** It changes all its own hand-set weights at random 200 times and tells you how often its
  advice stays the same.
- **Finds the smallest fix.** It tries single edits to your draft, such as dropping one sentence, and shows the ones that
  help most.
- **Lets you rehearse.** The engine answers in a style based on the other person's messages, and you can rewind any move.
- **Flags manipulation on both sides.** Guilt-tripping, pressure, gaslighting phrases and moving goalposts are marked in
  their messages and in your own draft, each with a healthier wording.
- **Turns down hostile goals.** Ask it to make someone feel guilty and it offers repair or a boundary instead.
- **Finds a deal privately.** In the [deal room](https://checkmate.shantpaulchanditala.workers.dev/deal), two people tick
  what they could each accept and see only what they both ticked.

![The futures board: one reply branching into likely answers, follow-ups and further answers, with the best line in bold](docs/futures.png)

## Quickstart

You need Node 22 or newer.

```bash
git clone https://github.com/sharkkyyy10/checkmate.git
cd checkmate
bash scripts/setup.sh   # install everything
cd site && npm run dev  # open the address it prints
```

The local site includes the deal relay, with an in-memory database.

## How it works

The engine is a set of word lists and formulas, so the same conversation always gets the same scores.

1. **Read.** Pasted text is split into messages. For screenshots, Tesseract runs in the browser, and the position and colour
   of each bubble tell who wrote it. You can correct the result before going on.
2. **Score.** 782 word-list entries per language feed three scores. Recent messages count more.
3. **Predict.** Fixed response tables, combined with how the other person has answered so far, give the likely answers.
4. **Choose.** The best line has the highest expected value of goal progress − 0.6 × tension.

[docs/ENGINE.md](docs/ENGINE.md) has every formula and weight.

**The deal room** compares two encrypted lists without showing either one, and both browsers compute the same fair pick.
Each person's order of preference is sealed inside their list, so nobody can adjust it after seeing the overlap. Each
browser checks a proof of that from the other, and a receipt lets a mediator check it again later.
[docs/DEAL_ROOM.md](docs/DEAL_ROOM.md) explains the steps and what they don't protect against.

## Measured results

| What | Result | Test data |
| --- | --- | --- |
| Manipulation flags that are right (precision) | 100% | 97 phrases written after the rules were frozen |
| Manipulative phrases that get flagged (recall) | 19% | the same 97 phrases, 47 of them manipulative |
| First suggestion stays first when all weights are changed at random (median) | 82% | 12 sample conversations, 200 altered models each |
| Screenshot messages given to the right person | 100% | 6 drawn screenshots, 29 messages |
| Screenshot characters read correctly | 100% | the same screenshots |

In 3 of the 12 samples the first suggestion stays first in less than 60% of the altered models. The page then calls it a
close call.

The detector knows fixed turns of phrase. When it speaks up it is usually right, but it misses most manipulation that is
only implied or worded in a new way. An earlier version of this page said 85%. That test set was too close to the rules,
so a new one replaced it.

The project's author wrote the phrases and the tests draw the screenshots, so expect lower figures on real chats. The files are in
[results/](results), and the tests fail if the code stops matching them.

## Honest limits

- The predictions are rules of thumb with hand-set numbers. They haven't been tested on real people. The stress test shows
  whether the advice depends on those numbers, not whether it is right.
- Word lists miss irony, inside jokes and context. A quiet insult can score as calm.
- A manipulation flag is about a phrase, not about a person. **No flag doesn't mean no manipulation**: most of it goes
  unnoticed.
- Real screenshots are harder than the drawn ones, above all with patterned backgrounds. Check the transcript.
- The deal room expects both sides to use the real page, and its code hasn't had an independent security audit.
- Checkmate doesn't give legal advice or therapy. If someone frightens or controls you, talk to a person or a local
  helpline.

## Privacy

- Conversations and screenshots stay on your device. The page's security policy only allows connections to its own site.
- There are no accounts, cookies or analytics.
- You can connect your own text endpoint to rephrase drafts. It is off by default. When you press Rephrase, your draft
  and your last three messages go to that endpoint. Its address and key stay in your browser until you press “Forget key”.
- Deals pass through a relay that stores only encrypted text and deletes it after 48 hours. Your half of a deal stays in
  your browser until it expires or you delete it.

## What it builds on

None of the techniques here are new. What Checkmate adds is the combination, in a form anyone can use for an everyday
dispute.

- The deal room builds on classical Diffie-Hellman private set intersection, as used by
  [Huberman, Franklin and Hogg (1999)](https://dblp.uni-trier.de/rec/conf/sigecom/HubermanFH99.html), over the
  [ristretto255 group](https://www.rfc-editor.org/rfc/rfc9496).
- It also builds on academic work on private negotiation over several issues, such as
  [Fujita, Ito and Klein (2010)](https://dblp.uni-trier.de/rec/journals/jifs/FujitaIK10.html) and its follow-ups.
- Sealing the order along with the choices builds on private reconciliation of ordered lists, such as
  [Neugebauer, Meyer and Wetzel (2011)](https://eprint.iacr.org/2011/200). The browsers check each other with batched
  proofs like those of [RFC 9497](https://www.rfc-editor.org/rfc/rfc9497).
- [Cursive](https://github.com/cursive-team) built private-overlap demos for consumers before this, including one for
  salaries.
- The stress test builds on [stochastic multicriteria acceptability analysis](https://arxiv.org/pdf/2304.06650), which
  ranks options under random weights.
- The fair pick builds on classical fair-division rules and on
  [Nash's bargaining solution (1950)](https://www.econometricsociety.org/publications/econometrica/1950/04/01/bargaining-problem).

## Development

```bash
bash scripts/check.sh             # lint, types, unit tests, build, browser tests, deploy dry run
cd site && npm run results        # measure again and rewrite results/
bash scripts/deploy.sh --dry-run  # check a deployment without uploading
```

- `site/src/engine/`: scores, moves, predictions and rehearsal
- `site/src/ingest/`: pasted text and screenshots
- `site/src/deal/`: the deal room protocol
- `worker/`: the relay

If port 4321 is taken, run the checks with `E2E_PORT=4391`. Set `MOONSHOT=0` when building to turn off rankings and
receipts. [CONTRIBUTING.md](CONTRIBUTING.md) has the rest.

## License

[MIT](LICENSE)
