import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';

import {
  getAuth,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  onAuthStateChanged,
  signOut
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';

import {
  getFirestore,
  doc,
  setDoc,
  getDoc,
  collection,
  query,
  where,
  getDocs,
  updateDoc,
  serverTimestamp
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';

// Firebase Web App Configuration
const firebaseConfig = {
  apiKey: "AIzaSyBIuvS3nvNcjdeh2dTMOTsSJbH6KZ5qOmE",
  authDomain: "reporter-s-unity-baghaichhari.firebaseapp.com",
  projectId: "reporter-s-unity-baghaichhari",
  storageBucket: "reporter-s-unity-baghaichhari.firebasestorage.app",
  messagingSenderId: "443366391033",
  appId: "1:443366391033:web:0146977c5aad478e323628",
  measurementId: "G-ZFQC050TK0"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

const $ = id => document.getElementById(id);

const authBox = $('auth');
const dash = $('dashboard');
const notice = $('notice');

function message(t, err = false) {
  notice.textContent = t;
  notice.hidden = false;
  notice.className = 'notice' + (err ? ' error' : '');
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function clearMessage() {
  notice.hidden = true;
}

// Login and registration tabs
$('loginTab').onclick = () => {
  $('loginTab').classList.add('active');
  $('registerTab').classList.remove('active');
  $('loginForm').hidden = false;
  $('registerForm').hidden = true;
  clearMessage();
};

$('registerTab').onclick = () => {
  $('registerTab').classList.add('active');
  $('loginTab').classList.remove('active');
  $('loginForm').hidden = true;
  $('registerForm').hidden = false;
  clearMessage();
};

// Login
$('loginForm').addEventListener('submit', async e => {
  e.preventDefault();

  try {
    await signInWithEmailAndPassword(
      auth,
      $('loginEmail').value.trim(),
      $('loginPassword').value
    );
  } catch (err) {
    message(errorText(err), true);
  }
});

// Word count
function countWords(v) {
  return v.trim() ? v.trim().split(/\s+/).length : 0;
}

$('motivation').addEventListener('input', () => {
  $('wordCount').textContent =
    countWords($('motivation').value).toLocaleString('bn-BD');
});

// Member registration
$('registerForm').addEventListener('submit', async e => {
  e.preventDefault();

  const email = $('email').value.trim();
  const pass = $('regPassword').value;
  const motivation = $('motivation').value.trim();

  if (pass.length < 6) {
    return message('পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।', true);
  }

  if (countWords(motivation) > 500) {
    return message('ব্যাখ্যাটি সর্বোচ্চ ৫০০ শব্দের মধ্যে রাখুন।', true);
  }

  if (countWords(motivation) < 1) {
    return message('সদস্য হওয়ার কারণ লিখুন।', true);
  }

  try {
    if (!$('docsReady').checked) {
      throw new Error('কাগজপত্র সরাসরি জমা দেওয়ার সম্মতি দিন।');
    }

    const cred = await createUserWithEmailAndPassword(
      auth,
      email,
      pass
    );

    message('আবেদন জমা হচ্ছে, অনুগ্রহ করে অপেক্ষা করুন।');

    await setDoc(doc(db, 'members', cred.user.uid), {
      uid: cred.user.uid,
      fullName: $('fullName').value.trim(),
      guardianName: $('guardianName').value.trim(),
      phone: $('phone').value.trim(),
      email: email,
      presentAddress: $('presentAddress').value.trim(),
      permanentAddress: $('permanentAddress').value.trim(),
      designation: $('designation').value,
      workplace: $('workplace').value.trim(),
      birthDate: $('birthDate').value,
      mediaName: $('mediaName').value.trim(),
      mediaDesignation: $('mediaDesignation').value.trim(),
      previousOrgStatus: $('previousOrgStatus').value,
      previousOrgDetails: $('previousOrgDetails').value.trim(),
      motivation: motivation,

      documents: {
        submissionMethod: 'in_person',
        verified: false
      },

      reference: {
        name: $('refName').value.trim(),
        designation: $('refDesignation').value.trim(),
        address: $('refAddress').value.trim(),
        phone: $('refPhone').value.trim()
      },

      role: 'member',
      status: 'pending',
      memberNo: null,
      createdAt: serverTimestamp(),
      membershipYear: new Date().getFullYear()
    });

    message(
      'আপনার অনলাইন আবেদন জমা হয়েছে। প্রয়োজনীয় কাগজপত্র সরাসরি জমা দিয়ে যাচাই সম্পন্ন করুন।'
    );

  } catch (err) {
    message(errorText(err), true);
  }
});

// Logout
$('logout').onclick = () => signOut(auth);

// Error messages
function errorText(e) {
  const map = {
    'auth/email-already-in-use': 'এই ইমেইল দিয়ে আগে অ্যাকাউন্ট খোলা হয়েছে।',
    'auth/invalid-email': 'ইমেইল ঠিকানা সঠিক নয়।',
    'auth/weak-password': 'আরও শক্তিশালী পাসওয়ার্ড দিন।',
    'auth/invalid-credential': 'ইমেইল অথবা পাসওয়ার্ড সঠিক নয়।',
    'permission-denied': 'ডেটাবেজ অনুমতি/Rules পরীক্ষা প্রয়োজন।'
  };

  return map[e.code] || ('সমস্যা হয়েছে: ' + e.message);
}

// Admin verification
async function isAdmin(uid) {
  const s = await getDoc(doc(db, 'admins', uid));
  return s.exists() && s.data().active === true;
}

// Safe HTML text
function safe(v = '') {
  return String(v).replace(/[&<>"']/g, c => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[c]));
}

// User dashboard
async function renderUser(user) {
  authBox.hidden = true;
  dash.hidden = false;

  const snap = await getDoc(doc(db, 'members', user.uid));

  if (!snap.exists()) {
    $('welcome').textContent = 'স্বাগতম';
    $('memberState').textContent =
      'আপনার সদস্য প্রোফাইল পাওয়া যায়নি।';
    return;
  }

  const m = snap.data();

  $('welcome').textContent = 'স্বাগতম, ' + m.fullName;

  $('memberState').innerHTML =
    `<span class="status">${
      m.status === 'approved'
        ? 'অনুমোদিত'
        : m.status === 'rejected'
          ? 'অননুমোদিত'
          : 'অনুমোদনের অপেক্ষায়'
    }</span>`;

  $('profile').innerHTML = `
    <div class="profilebox">
      <b>সদস্য তথ্য</b>
      <p>নাম: ${safe(m.fullName)}</p>
      <p>মোবাইল: ${safe(m.phone)}</p>
      <p>ইমেইল: ${safe(m.email)}</p>
      <p>জন্ম তারিখ: ${safe(m.birthDate || 'তথ্য দেওয়া হয়নি')}</p>
      <p>গণমাধ্যম: ${safe(m.mediaName || 'তথ্য দেওয়া হয়নি')}</p>
      <p>গণমাধ্যমে পদবি: ${safe(m.mediaDesignation || 'উল্লেখ নেই')}</p>
      <p>পূর্বের সংগঠন: ${
        safe(m.previousOrgStatus === 'yes'
          ? (m.previousOrgDetails || 'বিস্তারিত দেওয়া হয়নি')
          : 'না')
      }</p>
      <p>সদস্য নম্বর: ${safe(m.memberNo || 'অনুমোদনের পর দেওয়া হবে')}</p>
      <p>ঠিকানা: ${safe(m.presentAddress)}</p>
    </div>
  `;

  if (await isAdmin(user.uid)) {
    $('adminArea').hidden = false;
    await renderPending();
  }
}

// Pending member applications
async function renderPending() {
  const q = query(
    collection(db, 'members'),
    where('status', '==', 'pending')
  );

  const rows = await getDocs(q);

  $('pendingList').innerHTML = '';

  if (rows.empty) {
    $('pendingList').innerHTML =
      '<p class="empty">নতুন কোনো আবেদন নেই।</p>';
    return;
  }

  rows.forEach(s => {
    const m = s.data();
    const el = document.createElement('div');

    el.className = 'pending';

    el.innerHTML = `
      <b>${safe(m.fullName)}</b>
      <p>মোবাইল: ${safe(m.phone)} · ${safe(m.email)}</p>
      <p>জন্ম তারিখ: ${safe(m.birthDate || 'তথ্য দেওয়া হয়নি')} · গণমাধ্যম: ${safe(m.mediaName || 'তথ্য দেওয়া হয়নি')}</p>
      <p>গণমাধ্যমে পদবি: ${safe(m.mediaDesignation || 'উল্লেখ নেই')}</p>
      <p>পূর্বের সংগঠন: ${
        safe(m.previousOrgStatus === 'yes'
          ? (m.previousOrgDetails || 'বিস্তারিত দেওয়া হয়নি')
          : 'না')
      }</p>
      <p>ঠিকানা: ${safe(m.presentAddress)}</p>
      <p>সদস্য হওয়ার কারণ: ${safe(m.motivation || 'দেওয়া হয়নি')}</p>
      <p>রেফারেন্স: ${safe(m.reference?.name || '')} · ${safe(m.reference?.designation || '')} · ${safe(m.reference?.phone || '')}</p>
      <p>কাগজপত্র: আবেদনকারী সরাসরি জমা দেবেন; যাচাই বাকি।</p>
      <button class="primary" data-approve="${s.id}">অনুমোদন</button>
      <button class="secondary" data-reject="${s.id}">প্রত্যাখ্যান</button>
    `;

    $('pendingList').append(el);
  });

  document.querySelectorAll('[data-approve]').forEach(b => {
    b.onclick = () => approve(b.dataset.approve);
  });

  document.querySelectorAll('[data-reject]').forEach(b => {
    b.onclick = () => reject(b.dataset.reject);
  });
}

// Approve application
async function approve(uid) {
  try {
    const q = query(
      collection(db, 'members'),
      where('status', '==', 'approved')
    );

    const approved = await getDocs(q);
    const n = approved.size + 1;

    await updateDoc(doc(db, 'members', uid), {
      status: 'approved',
      memberNo: 'RUB-' + String(n).padStart(3, '0'),
      approvedAt: serverTimestamp(),
      membershipStart: `${new Date().getFullYear()}-01-01`,
      membershipEnd: `${new Date().getFullYear()}-12-31`
    });

    message('সদস্য আবেদন অনুমোদিত হয়েছে।');
    await renderPending();

  } catch (e) {
    message(errorText(e), true);
  }
}

// Reject application
async function reject(uid) {
  try {
    await updateDoc(doc(db, 'members', uid), {
      status: 'rejected',
      rejectedAt: serverTimestamp()
    });

    message('আবেদন প্রত্যাখ্যান করা হয়েছে।');
    await renderPending();

  } catch (e) {
    message(errorText(e), true);
  }
}

// Authentication state
onAuthStateChanged(auth, user => {
  if (user) {
    renderUser(user).catch(e => message(errorText(e), true));
  } else {
    authBox.hidden = false;
    dash.hidden = true;
  }
});

// Service worker
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}
