# Security Specification — Secret Knock (key-based reader identity)

This document describes what `firestore.rules` enforces and why. Every claim in §2/§3 is covered by
an executable test in `tests/firestore.rules.test.mjs` (21 tests, run against the real Firestore
emulator — see "Running the tests" in the README).

> **Simple build note:** the app is instant-only — writers never see a countdown or timer option,
the client always creates `timerMode: "instant"` inboxes and past-dated notes, and the timed modes
below remain in the rules only for compatibility with inboxes created by earlier versions.

## 1. Identity: Google account or guest key

Every owner-scoped rule keys off `request.auth.uid`, so both identity types end up in the same
model — they only differ in how the UID is obtained.

**Google.** `signInWithPopup` (falling back to `signInWithRedirect` when popups are blocked) with
the `google.com` provider. The UID is the Google account's UID; the reader gets a normal session
and signs in again on any device to reach the same inbox. No key exists for this path. If a guest
key happened to be cached in the same browser it is deleted on Google sign-in so the identities
cannot mix.

**Guest key.**

- A reader's guest identity is a **25-character key** (`K7Q2M-9XV4B-3RTYH-8PDWC-6NMZA` style,
  Crockford base32 without I/L/O/U, 125 bits from `crypto.getRandomValues`). It is generated in the
  browser and cached in `localStorage` (`sealednotes.reader.key.v1`) so the reader never retypes
  it.
- The key deterministically derives a hidden Firebase Auth account:
  - `email    = "k" + sha256("sealed-notes|reader-key|v1|" + key)[0..32] + "@key.sealednotes.app"`
  - `password = key`
  Pasting the key in another browser signs in to the same account, so the inbox, its settings and
  every sealed note come back. No user ever sees an email or password field; nothing is ever sent.
  This is exactly what the **Email/Password** provider is switched on for — it is storage for
  guest keys, not a sign-up form.
- Only the SHA-256 of the key reaches the server (as the synthetic address); the Firebase console
  never shows the key itself, and the hash is not reversible.
- A wrong / unknown key fails `signInWithEmailAndPassword` and never creates an account
  (`auth/invalid-credential` → "No inbox exists for that key.").
- Losing the key means losing the inbox. That is why the dashboard offers "Copy key",
  "Download backup", and requires an explicit confirmation before forgetting a browser.

## 2. Data invariants

1. **Split collections.** Message bodies live only in `/capsuleSecrets/{noteId}`. `/capsules/{noteId}`
   holds the envelope: avatar, display name, legacy rating fields (relationship, slaps, IQ estimate —
   kept for schema compatibility; the simple build writes `friend`, `0`, `3`, `3`), timers. No body.
2. **Per-note frozen seal time.** When a note is written, the inbox's current `unlockAt` (or, when
   `timerMode == "writer"`, a time from that instant up to one year later) is copied into both the
   capsule and the secret. `noteMatchesInbox()` requires the timer to be allowed by the inbox and
   in the future; capsules and secrets must agree. It is immutable afterwards: capsule/secret
   updates must keep `unlockAt` identical. The inbox timer itself must still be in the future, so
   once it passes no new notes can be sealed in the timed modes. In **instant** mode there is no
   countdown: notes are only accepted with `unlockAt <= request.time`, so the server opens them
   immediately, and the inbox's stored timer is ignored for note creation.
3. **Server-clock time lock.** `isNoteOpen()` is `request.time >= unlockAt`, evaluated by Firestore
   for every read. `capsuleSecrets` `get` is granted only when the caller owns the inbox **and**
   the note is open. An early read — by the reader, by any other signed-in account, by a guest —
   returns `PERMISSION_DENIED`. Nothing on the client (clock changes, editing the page, editing
   `localStorage`, replaying a cached snapshot) can influence `request.time`.
4. **Bodies can never be listed.** `capsuleSecrets` has `allow list: if false`.
5. **Atomic pairing.** A capsule may only be created in the same batch as its secret, with matching
   `authorUid`, `inboxId` and `unlockAt` (`existsAfter` + `getAfter`). Deleting one half without the
   other is rejected.
6. **Anonymity rule per inbox.** `inboxes/{uid}.anonymityMode` is one of `choice`,
   `always_anonymous`, `always_named`. Capsule writes are checked against it on create and update:
   `always_anonymous` requires `isAnonymous == true && displayName == "Anonymous"`; `always_named`
   requires `isAnonymous == false && displayName != "Anonymous"`. The client form is only a
   convenience — the rule is the enforcement. **Simple build:** the writer UI has no name field and
   always writes anonymous notes (it forces `always_anonymous` client-side); new inboxes default to
   that mode and the anonymity setting is not shown in the reader UI.
7. **Timer can only move forward.** Inbox updates must keep `unlockAt` identical or in the future;
   creates must be in the future and at most 10 years out. `timerMode` (optional) is `inbox`,
   `writer` or `instant`; in `writer` mode a note's `unlockAt` must be `>= inbox.unlockAt` and
   `<= inbox.unlockAt + 365 days`, and both timers must be in the future; in `instant` mode a note
   must have `unlockAt <= request.time`. Switching an inbox back to a timed mode always requires
   a future `unlockAt` in the same update (the UI sends both fields).
