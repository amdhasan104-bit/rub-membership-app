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
  Timestamp,
  deleteDoc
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
      fullName: 'Test Member', memberNo: 'RUB-001', category: 'associate',
      phone: '01700000000', mediaName: 'Test News', nidNumber: '1234567890',
      deletedAt: null
    });
    await setDoc(doc(db, 'members', 'member-b'), {
      uid: 'member-b', role: 'member', status: 'pending',
      fullName: 'Pending Member', deletedAt: null
    });
    await setDoc(doc(db, 'payments', 'payment-a'), {
      uid: 'member-a', amount: 100, month: 1, year: 2026
    });
  });
});

function validApplication(uid, email) {
  return {
    uid, fullName: 'New Member', gender: 'male', guardianName: '', phone: '01700000000',
    email, presentAddress: 'Baghaichhari', permanentAddress: '',
    birthDate: '1990-01-01', mediaName: 'Test News',
    mediaDesignation: '', workplace: '', previousOrgStatus: 'no', isFounder: false,
    foundingPosition: '', previousOrgDetails: '', motivation: 'I want to serve the community.',
    appliedCategory: 'associate', category: null, role: 'member',
    roleName: 'সাধারণ সদস্য', monthlyDues: null,
    documents: { submissionMethod: 'in_person', verified: false },
    reference: { name: 'Ref', designation: 'Editor', address: 'Town', phone: '01700000001' },
    status: 'pending', memberNo: null, proposedMemberNo: 'RUB-002', createdAt: Timestamp.now(),
    membershipYear: 2026
  };
}

test('users can create and read only their own account profile', async () => {
  const db = env.authenticatedContext('new-account', { email: 'account@example.com' }).firestore();
  const account = {
    uid: 'new-account', fullName: 'New Account', gender: 'female',
    email: 'account@example.com', phone: '01700000000', createdAt: Timestamp.now()
  };
  await assertSucceeds(setDoc(doc(db, 'accounts', 'new-account'), account));
  await assertSucceeds(getDoc(doc(db, 'accounts', 'new-account')));
  await assertFails(getDoc(doc(db, 'accounts', 'another-account')));
  await assertFails(updateDoc(doc(db, 'accounts', 'new-account'), { fullName: 'Changed' }));
  await assertFails(setDoc(doc(db, 'accounts', 'wrong-email'), { ...account, uid: 'wrong-email' }));
  await assertFails(setDoc(doc(db, 'accounts', 'invalid-gender'), { ...account, uid: 'invalid-gender', gender: 'unknown' }));
});

