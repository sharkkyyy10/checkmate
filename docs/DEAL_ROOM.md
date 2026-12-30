# The deal room

Two people list what they could each accept, best first. Checkmate shows them only the packages they both accept and
proposes one. The code is in [`site/src/deal/`](../site/src/deal) and the relay in [`worker/index.js`](../worker/index.js).

It builds on Diffie-Hellman private set intersection, private reconciliation of ordered lists and standard
zero-knowledge proofs. No technique here is new. See [the credits](../README.md#what-it-builds-on).

This describes version 2 of the protocol. Deals opened with version 1 can't be continued.

## Words used here

- **Issue**: one thing to settle, with 2 to 12 possible values. A deal has up to 4 issues.
- **Package**: one value for every issue. Its id lists the value positions, such as `06.00.02`.
- **Initiator (A)**: the person who opens the deal. **Responder (B)**: the person who opens the link.
- `H(x)`: a hash of `x` to a point of the ristretto255 group. `P^s`: the point `P` multiplied by the secret number `s`.
  `G`: the group's fixed base point.
- **Slot**: a position in the list of points that a side sends.

## The steps

Every message is encrypted with AES-256-GCM. The key is only in the link fragment (`/deal#d=<id>&k=<key>`), which browsers
don't send to servers.

1. **A seals.** A ticks packages and puts them in order. A's browser computes `H(space | package)^a` for each one and
   places the points in random slots, **keeping A's order**. Decoys fill the other slots. It posts the points, the issues
   and `G^a`.
2. **B seals.** B does the same with a secret `b`. B's browser also raises A's points to `b` and sends 10 bytes of each,
   in the order received.
3. **A compares.** A's browser raises B's points to `a`. A package that both accept gives the same `H(...)^(ab)` on both
   lists. A posts each shared package with its slot in both messages and a proof.
4. **B confirms.** B's browser checks the result and posts its own proof, which A's browser checks.

`space` is a hash of the issues and a random number, so points from two deals can't be compared.

After step 2 nobody has anything left to decide. Steps 3 and 4 run on their own.

## The order is the ranking

Among two shared packages, the one in the earlier slot is the one that side likes better. Both lists of points are fixed
before anyone can compute the overlap, so the ranking is too. This needs no extra message and no trust: decoys and
packages look the same, so the slots mean nothing until a package turns out to be shared.

A side can also say it has no preference. Its list is then shuffled and marked as unranked.

## The proofs

With each result comes one 64-byte proof: “for every shared package, the point in the slot I named is
`H(space | package)^s`, where `s` is the secret behind the `G^s` I sent at the start”. It is a batched Chaum-Pedersen
proof, built like the one in [RFC 9497](https://www.rfc-editor.org/rfc/rfc9497), and shows nothing else about `s`.

One secret gives one possible point per package, so a side can't hide the same package in two slots and pick the better
one later.

## Fair pick

With `n` packages in the overlap, the one in place `r` of a ranking (counting from 0) scores `n − 1 − r` for that side. The
pick is the package with:

1. the highest score for whichever side likes it less;
2. then the highest product of the two scores;
3. then the smallest id.

Swapping the two sides never changes the pick. This rule is called `fair-pick-v1`. If a side has no preference, both
browsers propose the package nearest the middle of the overlap instead, with ties going to the smallest id
(`midpoint-v1`).

## Receipts and proof files

- The **receipt** holds the issues, a hash of each side's sealed list, the overlap, both rankings, the pick, the rule name
  and a hash of the four encrypted messages. Both sides get the same file with the same hash.
- A **proof file** is one side's full list in order, and a 32-byte seed. It is private, and its owner decides whether to
  show it.

Everything random in a side's message comes from that seed: the secret, the slots and the decoys. So a mediator doesn't
have to take anyone's word. To check the files, open the deal room and choose “Check a receipt”. The page:

- redoes the pick;
- rebuilds each side's whole message from its proof file and compares the hash with the receipt;
- compares the rankings on the receipt with the sealed order;
- given both proof files, checks that A left nothing out of the overlap.

## What protects what

| Risk | Protection |
| --- | --- |
| The relay reads a deal | It only gets ciphertext and never gets the key. |
| The relay alters, swaps or replays a message | Each message is bound to its step and to a hash of all earlier messages, so it fails to decrypt. |
| Someone ticks everything to read the other list | At most 40% of all packages can be ticked. Both browsers reject a list of any other size. |
| The list length shows how flexible you are | Decoys pad every list to exactly the 40% limit. |
| Message lengths show how big the deal is | Every message is padded to one of four sizes. |
| Someone changes their ranking after seeing the overlap | The order was sealed first, and the proof covers the slots. |
| A adds a package that isn't on both lists | B's browser checks the result against B's own list and against A's proof. |
| Broken points | Invalid, zero and repeated points stop the deal. |
| A second person answers | The relay accepts one answer. Later ones get HTTP 409. |

## Limits

- **Either side can still list things they don't mean.** The 40% limit caps what that teaches them in one deal, but
  opening several deals on the same issues reveals more each time.
- **A sees the overlap first** and can leave without sharing it, or share only part of it. B can't detect missing packages
  alone. A mediator can, if both sides show their proof files.
- **Slots give a rough hint.** A large gap between two shared packages suggests that their owner may have ticked others in
  between. Random slots blur this but don't remove it.
- **The link is the key.** Anyone who gets it before B can answer in B's place, and can read the issues.
- **The relay sees some metadata**: when messages arrive, their padded size and network addresses. It stores a daily hash
  of the address to limit each network to 30 deals a day. An address hash can be guessed by someone who can read the
  database.
- **A receipt isn't signed.** It shows that a pick follows from its contents. Compare its hash with the other side's copy
  to know that it is the real one.
- **Your half is stored in this browser** until the deal expires or you delete it, so other people who use the same
  browser profile could read it.
- **The site itself is trusted.** A changed copy of the page could leak your choices. The source is public so you can run
  your own copy.
- The code hasn't had an independent security audit.

## Sizes

A deal can have 5 to 4,096 packages. Above that, the messages would not fit the relay's 96 KiB limit. For that reason a
range such as €0 to €1,200 in steps of €100 (13 values) has to lose one value.
