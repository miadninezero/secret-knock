// Firestore security-rules tests for the key-based sealed notes.
// Run with:  firebase emulators:exec --only firestore --project demo-sealed-notes "node --test tests/"
// The emulator enforces the real firestore.rules, so these assertions are the proof that
// nobody can read a message before its timer runs out.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
} from '@firebase/rules-unit-testing';
import {
  Timestamp,
  doc,
  getDoc,
  getDocs,
  collection,
  query,
  where,
  setDoc,
  writeBatch,
  serverTimestamp,
} from 'firebase/firestore';

const HOUR = 3600_000;
const MINUTE = 60_000;
const OWNER = 'reader_owner';
const OTHER = 'reader_other';
const GUEST = 'guest';

let testEnv;

const futureUnlock = () => Timestamp.fromMillis(Date.now() + 2 * HOUR);
const pastUnlock = () => Timestamp.fromMillis(Date.now() - MINUTE);

function inboxDoc(overrides = {}) {
  return {
    ownerUid: OWNER,
    displayName: 'Miad',
    themeId: 'sodium',
    unlockAt: futureUnlock(),
    anonymityMode: 'choice',
    createdAt: Timestamp.now(),
    updatedAt: Timestamp.now(),
    ...overrides,
  };
}

function capsuleDoc(overrides = {}) {
  return {
    inboxId: OWNER,
    displayName: 'Dana',
    isAnonymous: false,
    accentColor: 'pink',
    avatarGrid: '0'.repeat(100),
    avatarBg: '#A98BF7',
    charCount: 5,
    slapCount: 1,
    slapIntensity: 3,
    iqEstimate: 3,
    relationship: 'friend',
    unlockAt: futureUnlock(),
    ...overrides,
  };
}

function secretDoc(noteId, overrides = {}) {
  return {
    noteId,
    inboxId: OWNER,
    body: 'hello there',
    unlockAt: futureUnlock(),
    ...overrides,
  };
}

/** Seeds docs with rules disabled (what an admin / earlier data would look like). */
async function seed(path, data) {
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), path), data);
  });
}

/** Writes a capsule + its secret in one batch and returns the promise. */
function writeNote(db, noteId, capsule, secret) {
  const batch = writeBatch(db);
  batch.set(doc(db, 'capsules', noteId), {
    ...capsule,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'capsuleSecrets', noteId), {
    ...secret,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return batch.commit();
}

before(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: 'demo-sealed-notes',
    firestore: {
      host: '127.0.0.1',
      port: 8080,
      rules: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8'),
    },
  });
  await testEnv.clearFirestore();
  await seed(`inboxes/${OWNER}`, inboxDoc({ unlockAt: futureUnlock() }));
});

after(async () => {
  await testEnv?.cleanup();
});

// ---------------------------------------------------------------- writing notes

test('guest can seal a note that matches the inbox timer', async () => {
  const db = testEnv.unauthenticatedContext().firestore();
  const unlock = Timestamp.fromMillis(Date.now() + HOUR);
  await seed(`inboxes/${OWNER}`, inboxDoc({ unlockAt: unlock }));
  await assertSucceeds(
    writeNote(db, 'note_ok', capsuleDoc({ unlockAt: unlock }), secretDoc('note_ok', { unlockAt: unlock }))
  );
});

test('writer cannot pick an earlier seal time than the inbox timer', async () => {
  const db = testEnv.unauthenticatedContext().firestore();
  const unlock = Timestamp.fromMillis(Date.now() + HOUR);
  const earlier = Timestamp.fromMillis(Date.now() + 60_000);
  await seed(`inboxes/${OWNER}`, inboxDoc({ unlockAt: unlock }));
  await assertFails(
    writeNote(db, 'note_early', capsuleDoc({ unlockAt: earlier }), secretDoc('note_early', { unlockAt: earlier }))
  );
});

test('writer cannot seal a note with a past unlock time', async () => {
  const db = testEnv.unauthenticatedContext().firestore();
  await seed(`inboxes/${OWNER}`, inboxDoc({ unlockAt: futureUnlock() }));
  await assertFails(
    writeNote(db, 'note_past', capsuleDoc({ unlockAt: pastUnlock() }), secretDoc('note_past', { unlockAt: pastUnlock() }))
  );
});

