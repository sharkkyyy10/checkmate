# The deal room

Two people list what they could each accept. Checkmate shows them only the packages they both accept and proposes one.
The code is in [`site/src/deal/`](../site/src/deal) and the relay in [`worker/index.js`](../worker/index.js).

It builds on classical Diffie-Hellman private set intersection and on academic work on private negotiation over several
issues. No technique here is new. See [the credits](../README.md#what-it-builds-on).

## Words used here

- **Issue**: one thing to settle, with 2 to 12 possible values. A deal has up to 4 issues.
- **Package**: one value for every issue. Its id lists the value positions, such as `06.00.02`.
- **Initiator (A)**: the person who opens the deal. **Responder (B)**: the person who opens the link.
- `H(x)`: a hash of `x` to a point of the ristretto255 group. `P^s`: the point `P` multiplied by the secret number `s`.

## The steps

Every message is encrypted with AES-256-GCM. The key is only in the link fragment (`/deal#d=<id>&k=<key>`), which browsers
don't send to servers.

1. **A opens.** A's browser picks a secret `a`, computes `H(space | package)^a` for each accepted package, adds decoys,
   shuffles the list and posts it with the issues.
2. **B answers.** B's browser picks a secret `b`. It raises A's points to `b`, in the order received, and keeps 10 bytes of
   each. It also sends its own list, `H(space | package)^b`, with decoys and shuffled.
3. **A compares.** A's browser raises B's points to `a`. A package that both accept gives the same `H(...)^(ab)` on both
   lists. A posts the packages that match.

Both browsers then propose the package nearest the middle of the overlap, with ties going to the smallest id. If nothing
matches, both see "No overlap".

`space` is a hash of the issues and a random number, so points from two deals can't be compared.

## What protects what

| Risk | Protection |
| --- | --- |
| The relay reads a deal | It only gets ciphertext and never gets the key. |
| The relay alters, swaps or replays a message | Each message is bound to its step and to a hash of all earlier messages, so it fails to decrypt. |
| Someone ticks everything to read the other list | At most 40% of all packages can be ticked. Both browsers reject a list of any other size. |
| The list length shows how flexible you are | Decoys pad every list to exactly the 40% limit. |
| A sends a result with packages B never accepted | B's browser checks the result against B's own list. |
| Broken points | Invalid, zero and repeated points stop the deal. |
| A second person answers | The relay accepts one answer. Later ones get HTTP 409. |

## Limits

- **Both browsers are expected to run the real code.** A modified client can enter packages it doesn't mean. The 40% limit
  caps what it can learn in one deal, but opening several deals on the same issues reveals more each time.
- **A sees the overlap first** and can leave without sharing it, or share only part of it. B's browser can detect added
  packages but not missing ones.
- **The link is the key.** Anyone who gets it before B can answer in B's place, and can read the issues.
- **The relay sees some metadata**: when messages arrive, how long they are (which hints at the number of possible
  packages) and network addresses. It stores a daily hash of the address to limit each network to 30 deals a day.
  An address hash can be guessed by someone who can read the database.
- **Your half is stored in this browser** until the deal expires or you delete it, so other people who use the same
  browser profile could read it.
- **The site itself is trusted.** A changed copy of the page could leak your choices. The source is public so you can run
  your own copy.
- The code hasn't had an independent security audit.

## Sizes

A deal can have 5 to 4,096 packages. Above that, the messages would not fit the relay's 96 KiB limit. For that reason a range such as
€0 to €1,200 in steps of €100 (13 values) has to lose one value.
