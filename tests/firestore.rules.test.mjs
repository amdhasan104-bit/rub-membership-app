import { readFileSync } from 'node:fs';
import { before, after, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  initializeTestEnvironment,
  assertSucceeds,
  assertFails
} from '@firebase/rules-unit-testing';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  Timestamp
} from 'firebase/firestore';

const PROJECT_ID = 'demo-rub-membership';
const PRESIDENT_UID = 'x9FUnF9an0PxXM6TjSbJrWnad8w2';
let env;

before(async () => {
  env = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: { rules: readFileSync('firestore.rules', 'utf8') }
  });
});

after(async () => {
  await env.cleanup();
});

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async context => {
    const db = context.firestore();
    await setDoc(doc(db, 'admins', 'active-admin'), { active: true });
    await setDoc(doc(db, 'admins', 'inactive-admin'), { active: false });
    await setDoc(doc(db, 'members', 'member-a'), {
      uid: 'member-a', role: 'member', status: 'approved',
      fullName: 'Test Member', deletedAt: null
    });
    await setDoc(doc(db, 'members', 'member-b'), {
      uid: 'member-b', role: 'member', status: 'pending',
      fullName: 'Pending Member'
    });
    await setDoc(doc(db, 'payments', 'payment-a'), {
      uid: 'member-a', amount: 100, month: 1, year: 2026
    });
  });
});

test('a member can submit only their own pending application', async () => {
  const db = env.authenticatedContext('new-member').firestore();
  await assertSucceeds(setDoc(doc(db, 'members', 'new-member'), {
    uid: 'new-member', role: 'member', status: 'pending', memberNo: null
  }));
  await assertFails(setDoc(doc(db, 'members', 'other-user'), {
    uid: 'other-user', role: 'member', status: 'pending', memberNo: null
  }));
  await assertFails(setDoc(doc(db, 'members', 'approved-user'), {
    uid: 'approved-user', role: 'member', status: 'approved', memberNo: 'RUB-001'
  }));
});

test('members can read only their own member record; active admins can read all', async () => {
  const memberDb = env.authenticatedContext('member-a').firestore();
  await assertSucceeds(getDoc(doc(memberDb, 'members', 'member-a')));
  await assertFails(getDoc(doc(memberDb, 'members', 'member-b')));

  const adminDb = env.authenticatedContext('active-admin').firestore();
  await assertSucceeds(getDocs(collection(adminDb, 'members')));

  const inactiveDb = env.authenticatedContext('inactive-admin').firestore();
  await assertFails(getDocs(collection(inactiveDb, 'members')));
});

test('only admins can move a record to trash and only within 30 days can restore', async () => {
  const memberDb = env.authenticatedContext('member-a').firestore();
  await assertFails(updateDoc(doc(memberDb, 'members', 'member-a'), {
    deletedAt: Timestamp.now(),
    deletedBy: 'member-a',
    restoreUntil: Timestamp.fromMillis(Date.now() + 30 * 86400000)
  }));

  const adminDb = env.authenticatedContext('active-admin').firestore();
  const now = Date.now();
  await assertSucceeds(updateDoc(doc(adminDb, 'members', 'member-a'), {
    deletedAt: Timestamp.fromMillis(now),
    deletedBy: 'active-admin',
    restoreUntil: Timestamp.fromMillis(now + 30 * 86400000)
  }));

  await assertSucceeds(updateDoc(doc(adminDb, 'members', 'member-a'), {
    deletedAt: null,
    deletedBy: null,
    restoreUntil: null,
    deletedFromStatus: null
  }));
});

test('admins cannot create a trash window longer than 30 days or restore an expired record', async () => {
  const adminDb = env.authenticatedContext('active-admin').firestore();
  const now = Date.now();

  await assertFails(updateDoc(doc(adminDb, 'members', 'member-a'), {
    deletedAt: Timestamp.fromMillis(now),
    deletedBy: 'active-admin',
    restoreUntil: Timestamp.fromMillis(now + 31 * 86400000)
  }));

  await env.withSecurityRulesDisabled(async context => {
    await updateDoc(doc(context.firestore(), 'members', 'member-a'), {
      deletedAt: Timestamp.fromMillis(now - 31 * 86400000),
      deletedBy: 'active-admin',
      restoreUntil: Timestamp.fromMillis(now - 86400000)
    });
  });

  await assertFails(updateDoc(doc(adminDb, 'members', 'member-a'), {
    deletedAt: null,
    deletedBy: null,
    restoreUntil: null
  }));
});

test('president UID receives admin permissions without an admins document', async () => {
  const presidentDb = env.authenticatedContext(PRESIDENT_UID).firestore();
  await assertSucceeds(getDocs(collection(presidentDb, 'members')));
});

test('payment records are preserved and members cannot write payment records', async () => {
  const memberDb = env.authenticatedContext('member-a').firestore();
  await assertSucceeds(getDoc(doc(memberDb, 'payments', 'payment-a')));
  await assertFails(setDoc(doc(memberDb, 'payments', 'fraudulent'), {
    uid: 'member-a', amount: 999999
  }));

  const adminDb = env.authenticatedContext('active-admin').firestore();
  await assertSucceeds(setDoc(doc(adminDb, 'payments', 'payment-new'), {
    uid: 'member-a', amount: 200
  }));
});

test('only admins can change dues and member history; signed-in users can read notices', async () => {
  const memberDb = env.authenticatedContext('member-a').firestore();
  await assertFails(setDoc(doc(memberDb, 'duesSettings', 'monthly'), {
    roleName: 'সভাপতি', monthlyAmount: 500
  }));
  await assertFails(setDoc(doc(memberDb, 'memberHistory', 'history-a'), {
    uid: 'member-a', type: 'change'
  }));

  const adminDb = env.authenticatedContext('active-admin').firestore();
  await assertSucceeds(setDoc(doc(adminDb, 'duesSettings', 'monthly'), {
    roleName: 'সভাপতি', monthlyAmount: 500
  }));
  await assertSucceeds(setDoc(doc(adminDb, 'memberHistory', 'history-a'), {
    uid: 'member-a', type: 'change'
  }));
  await assertSucceeds(getDocs(collection(memberDb, 'notices')));
  await assertFails(getDocs(collection(env.unauthenticatedContext().firestore(), 'notices')));
});

test('permanent deletion of member records is disabled, including for admins', async () => {
  const adminDb = env.authenticatedContext('active-admin').firestore();
  const result = await import('firebase/firestore');
  await assertFails(result.deleteDoc(doc(adminDb, 'members', 'member-a')));
});
