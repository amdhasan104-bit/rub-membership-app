import { initializeApp, cert } from 'firebase-admin/app';
import { getFirestore, Timestamp, FieldValue } from 'firebase-admin/firestore';

const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
if (!raw) throw new Error('Firebase service-account secret is not configured.');
const serviceAccount = JSON.parse(raw);
initializeApp({ credential: cert(serviceAccount), projectId: 'reporter-s-unity-baghaichhari' });
const db = getFirestore();
const now = Timestamp.now();

const cutoff = Timestamp.fromMillis(now.toMillis() - 24 * 60 * 60 * 1000);
const expired = await db.collection('members')
  .where('deletedAt', '<=', cutoff)
  .get();

const candidates = expired.docs.filter(snapshot => {
  const data = snapshot.data();
  return data.deletedAt instanceof Timestamp &&
    data.deletedAt.toMillis() <= cutoff.toMillis();
});

let removed = 0;
for (let offset = 0; offset < candidates.length; offset += 150) {
  const group = candidates.slice(offset, offset + 150);
  const batch = db.batch();

  for (const memberDoc of group) {
    const member = memberDoc.data();
    batch.delete(memberDoc.ref);

    const directoryRef = db.collection('memberDirectory').doc(memberDoc.id);
    const directorySnap = await directoryRef.get();
    if (directorySnap.exists && directorySnap.data()?.active === false) {
      batch.delete(directoryRef);
    }

    const historyRef = db.collection('memberHistory').doc();
    batch.set(historyRef, {
      uid: memberDoc.id,
      type: 'trash_purged',
      memberName: member.fullName || '',
      oldRole: member.roleName || '',
      newRole: '',
      oldCategory: member.category || '',
      newCategory: '',
      decisionDate: new Date().toISOString().slice(0, 10),
      decisionReference: 'ট্র্যাশে পাঠানোর ২৪ ঘণ্টার পুনরুদ্ধার সময় শেষ; নির্ধারিত স্বয়ংক্রিয় পরিষ্কার কাজের মাধ্যমে স্থায়ী অপসারণ',
      changedBy: 'scheduled-trash-cleanup',
      changedAt: FieldValue.serverTimestamp()
    });
  }

  await batch.commit();
  removed += group.length;
}

console.log(`Expired trash records permanently removed: ${removed}. Payment and member-history records were preserved.`);