8. **Post-unlock freeze.** Once a note is open, nobody can edit it (`request.time < before.unlockAt`
   on updates). The inbox owner may still delete it.
9. **Ownership.** A reader can only create/update/delete the inbox at their own UID
   (`inboxId == request.auth.uid`). Envelope and body reads require `inboxId == request.auth.uid`.
10. **Writers.** Guests may create notes with `authorUid == "guest"`; signed-in writers must use
    their own UID. A signed-in writer may preview (and edit, before unlock) only their own note.
11. **Path hardening.** Document IDs are checked against `^[a-zA-Z0-9_\-]+$` (max 128 chars); secret
    payloads are capped (`body <= 2000`), avatars must be 100 hex chars, colors and relationships
    come from allow-lists.
12. **Bare site URL pointer.** `siteConfig/default` can be claimed once by a signed-in reader who
    already owns an inbox; it can never be re-pointed or deleted.
13. **Reader questions & sealed answers.** `inboxes/{uid}.prompts` is optional bounded JSON text
    (≤ 6000 chars) validated by the client; `capsuleSecrets.answers` is optional bounded JSON text
    (≤ 4000 chars). Answers live in the secret collection, so they are covered by the same server
    time lock as the message body and can never be listed. Both fields are optional and validated
    in `isValidInbox` / `isValidCapsuleSecret`; writers may update `answers` on their own sealed
    note exactly like `body`.

## 3. Attack cases (all covered by the emulator tests)

| # | Attack | Result |
|---|--------|--------|
| 1 | Reader (`uid == inboxId`) reads `capsuleSecrets/note` before `unlockAt` | DENY |
| 2 | Another signed-in account reads a secret before / after the timer | DENY |
| 3 | Unauthenticated guest reads a secret | DENY |
| 4 | Reader lists `capsuleSecrets` | DENY |
| 5 | Writer seals a note with an earlier `unlockAt` than the inbox timer | DENY |
| 6 | Writer seals a note with `unlockAt` in the past | DENY |
| 7 | Capsule created without its paired secret | DENY |
| 8 | Guest sends another account's `authorUid`; signed-in writer claims `"guest"` | DENY |
| 9 | Capsule update tries to move `unlockAt` | DENY |
| 10 | Update an already-unlocked note | DENY |
| 11 | Named note on an `always_anonymous` link / anonymous note on an `always_named` link | DENY |
| 12 | Inbox created with a past timer, or updated to a past timer | DENY |
| 13 | Secret deleted without its capsule | DENY |
| 14 | Claim `siteConfig/default` for someone else's inbox, or re-point it | DENY |
| 15 | Relationship `sister`/`brother` (rejected by an earlier revision of the rules) | ALLOW |
| 16 | Writer chooses a later timer on a `writer`-mode inbox (≤ 1 year later) | ALLOW |
| 17 | Writer chooses earlier than the inbox timer, or > 1 year later | DENY |
| 18 | Writer-picked note whose capsule and secret disagree on the timer | DENY |
| 19 | Inbox update with invalid `timerMode` or oversized `prompts` | DENY |
| 20 | Sealed `answers` over 4000 chars | DENY |
| 21 | Instant inbox note dated now/past | ALLOW |
| 22 | Instant inbox note dated in the future | DENY |

## 4. Residual risks (read these before trusting the seal)

- **The Firebase project owner can always read everything.** The Admin SDK and the console bypass
  Security Rules. Rules cannot prevent that; it would need end-to-end encryption with a key the
  server never sees (not implemented). This applies to the admin, not to readers or writers.
- **Envelope metadata is visible to the inbox owner before unlock.** Display name, avatar,
  relationship, slap count and IQ estimate live in `/capsules` and are readable by the owner (the
  UI hides the ratings until unlock, but the values are in the document). Only the message *body*
  is time-locked. Moving the ratings into `capsuleSecrets` would lock them too, but would break the
  dashboard's list/filter/sort before unlock, so it was left out.
- **The key is the whole account.** Anyone who sees the key (screenshot, shared clipboard) can open
  the inbox, read unlocked notes and delete notes. The key panel masks it by default.
- **The writer link cannot change the reader's settings.** Settings live at `inboxes/{readerUid}`
  and every write to them requires that reader's account.
- **`siteConfig/default` is first-come.** Whoever claims it first keeps it. Claim it right after
  creating the inbox, or share the `?box=` link instead.
- **Legacy Google-owned data is untouched.** Old documents under `inboxes/{googleUid}` and capsules
  with that `inboxId` remain in Firestore but are unreachable from the app, since the old Google
  account is not linked to any key. Read them with the Firebase console or an Admin SDK script.
- **A new browser needs the key.** There is no password reset, because there is no email. Keep the
  downloaded backup somewhere safe.

## 5. Emulator note

In the local Firestore emulator a read issued over a long-lived WebChannel can be evaluated with
the time that channel was opened, so a dashboard tab that was left open across a timer's expiry may
be refused until it reloads. The app detects that case (open by client clock, refused by server)
and shows "Reload page". Production Firestore evaluates `request.time` per request.