test('a member can submit only their own schema-valid pending application', async () => {
  const db = env.authenticatedContext('new-member', { email: 'new@example.com' }).firestore();
  await assertSucceeds(setDoc(doc(db, 'members', 'new-member'), validApplication('new-member', 'new@example.com')));
  await assertFails(setDoc(doc(db, 'members', 'other-user'), validApplication('other-user', 'new@example.com')));

  const extra = validApplication('new-member', 'new@example.com');
  extra.isAdmin = true;
  await assertFails(setDoc(doc(db, 'members', 'new-member-extra'), extra));

  const wrongEmail = validApplication('new-member', 'victim@example.com');
  await assertFails(setDoc(doc(db, 'members', 'new-member-email'), wrongEmail));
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

test('members cannot change their own role, status, category, or profile data', async () => {
  const memberDb = env.authenticatedContext('member-a').firestore();
  await assertFails(updateDoc(doc(memberDb, 'members', 'member-a'), { fullName: 'Changed' }));
  await assertFails(updateDoc(doc(memberDb, 'members', 'member-a'), { status: 'approved' }));
  await assertFails(updateDoc(doc(memberDb, 'members', 'member-a'), { role: 'admin' }));
});

test('admins may update approved member business fields but cannot add arbitrary fields', async () => {
  const adminDb = env.authenticatedContext('active-admin').firestore();
  await assertSucceeds(updateDoc(doc(adminDb, 'members', 'member-a'), {
    monthlyDues: 500, duesUpdatedBy: 'active-admin', duesUpdatedAt: Timestamp.now()
  }));
  await assertFails(updateDoc(doc(adminDb, 'members', 'member-a'), { isAdmin: true }));
  await assertFails(updateDoc(doc(adminDb, 'members', 'member-a'), { uid: 'other-user' }));
  await assertFails(updateDoc(doc(adminDb, 'members', 'member-a'), { role: 'admin' }));
  await assertFails(updateDoc(doc(adminDb, 'members', 'member-a'), { monthlyDues: -1 }));
  await assertFails(updateDoc(doc(adminDb, 'members', 'member-a'), { monthlyDues: 1000001 }));
  await assertFails(updateDoc(doc(adminDb, 'members', 'member-a'), { category: 'superadmin' }));
  await assertFails(updateDoc(doc(adminDb, 'members', 'member-a'), { status: 'superadmin' }));
  await assertFails(updateDoc(doc(adminDb, 'members', 'member-a'), { roleName: 'x'.repeat(101) }));
});

test('only admins can move a record to trash and only within 24 hours can restore', async () => {
  const memberDb = env.authenticatedContext('member-a').firestore();
  await assertFails(updateDoc(doc(memberDb, 'members', 'member-a'), {
    deletedAt: Timestamp.now(), deletedBy: 'member-a',
    restoreUntil: Timestamp.fromMillis(Date.now() + 30 * 86400000),
    deletedFromStatus: 'approved'
  }));

  const adminDb = env.authenticatedContext('active-admin').firestore();
  const now = Date.now();
  await assertSucceeds(updateDoc(doc(adminDb, 'members', 'member-a'), {
    deletedAt: Timestamp.fromMillis(now), deletedBy: 'active-admin',
    restoreUntil: Timestamp.fromMillis(now + 23 * 60 * 60 * 1000),
    deletedFromStatus: 'approved'
  }));
  await assertSucceeds(updateDoc(doc(adminDb, 'members', 'member-a'), {
    deletedAt: null, deletedBy: null, restoreUntil: null, deletedFromStatus: null
  }));
});

test('admins cannot create a trash window longer than 24 hours or restore an expired record', async () => {
  const adminDb = env.authenticatedContext('active-admin').firestore();
  const now = Date.now();
  await assertFails(updateDoc(doc(adminDb, 'members', 'member-a'), {
    deletedAt: Timestamp.fromMillis(now), deletedBy: 'active-admin',
    restoreUntil: Timestamp.fromMillis(now + 25 * 60 * 60 * 1000),
    deletedFromStatus: 'approved'
  }));

  await env.withSecurityRulesDisabled(async context => {
    await updateDoc(doc(context.firestore(), 'members', 'member-a'), {
      deletedAt: Timestamp.fromMillis(now - 25 * 60 * 60 * 1000),
      deletedBy: 'active-admin',
      restoreUntil: Timestamp.fromMillis(now - 86400000),
      deletedFromStatus: 'approved'
    });
  });

  await assertFails(updateDoc(doc(adminDb, 'members', 'member-a'), {
    deletedAt: null, deletedBy: null, restoreUntil: null, deletedFromStatus: null
  }));
});

test('president UID receives admin permissions without an admins document', async () => {
  const presidentDb = env.authenticatedContext(PRESIDENT_UID).firestore();
  await assertSucceeds(getDocs(collection(presidentDb, 'members')));
});

test('payment ledger is admin-created, validated, and immutable', async () => {
  const memberDb = env.authenticatedContext('member-a').firestore();
  await assertSucceeds(getDoc(doc(memberDb, 'payments', 'payment-a')));
  await assertFails(setDoc(doc(memberDb, 'payments', 'fraudulent'), {
    uid: 'member-a', amount: 999999
  }));

  const adminDb = env.authenticatedContext('active-admin').firestore();
  const payment = {
    uid: 'member-a', memberName: 'Test Member', memberNo: 'RUB-001',
    month: 1, year: 2026, amount: 200, paymentDate: '2026-01-01',
    receiptNo: 'R-001', note: '', recordedAt: Timestamp.now(),
    recordedBy: 'active-admin'
  };
  await assertSucceeds(setDoc(doc(adminDb, 'payments', 'payment-new'), payment));
  await assertFails(setDoc(doc(adminDb, 'payments', 'payment-bad'), { ...payment, amount: -5 }));
  await assertFails(updateDoc(doc(adminDb, 'payments', 'payment-a'), { amount: 1 }));
  await assertFails(deleteDoc(doc(adminDb, 'payments', 'payment-a')));
});

test('dues settings are validated; member history is append-only; notices are authenticated and immutable', async () => {
  const memberDb = env.authenticatedContext('member-a').firestore();
  await assertFails(setDoc(doc(memberDb, 'duesSettings', 'monthly'), {
    roleName: 'সভাপতি', monthlyAmount: 500
  }));
  await assertFails(setDoc(doc(memberDb, 'memberHistory', 'history-a'), {
    uid: 'member-a', type: 'change'
  }));

  const adminDb = env.authenticatedContext('active-admin').firestore();
  await assertSucceeds(setDoc(doc(adminDb, 'duesSettings', 'monthly'), {
    roleName: 'সভাপতি', monthlyAmount: 500, createdAt: Timestamp.now(), createdBy: 'active-admin'
  }));
  await assertFails(setDoc(doc(adminDb, 'duesSettings', 'bad'), {
    roleName: 'সভাপতি', monthlyAmount: -500, createdAt: Timestamp.now(), createdBy: 'active-admin'
  }));
  await assertSucceeds(setDoc(doc(adminDb, 'memberHistory', 'history-a'), {
    uid: 'member-a', type: 'change', decisionReference: 'Resolution 01',
    changedBy: 'active-admin', changedAt: Timestamp.now()
  }));
  await assertFails(updateDoc(doc(adminDb, 'memberHistory', 'history-a'), { type: 'tampered' }));
  await assertSucceeds(setDoc(doc(adminDb, 'notices', 'notice-a'), {
    title: 'Notice', body: 'Test', createdAt: Timestamp.now(), createdBy: 'active-admin'
  }));
  await assertFails(updateDoc(doc(adminDb, 'notices', 'notice-a'), { title: 'Tampered' }));
  await assertSucceeds(getDocs(collection(memberDb, 'notices')));
  await assertFails(getDocs(collection(env.unauthenticatedContext().firestore(), 'notices')));
});

test('committee details are public while committee contact numbers remain admin-only', async () => {
  const adminDb = env.authenticatedContext('active-admin').firestore();
  const memberDb = env.authenticatedContext('member-a').firestore();
  const publicDb = env.unauthenticatedContext().firestore();
  const committee = {
    committeeType: 'executive',
    name: 'Test President',
    position: 'সভাপতি',
    mediaName: 'Test News',
    committeePhoto: 'data:image/jpeg;base64,AA==',
    sortOrder: 0,
    active: true,
    createdAt: Timestamp.now(),
    createdBy: 'active-admin'
  };

  await assertSucceeds(setDoc(doc(adminDb, 'committeeMembers', 'committee-a'), committee));
  const publicRead = await assertSucceeds(getDoc(doc(publicDb, 'committeeMembers', 'committee-a')));
  assert.equal(publicRead.data().name, 'Test President');
  assert.equal(publicRead.data().committeePhoto, 'data:image/jpeg;base64,AA==');
  assert.equal(Object.hasOwn(publicRead.data(), 'phone'), false);
  await assertFails(updateDoc(doc(adminDb, 'committeeMembers', 'committee-a'), { committeePhoto: 'x'.repeat(180001) }));
  await assertFails(setDoc(doc(memberDb, 'committeeMembers', 'committee-b'), committee));
  await assertFails(deleteDoc(doc(adminDb, 'committeeMembers', 'committee-a')));

  await assertSucceeds(setDoc(doc(adminDb, 'committeeContacts', 'committee-a'), {
    phone: '01700000000',
    createdAt: Timestamp.now(),
    createdBy: 'active-admin'
  }));
  await assertSucceeds(getDoc(doc(adminDb, 'committeeContacts', 'committee-a')));
  await assertFails(getDoc(doc(memberDb, 'committeeContacts', 'committee-a')));
  await assertFails(getDoc(doc(publicDb, 'committeeContacts', 'committee-a')));
  await assertFails(setDoc(doc(memberDb, 'committeeContacts', 'committee-b'), {
    phone: '01700000001',
    createdAt: Timestamp.now(),
    createdBy: 'member-a'
  }));
  await assertFails(deleteDoc(doc(adminDb, 'committeeContacts', 'committee-a')));
});

test('admins cannot promote themselves by writing admins documents', async () => {
  const adminDb = env.authenticatedContext('active-admin').firestore();
  await assertFails(setDoc(doc(adminDb, 'admins', 'attacker'), { active: true }));
  await assertFails(updateDoc(doc(adminDb, 'admins', 'active-admin'), { active: false }));
});

test('only expired trashed member records and inactive directory copies can be purged', async () => {
  const adminDb = env.authenticatedContext('active-admin').firestore();
  const activeMemberRef = doc(adminDb, 'members', 'member-a');
  await assertFails(deleteDoc(activeMemberRef));

  await env.withSecurityRulesDisabled(async context => {
    const db = context.firestore();
    await setDoc(doc(db, 'members', 'expired-member'), {
      uid: 'expired-member', status: 'approved',
      deletedAt: Timestamp.fromMillis(Date.now() - 25 * 60 * 60 * 1000),
      restoreUntil: Timestamp.fromMillis(Date.now() - 1000)
    });
    await setDoc(doc(db, 'memberDirectory', 'expired-member'), {
      uid: 'expired-member', active: false
    });
    await setDoc(doc(db, 'memberDirectory', 'active-copy'), {
      uid: 'active-copy', active: true
    });
  });

  await assertSucceeds(deleteDoc(doc(adminDb, 'members', 'expired-member')));
  await assertSucceeds(deleteDoc(doc(adminDb, 'memberDirectory', 'expired-member')));
  await assertFails(deleteDoc(doc(adminDb, 'memberDirectory', 'active-copy')));
});

test('ID card requests are member-owned, validated, admin-reviewed, and immutable after review', async () => {
  const memberDb = env.authenticatedContext('member-a').firestore();
  const request = {
    uid: 'member-a', memberName: 'Test Member', memberNo: 'RUB-001',
    phone: '01700000000', nidNumber: '1234567890', mediaName: 'Test News',
    photoData: 'data:image/jpeg;base64,ZmFrZQ==', requestType: 'new', correctionReason: '', status: 'pending',
    createdAt: Timestamp.now()
  };
  await assertSucceeds(setDoc(doc(memberDb, 'idCardRequests', 'request-a'), request));
  await assertFails(getDoc(doc(memberDb, 'idCardRequests', 'request-b')));
  await assertFails(setDoc(doc(memberDb, 'idCardRequests', 'request-other'), {
    ...request, uid: 'member-b'
  }));
  await assertFails(setDoc(doc(memberDb, 'idCardRequests', 'request-fake'), {
    ...request, memberNo: 'RUB-999'
  }));

  const adminDb = env.authenticatedContext('active-admin').firestore();
  await assertSucceeds(updateDoc(doc(adminDb, 'idCardRequests', 'request-a'), {
    status: 'approved', issueDate: '2026-12-28', expiryDate: '2026-12-31',
    reviewedAt: Timestamp.now(), reviewedBy: 'active-admin', adminNote: ''
  }));
  await assertSucceeds(getDoc(doc(memberDb, 'idCardRequests', 'request-a')));
  await assertFails(updateDoc(doc(memberDb, 'idCardRequests', 'request-a'), { status: 'approved' }));
  await assertFails(updateDoc(doc(adminDb, 'idCardRequests', 'request-a'), { status: 'rejected' }));
  await assertFails(deleteDoc(doc(adminDb, 'idCardRequests', 'request-a')));
});

test('pending ID card requests cannot be submitted by unapproved members', async () => {
  const pendingDb = env.authenticatedContext('member-b').firestore();
  await assertFails(setDoc(doc(pendingDb, 'idCardRequests', 'pending-member'), {
    uid: 'member-b', memberName: 'Pending Member', memberNo: 'RUB-002',
    phone: '01700000002', mediaName: 'Test News', photoData: 'data:image/jpeg;base64,ZmFrZQ==', requestType: 'new',
    correctionReason: '', status: 'pending', createdAt: Timestamp.now()
  }));
});

test('homepage settings are public-readable and admin-managed only', async () => {
  const adminDb = env.authenticatedContext('active-admin').firestore();
  const memberDb = env.authenticatedContext('member-a').firestore();
  const publicDb = env.unauthenticatedContext().firestore();
  const settings = {
    aboutText: 'সংগঠনের লক্ষ্য ও উদ্দেশ্য',
    presidentName: 'সভাপতি',
    presidentPhone: '01700000000',
    presidentPhoto: 'data:image/jpeg;base64,ZmFrZQ==',
    secretaryName: 'সাধারণ সম্পাদক',
    secretaryPhone: '01800000000',
    secretaryPhoto: '',
    updatedAt: Timestamp.now(),
    updatedBy: 'active-admin'
  };
  await assertSucceeds(setDoc(doc(adminDb, 'siteSettings', 'homepage'), settings));
  await assertSucceeds(getDoc(doc(publicDb, 'siteSettings', 'homepage')));
  await assertFails(setDoc(doc(memberDb, 'siteSettings', 'homepage'), settings));
  await assertFails(setDoc(doc(adminDb, 'siteSettings', 'other'), settings));
  await assertFails(setDoc(doc(adminDb, 'siteSettings', 'homepage'), {
    ...settings, unexpectedPrivateField: 'blocked'
  }));
  const signature = {
    signaturePhoto: 'data:image/jpeg;base64,ZmFrZQ==',
    updatedAt: Timestamp.now(),
    updatedBy: 'active-admin'
  };
  await assertSucceeds(setDoc(doc(adminDb, 'siteSettings', 'idCard'), signature));
  await assertSucceeds(getDoc(doc(publicDb, 'siteSettings', 'idCard')));
  await assertFails(setDoc(doc(memberDb, 'siteSettings', 'idCard'), signature));
  await assertFails(setDoc(doc(adminDb, 'siteSettings', 'idCard'), {
    ...signature, unexpectedPrivateField: 'blocked'
  }));
});



test('notice PDF chunks are admin-uploaded, authenticated-readable, and immutable', async () => {
  const adminDb = env.authenticatedContext('active-admin').firestore();
  const memberDb = env.authenticatedContext('member-a').firestore();
  const pendingDb = env.authenticatedContext('member-b').firestore();
  const publicDb = env.unauthenticatedContext().firestore();
  const notice = {
    title: 'পরীক্ষার নোটিশ', body: '', attachmentName: 'notice.pdf',
    attachmentSize: 1024, attachmentChunks: 1,
    createdAt: Timestamp.now(), createdBy: 'active-admin'
  };
  await assertSucceeds(setDoc(doc(adminDb, 'notices', 'pdf-notice'), notice));
  const chunk = {
    noticeId: 'pdf-notice', index: 0, data: 'JVBERi0xLjQ=',
    createdAt: Timestamp.now(), createdBy: 'active-admin'
  };
  await assertSucceeds(setDoc(doc(adminDb, 'noticeFiles', 'pdf-notice_0'), chunk));
  await assertSucceeds(getDoc(doc(memberDb, 'noticeFiles', 'pdf-notice_0')));
  await assertFails(getDoc(doc(publicDb, 'noticeFiles', 'pdf-notice_0')));
  await assertFails(setDoc(doc(memberDb, 'noticeFiles', 'member-chunk'), chunk));
  await assertFails(setDoc(doc(adminDb, 'noticeFiles', 'oversized-chunk'), {
    ...chunk, data: 'x'.repeat(600001)
  }));
  await assertFails(setDoc(doc(adminDb, 'noticeFiles', 'extra-field'), {
    ...chunk, privateData: 'blocked'
  }));
  await assertFails(setDoc(doc(adminDb, 'noticeFiles', 'pdf-notice_0'), {
    ...chunk, data: 'changed'
  }));
  await assertFails(setDoc(doc(pendingDb, 'notices', 'member-notice'), {
    ...notice, createdBy: 'member-b'
  }));
});

test('member directory exposes only approved public fields to signed-in users', async () => {
  const adminDb = env.authenticatedContext('active-admin').firestore();
  const memberDb = env.authenticatedContext('member-a').firestore();
  const pendingDb = env.authenticatedContext('member-b').firestore();
  const publicDb = env.unauthenticatedContext().firestore();
  const publicRecord = {
    uid: 'member-a', fullName: 'Test Member', memberNo: 'RUB-001',
    category: 'associate', roleName: 'সাধারণ সদস্য', mediaName: 'Test News',
    active: true, updatedAt: Timestamp.now(), updatedBy: 'active-admin'
  };
  await assertSucceeds(setDoc(doc(adminDb, 'memberDirectory', 'member-a'), publicRecord));
  await assertSucceeds(setDoc(doc(adminDb, 'memberDirectory', 'member-b'), { ...publicRecord, uid: 'member-b', active: false }));
  await assertSucceeds(getDoc(doc(memberDb, 'memberDirectory', 'member-a')));
  await assertFails(getDoc(doc(publicDb, 'memberDirectory', 'member-a')));
  await assertFails(setDoc(doc(memberDb, 'memberDirectory', 'member-b'), {
    ...publicRecord, uid: 'member-b'
  }));
  await assertFails(setDoc(doc(adminDb, 'memberDirectory', 'member-a'), {
    ...publicRecord, nidNumber: '1234567890'
  }));
  await assertFails(getDoc(doc(pendingDb, 'memberDirectory', 'member-b')));
});

