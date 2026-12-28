# Secret Knock — Simple build (instant only)

A clean, small version of the Secret Knock note site. Friends write a message, roll a random
pixel avatar from a category, answer any questions the reader added, and send. Notes open
**instantly** — there is no countdown and no timer option anywhere.

The reader (the inbox owner) gets a private dashboard to create their link, add polls/short
questions, and read what arrived.

## The writer flow

1. **Your message** — one textarea. That is the only required field.
2. **Pick an avatar** — tap a category (Female, Male, Aesthetic, Cute, Animals, Food) and hit
   **Randomize**. The avatar is always a random 10×10 look from that category; writers never pick
   individual avatars and there is no pixel editor. The preview shows the rolled avatar.
3. **Reader questions** — this step only appears if the reader added polls or short questions.
   Up to 5 prompts, each marked Required or Optional.
4. **Send note** — the message is readable the moment it is sent.

Every note is **anonymous** by design — the name field, relationship, IQ estimate, card colour
picker and slap-o-meter from the larger build are gone. The backend still stores the legacy
fields (`relationship: "friend"`, `slapCount: 0`, `slapIntensity: 3`, `iqEstimate: 3`,
`displayName: "Anonymous"`) so the existing Firestore rules and data shape keep working.

## Reader controls

- **Base URL** — the bare site URL is the reader sign-up home (create or restore an inbox); it
  never shows a reader's name. Writer links carry `?box=<uid>&for=<name>` and show that name.
- **Link settings** — name on the link, theme, questions & polls, pause my link, copy invite link.
  There is **no countdown / timer control** in this build. Pausing keeps the link live but stops new
  notes until it is resumed; the writer sees a paused message.
- **Instant only** — every inbox is written with `timerMode: "instant"`. Notes are created with an
  `unlockAt` a minute in the past, so Firestore opens them immediately; the rules reject notes
  dated in the future for an instant inbox. Inboxes carried over from earlier builds are moved to
  `instant` by the client the next time the owner loads their dashboard or saves any setting.
- **Questions & polls** — up to 5 prompts (polls with 2–6 options, or short-answer questions),
  each Required or Optional. Answers are stored with the note and shown after it opens (instantly).
- **Notes inbox** — a clean grid of received notes (avatar, Anonymous, date, ready chip) that
  updates live: new notes land with a banner and a small knock animation. Open a note to see a
  pixel door first, then tap **Open the note** to read the message and answers. Notes from older
  timed builds stay locked until their stored timer runs out.
- **Writer touches** — Knock three times to send (with a Just send it shortcut), Give me an idea
  with three chips (a memory, a question, a compliment), tap the avatar to roll it, an optional
  pixel sticker (heart, star or sparkle), and a sound plus haptics toggle in the header (off by
  default). Notes can react: the avatar bounces when a door opens and waves when tapped.
- **Story export** — open any note to choose a **Pink**, **Clean** or **Dark** story layout,
  optionally hide answers, and preview the result live. Tap **Export story image** to download a
  1080×1920 PNG (avatar, sticker, recipient, message and answers) laid out for Instagram Stories.
  On phones that support file sharing, a **Share…** button opens the native share sheet.
- **Guest key or Google** — the same identity model as before: Google sign-in, or a generated
  guest key (`XXXXX-XXXXX-XXXXX-XXXXX-XXXXX`) that restores the inbox on any device.

## Setup

```bash
npm install
npm run dev        # Vite on http://localhost:3000
npm run build      # production bundle in dist/
npm run lint       # tsc --noEmit
npm run test:rules # Firestore rules tests (needs Java + firebase-tools + emulator)
```

1. Put your Firebase web config in `firebase-applet-config.json` (project id, API key, named
   Firestore database id).
2. In Firebase Console → Authentication, enable **Google** and **Email/Password** (guest keys are
   derived email/password accounts).
3. Deploy the rules: `npx firebase deploy --only firestore:rules` (or paste `firestore.rules`
   into Firestore → Rules). **Redeploy after pulling this build** — the rules must know the
   `timerMode: "instant"` value, the optional `prompts` / `answers` / `paused` fields, and the
   sender-id-free note shape.
4. The GitHub Pages workflow in `.github/workflows/pages.yml` deploys only the static site; it
   does not deploy rules.

## Security model

`firestore.rules` is the source of truth; all checks run on the server clock.

- `inboxes/{uid}` — public config (name, theme, unlockAt, anonymityMode, optional timerMode and
  prompts). Single-doc `get` only; never listable. Only the owner can write.