test('capsule without its paired secret is rejected', async () => {
  const db = testEnv.unauthenticatedContext().firestore();
  const unlock = Timestamp.fromMillis(Date.now() + HOUR);
  await seed(`inboxes/${OWNER}`, inboxDoc({ unlockAt: unlock }));
  const batch = writeBatch(db);
  batch.set(doc(db, 'capsules', 'note_orphan'), {
    ...capsuleDoc({ unlockAt: unlock }),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  await assertFails(batch.commit());
});

test('notes store no sender id, even when a signed-in reader writes', async () => {
  const unlock = Timestamp.fromMillis(Date.now() + HOUR);
  const justNow = Timestamp.fromMillis(Date.now() - 60 * 1000);
  await seed(`inboxes/${OWNER}`, inboxDoc({ unlockAt: unlock, timerMode: 'instant' }));
  const writerDb = testEnv.authenticatedContext(OTHER).firestore();
  await assertSucceeds(
    writeNote(
      writerDb,
      'note_no_author',
      capsuleDoc({ unlockAt: justNow }),
      secretDoc('note_no_author', { unlockAt: justNow })
    )
  );

  const ownerDb = testEnv.authenticatedContext(OWNER).firestore();
  const capsuleSnap = await getDoc(doc(ownerDb, 'capsules', 'note_no_author'));
  assert.equal(capsuleSnap.exists(), true);
  assert.equal('authorUid' in capsuleSnap.data(), false);
  const secretSnap = await getDoc(doc(ownerDb, 'capsuleSecrets', 'note_no_author'));
  assert.equal(secretSnap.exists(), true);
  assert.equal('authorUid' in secretSnap.data(), false);

  // Even the writer who is signed in cannot read a note's body back.
  await assertFails(getDoc(doc(writerDb, 'capsuleSecrets', 'note_no_author')));
});

test('sender id fields are rejected on new notes', async () => {
  const db = testEnv.unauthenticatedContext().firestore();
  const unlock = Timestamp.fromMillis(Date.now() + HOUR);
  await seed(`inboxes/${OWNER}`, inboxDoc({ unlockAt: unlock }));
  await assertFails(
    writeNote(
      db,
      'note_author_field',
      capsuleDoc({ unlockAt: unlock, authorUid: 'guest' }),
      secretDoc('note_author_field', { unlockAt: unlock })
    )
  );
});

test('a sticker is optional and limited to known stamps', async () => {
  const db = testEnv.unauthenticatedContext().firestore();
  const unlock = Timestamp.fromMillis(Date.now() + HOUR);
  await seed(`inboxes/${OWNER}`, inboxDoc({ unlockAt: unlock, timerMode: 'instant' }));
  const justNow = Timestamp.fromMillis(Date.now() - 60 * 1000);
  await assertSucceeds(
    writeNote(
      db,
      'note_sticker',
      capsuleDoc({ unlockAt: justNow, sticker: 'heart' }),
      secretDoc('note_sticker', { unlockAt: justNow })
    )
  );
  await assertFails(
    writeNote(
      db,
      'note_bad_sticker',
      capsuleDoc({ unlockAt: justNow, sticker: 'dragon' }),
      secretDoc('note_bad_sticker', { unlockAt: justNow })
    )
  );
});

test('sister / brother relationship is accepted (regression)', async () => {
  const db = testEnv.unauthenticatedContext().firestore();
  const unlock = Timestamp.fromMillis(Date.now() + HOUR);
  await seed(`inboxes/${OWNER}`, inboxDoc({ unlockAt: unlock }));
  await assertSucceeds(
    writeNote(
      db,
      'note_sister',
      capsuleDoc({ unlockAt: unlock, relationship: 'sister' }),
      secretDoc('note_sister', { unlockAt: unlock })
    )
  );
});

// ------------------------------------------------------------- time-lock reads

test('owner cannot read a message body before the timer runs out (server clock)', async () => {
  const unlock = Timestamp.fromMillis(Date.now() + HOUR);
  await seed(`inboxes/${OWNER}`, inboxDoc({ unlockAt: unlock }));
  await seed('capsules/note_locked', {
    ...capsuleDoc({ unlockAt: unlock }),
    createdAt: Timestamp.now(),
    updatedAt: Timestamp.now(),
  });
  await seed('capsuleSecrets/note_locked', {
    ...secretDoc('note_locked', { unlockAt: unlock }),
    createdAt: Timestamp.now(),
    updatedAt: Timestamp.now(),
  });

  const ownerDb = testEnv.authenticatedContext(OWNER).firestore();
  await assertFails(getDoc(doc(ownerDb, 'capsuleSecrets', 'note_locked')));

  const otherDb = testEnv.authenticatedContext(OTHER).firestore();
  await assertFails(getDoc(doc(otherDb, 'capsuleSecrets', 'note_locked')));

  const guestDb = testEnv.unauthenticatedContext().firestore();
  await assertFails(getDoc(doc(guestDb, 'capsuleSecrets', 'note_locked')));
});

test('owner can read a message body once the timer has run out', async () => {
  const unlock = pastUnlock();
  await seed(`inboxes/${OWNER}`, inboxDoc({ unlockAt: unlock }));
  await seed('capsules/note_open', {
    ...capsuleDoc({ unlockAt: unlock }),
    createdAt: Timestamp.now(),
    updatedAt: Timestamp.now(),
  });
  await seed('capsuleSecrets/note_open', {
    ...secretDoc('note_open', { unlockAt: unlock }),
    createdAt: Timestamp.now(),
    updatedAt: Timestamp.now(),
  });

  const ownerDb = testEnv.authenticatedContext(OWNER).firestore();
  await assertSucceeds(getDoc(doc(ownerDb, 'capsuleSecrets', 'note_open')));

  // Someone else's key never opens it, even after the timer.
  const otherDb = testEnv.authenticatedContext(OTHER).firestore();
  await assertFails(getDoc(doc(otherDb, 'capsuleSecrets', 'note_open')));
});

test('message bodies can never be listed, even by the owner', async () => {
  const ownerDb = testEnv.authenticatedContext(OWNER).firestore();
  await assertFails(getDocs(collection(ownerDb, 'capsuleSecrets')));
});

test('owner can list envelopes for their inbox before unlock, strangers cannot', async () => {
  const unlock = Timestamp.fromMillis(Date.now() + HOUR);
  await seed(`inboxes/${OWNER}`, inboxDoc({ unlockAt: unlock }));
  await seed('capsules/note_env', {
    ...capsuleDoc({ unlockAt: unlock }),
    createdAt: Timestamp.now(),
    updatedAt: Timestamp.now(),
  });

  const ownerDb = testEnv.authenticatedContext(OWNER).firestore();
  await assertSucceeds(getDocs(query(collection(ownerDb, 'capsules'), where('inboxId', '==', OWNER))));
  await assertSucceeds(getDoc(doc(ownerDb, 'capsules', 'note_env')));

  const otherDb = testEnv.authenticatedContext(OTHER).firestore();
  await assertFails(getDoc(doc(otherDb, 'capsules', 'note_env')));
  await assertFails(getDocs(query(collection(otherDb, 'capsules'), where('inboxId', '==', OWNER))));
});

test('sent notes cannot be edited by anyone', async () => {
  const unlock = Timestamp.fromMillis(Date.now() + HOUR);
  await seed(`inboxes/${OWNER}`, inboxDoc({ unlockAt: unlock }));
  await seed('capsules/note_edit', {
    ...capsuleDoc({ unlockAt: unlock }),
    createdAt: Timestamp.now(),
    updatedAt: Timestamp.now(),
  });
  await seed('capsuleSecrets/note_edit', {
    ...secretDoc('note_edit', { unlockAt: unlock }),
    createdAt: Timestamp.now(),
    updatedAt: Timestamp.now(),
  });

  const writerDb = testEnv.authenticatedContext(OTHER).firestore();
  await assertFails(
    writeBatch(writerDb)
      .update(doc(writerDb, 'capsuleSecrets', 'note_edit'), {
        body: 'sneaky rewrite',
        updatedAt: serverTimestamp(),
      })
      .commit()
  );

  const ownerDb = testEnv.authenticatedContext(OWNER).firestore();
  await assertFails(
    writeBatch(ownerDb)
      .update(doc(ownerDb, 'capsules', 'note_edit'), {
        displayName: 'Changed',
        updatedAt: serverTimestamp(),
      })
      .commit()
  );
});

test('deleting a secret without its capsule is rejected', async () => {
  const unlock = Timestamp.fromMillis(Date.now() + HOUR);
  await seed('capsules/note_del', {
    ...capsuleDoc({ unlockAt: unlock }),
    createdAt: Timestamp.now(),
    updatedAt: Timestamp.now(),
  });
  await seed('capsuleSecrets/note_del', {
    ...secretDoc('note_del', { unlockAt: unlock }),
    createdAt: Timestamp.now(),
    updatedAt: Timestamp.now(),
  });
  const ownerDb = testEnv.authenticatedContext(OWNER).firestore();
  await assertFails(
    writeBatch(ownerDb)
      .delete(doc(ownerDb, 'capsuleSecrets', 'note_del'))
      .commit()
  );
});

// ------------------------------------------------------------ anonymity rules

test('fully anonymous link rejects named notes, accepts anonymous ones', async () => {
  const unlock = Timestamp.fromMillis(Date.now() + HOUR);
  await seed(`inboxes/${OWNER}`, inboxDoc({ unlockAt: unlock, anonymityMode: 'always_anonymous' }));
  const db = testEnv.unauthenticatedContext().firestore();

  await assertFails(
    writeNote(
      db,
      'note_named_reject',
      capsuleDoc({ unlockAt: unlock, displayName: 'Dana', isAnonymous: false }),
      secretDoc('note_named_reject', { unlockAt: unlock })
    )
  );
  await assertSucceeds(
    writeNote(
      db,
      'note_anon_ok',
      capsuleDoc({ unlockAt: unlock, displayName: 'Anonymous', isAnonymous: true }),
      secretDoc('note_anon_ok', { unlockAt: unlock })
    )
  );
});

test('names-required link rejects anonymous notes, accepts named ones', async () => {
  const unlock = Timestamp.fromMillis(Date.now() + HOUR);
  await seed(`inboxes/${OWNER}`, inboxDoc({ unlockAt: unlock, anonymityMode: 'always_named' }));
  const db = testEnv.unauthenticatedContext().firestore();

  await assertFails(
    writeNote(
      db,
      'note_anon_reject',
      capsuleDoc({ unlockAt: unlock, displayName: 'Anonymous', isAnonymous: true }),
      secretDoc('note_anon_reject', { unlockAt: unlock })
    )
  );
  await assertSucceeds(
    writeNote(
      db,
      'note_named_ok',
      capsuleDoc({ unlockAt: unlock, displayName: 'Dana', isAnonymous: false }),
      secretDoc('note_named_ok', { unlockAt: unlock })
    )
  );
});

// -------------------------------------------------------------- inbox settings

test('inbox can only be created by its owner with a future timer', async () => {
  const ownerDb = testEnv.authenticatedContext('reader_fresh_b').firestore();
  const otherDb = testEnv.authenticatedContext('reader_x').firestore();

  // someone else trying to write into the owner's inbox path
  await assertFails(
    setDoc(doc(otherDb, 'inboxes', OWNER), {
      ...inboxDoc(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  // own path, past timer → rejected
  await assertFails(
    setDoc(doc(ownerDb, 'inboxes', 'reader_fresh_a'), {
      ...inboxDoc({ ownerUid: 'reader_fresh_a', unlockAt: pastUnlock() }),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  // own path, valid timer → accepted
  await assertSucceeds(
    setDoc(doc(ownerDb, 'inboxes', 'reader_fresh_b'), {
      ...inboxDoc({ ownerUid: 'reader_fresh_b' }),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );
});

test('inbox timer can move later but never into the past', async () => {
  const ownerDb = testEnv.authenticatedContext(OWNER).firestore();
  const unlock = Timestamp.fromMillis(Date.now() + HOUR);
  await seed(`inboxes/${OWNER}`, inboxDoc({ unlockAt: unlock }));

  await assertFails(
    setDoc(
      doc(ownerDb, 'inboxes', OWNER),
      { unlockAt: pastUnlock(), updatedAt: serverTimestamp() },
      { merge: true }
    )
  );

  await assertSucceeds(
    setDoc(
      doc(ownerDb, 'inboxes', OWNER),
      {
        unlockAt: Timestamp.fromMillis(Date.now() + 5 * HOUR),
        anonymityMode: 'always_anonymous',
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    )
  );
});

test('site default pointer can be claimed once by a reader that owns an inbox', async () => {
  const otherDb = testEnv.authenticatedContext('reader_claimer').firestore();
  // no inbox for this reader yet → cannot claim
  await assertFails(
    setDoc(doc(otherDb, 'siteConfig', 'default'), {
      inboxId: 'reader_claimer',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  await seed('inboxes/reader_claimer', inboxDoc({ ownerUid: 'reader_claimer' }));
  await assertFails(
    setDoc(doc(otherDb, 'siteConfig', 'default'), {
      inboxId: OWNER,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );
  await assertSucceeds(
    setDoc(doc(otherDb, 'siteConfig', 'default'), {
      inboxId: 'reader_claimer',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );
  // once claimed, nobody can re-point it
  const ownerDb = testEnv.authenticatedContext(OWNER).firestore();
  await assertFails(
    setDoc(doc(ownerDb, 'siteConfig', 'default'), {
      inboxId: OWNER,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );
});

// ---------------------------------------------- reader questions & writer timers

test('inbox accepts optional timerMode and prompts, and rejects bad shapes', async () => {
  const ownerDb = testEnv.authenticatedContext(OWNER).firestore();
  const unlock = Timestamp.fromMillis(Date.now() + 2 * HOUR);
  await seed(`inboxes/${OWNER}`, inboxDoc({ unlockAt: unlock }));

  await assertSucceeds(
    setDoc(
      doc(ownerDb, 'inboxes', OWNER),
      {
        timerMode: 'writer',
        prompts: JSON.stringify([
          { id: 'p1', kind: 'poll', question: 'Pick one', options: ['A', 'B'], required: true },
        ]),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    )
  );

  await assertSucceeds(
    setDoc(
      doc(ownerDb, 'inboxes', OWNER),
      { timerMode: 'instant', updatedAt: serverTimestamp() },
      { merge: true }
    )
  );

  await assertFails(
    setDoc(
      doc(ownerDb, 'inboxes', OWNER),
      { timerMode: 'sometimes', updatedAt: serverTimestamp() },
      { merge: true }
    )
  );

  await assertFails(
    setDoc(
      doc(ownerDb, 'inboxes', OWNER),
      { prompts: 'x'.repeat(6001), updatedAt: serverTimestamp() },
      { merge: true }
    )
  );
});

test('writer-picked timer mode accepts later unlocks and rejects earlier or far-future ones', async () => {
  const db = testEnv.unauthenticatedContext().firestore();
  const unlock = Timestamp.fromMillis(Date.now() + HOUR);
  await seed(`inboxes/${OWNER}`, inboxDoc({ unlockAt: unlock, timerMode: 'writer' }));

  const later = Timestamp.fromMillis(unlock.toMillis() + 2 * HOUR);
  await assertSucceeds(
    writeNote(db, 'note_writer_later', capsuleDoc({ unlockAt: later }), secretDoc('note_writer_later', { unlockAt: later }))
  );

  const earlier = Timestamp.fromMillis(unlock.toMillis() - 30 * MINUTE);
  await assertFails(
    writeNote(db, 'note_writer_earlier', capsuleDoc({ unlockAt: earlier }), secretDoc('note_writer_earlier', { unlockAt: earlier }))
  );

  const tooFar = Timestamp.fromMillis(unlock.toMillis() + 366 * 24 * HOUR);
  await assertFails(
    writeNote(db, 'note_writer_far', capsuleDoc({ unlockAt: tooFar }), secretDoc('note_writer_far', { unlockAt: tooFar }))
  );

  // The capsule and its secret must still agree on the chosen timer.
  await assertFails(
    writeNote(
      db,
      'note_writer_mismatch',
      capsuleDoc({ unlockAt: later }),
      secretDoc('note_writer_mismatch', { unlockAt: unlock })
    )
  );
});

test('sealed answers are accepted and bounded', async () => {
  const unlock = Timestamp.fromMillis(Date.now() + HOUR);
  await seed(`inboxes/${OWNER}`, inboxDoc({ unlockAt: unlock }));
  const db = testEnv.unauthenticatedContext().firestore();
  const answers = JSON.stringify([
    { id: 'p1', kind: 'poll', question: 'Pick one', answer: 'A' },
  ]);

  await assertSucceeds(
    writeNote(
      db,
      'note_answers',
      capsuleDoc({ unlockAt: unlock }),
      secretDoc('note_answers', { unlockAt: unlock, answers })
    )
  );

  await assertFails(
    writeNote(
      db,
      'note_answers_big',
      capsuleDoc({ unlockAt: unlock }),
      secretDoc('note_answers_big', { unlockAt: unlock, answers: 'x'.repeat(4001) })
    )
  );
});

test('paused inboxes reject new notes until resumed', async () => {
  const unlock = Timestamp.fromMillis(Date.now() + HOUR);
  await seed(`inboxes/${OWNER}`, inboxDoc({ unlockAt: unlock, timerMode: 'instant', paused: true }));
  const db = testEnv.unauthenticatedContext().firestore();
  const justNow = Timestamp.fromMillis(Date.now() - 60 * 1000);
  await assertFails(
    writeNote(
      db,
      'note_paused',
      capsuleDoc({ unlockAt: justNow }),
      secretDoc('note_paused', { unlockAt: justNow })
    )
  );

  const ownerDb = testEnv.authenticatedContext(OWNER).firestore();
  await assertSucceeds(
    setDoc(doc(ownerDb, 'inboxes', OWNER), { paused: false, updatedAt: serverTimestamp() }, { merge: true })
  );
  await assertSucceeds(
    writeNote(
      db,
      'note_resumed',
      capsuleDoc({ unlockAt: justNow }),
      secretDoc('note_resumed', { unlockAt: justNow })
    )
  );
});

test('inbox pause flag is owner-only', async () => {
  await seed(`inboxes/${OWNER}`, inboxDoc());
  const otherDb = testEnv.authenticatedContext(OTHER).firestore();
  await assertFails(
    setDoc(doc(otherDb, 'inboxes', OWNER), { paused: true, updatedAt: serverTimestamp() }, { merge: true })
  );
  const ownerDb = testEnv.authenticatedContext(OWNER).firestore();
  await assertSucceeds(
    setDoc(doc(ownerDb, 'inboxes', OWNER), { paused: true, updatedAt: serverTimestamp() }, { merge: true })
  );
  await assertFails(
    setDoc(doc(ownerDb, 'inboxes', OWNER), { paused: 'yes', updatedAt: serverTimestamp() }, { merge: true })
  );
});

test('instant inboxes open notes immediately and reject future-dated ones', async () => {
  const future = Timestamp.fromMillis(Date.now() + 2 * HOUR);
  await seed(`inboxes/${OWNER}`, inboxDoc({ unlockAt: future, timerMode: 'instant' }));
  const db = testEnv.unauthenticatedContext().firestore();
  const justNow = Timestamp.fromMillis(Date.now() - 60 * 1000);

  await assertSucceeds(
    writeNote(
      db,
      'note_instant',
      capsuleDoc({ unlockAt: justNow }),
      secretDoc('note_instant', { unlockAt: justNow, body: 'Instant hello' })
    )
  );

  // The reader can open it right away.
  const ownerDb = testEnv.authenticatedContext(OWNER).firestore();
  await assertSucceeds(getDoc(doc(ownerDb, 'capsuleSecrets', 'note_instant')));

  // Instant inboxes may not seal notes for the future.
  await assertFails(
    writeNote(
      db,
      'note_instant_future',
      capsuleDoc({ unlockAt: future }),
      secretDoc('note_instant_future', { unlockAt: future })
    )
  );
});