- `capsules/{id}` — envelope: avatar, optional sticker, display name, legacy rating fields,
  `unlockAt` (frozen), timestamps. No body and no sender account id: signed-in readers write the same anonymous shape
  as guests, so the inbox owner cannot identify a sender from the document.
- `capsuleSecrets/{id}` — message body + optional answers. `get` only when
  `request.time >= unlockAt` and only for the inbox owner. `list` is always denied.
- Sent notes cannot be updated by anyone; the owner can delete a note only as a paired batch.
- A paused inbox (`paused: true`) rejects new notes until the owner resumes it.
- This build always writes instant notes (`unlockAt` ≈ one minute ago), which the rules allow only
  when the inbox has `timerMode == "instant"`. The unlock check is still enforced by Firestore on
  every read; editing or replaying a cached snapshot cannot bypass it.
- Legacy timed notes (from earlier builds) keep their frozen `unlockAt` and stay hidden until then.
- Writer answers are validated on the client and bounded by rules (`prompts` ≤ 6000 chars,
  `answers` ≤ 4000 chars).

`tests/firestore.rules.test.mjs` starts the Firestore emulator and asserts 25 cases — including
unlock timing, freeze, list denial, owner-only body access, no sender ids on notes, no post-send
edits, instant notes, saved answers, paused inboxes, stickers, and prompt/timerMode validation.
All 25 pass with the emulator.

Hosting adds security headers (nosniff, frame denial, strict referrer policy and a frame-ancestors
CSP). The static client can also attach Firebase App Check tokens when a reCAPTCHA v3 site key is
supplied at build time:

```bash
# Firebase Console -> App Check -> register the web app with reCAPTCHA v3, copy the site key
VITE_FIREBASE_APPCHECK_SITE_KEY=your_site_key npm run build
npx firebase deploy --only hosting,firestore:rules
```

Without the key the site still works. Enable App Check enforcement for Firestore and
Authentication only after a build with the key is live and tokens are showing as valid in the
App Check console; local emulator and demo builds skip App Check.

## Optional public demo build

The client can be pointed at a throwaway Firebase Emulator Suite exposed through tunnels, so a
demo never touches the production project:

```bash
firebase emulators:start --only firestore,auth --project demo-sealed-notes
cloudflared tunnel --url http://127.0.0.1:8080  # → VITE_DEMO_FIRESTORE_HOST=host.trycloudflare.com
cloudflared tunnel --url http://127.0.0.1:9099  # → VITE_DEMO_AUTH_URL=https://host.trycloudflare.com

VITE_DEMO_FIRESTORE_HOST=… VITE_DEMO_AUTH_URL=https://… \
  VITE_DEMO_FIRESTORE_DB='(default)' VITE_DEMO_MODE=1 npm run build
```

Normal builds ignore all `VITE_DEMO_*` variables. Demo data lives only in that emulator and
disappears when it stops. Seed the emulator through its admin API; never reuse real keys.

## Project map

```
src/
  App.tsx                     page composition (home/sign-up, or writer link + dashboard)
  components/
    HomeLanding.tsx           base-URL sign-up home (no personal name)
    NoteComposer.tsx          message + category/randomize avatar + optional reader questions
    DashboardSimple.tsx       reader inbox (key panel, link settings, notes, note dialog)
    LinkSettings.tsx          name / theme / questions & polls / invite link
    InboxSetupFields.tsx      shared create-form fields (name, theme)
    PromptBuilder.tsx         reader's poll & question editor
    ReaderAccess.tsx          create/restore inbox (guest first, then Google)
    HowItWorks.tsx            one-line flow strip (write → roll → send)
    AvatarMarquee.tsx         decorative strip of every avatar
    PixelAvatarCanvas.tsx     pixel-avatar renderer
    KeyPanel.tsx / CelebrateSend.tsx / ErrorBoundary.tsx
  lib/
    firebase.ts               Firebase init (+ optional demo env endpoints)
    backend.ts                lazy Firebase/reader surface, loaded after first paint
    inboxCache.ts             localStorage cache for public inbox metadata (no Firebase import)
    notes.ts / inboxes.ts     Firestore reads/writes, validation, instant-only note creation
    prompts.ts                prompt/answer types, bounds and serialisation
    exportStoryPng.ts         canvas renderer for 1080×1920 Instagram story images
    keyIdentity.ts            guest key derivation, Google auth helpers
    pixelAvatar.ts            48 avatar presets in 6 categories
    sealTime.ts / useNow.ts / themes.ts / sha256.ts
firestore.rules               server-side security rules
tests/firestore.rules.test.mjs
```

Everything else is denied by the catch-all rule in `firestore.rules`.
