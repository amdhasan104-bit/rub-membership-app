
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';

import {
  getAuth,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  onAuthStateChanged,
  signOut,
  validatePassword
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';

import {
  getFirestore,
  doc,
  setDoc,
  getDoc,
  collection,
  getDocs,
  query,
  where,
  updateDoc,
  addDoc,
  writeBatch,
  serverTimestamp,
  orderBy
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';


// Firebase configuration
const firebaseConfig = {
  apiKey: "AIzaSyBIuvS3nvNcjdeh2dTMOTsSJbH6KZ5qOmE",
  authDomain: "reporter-s-unity-baghaichhari.firebaseapp.com",
  projectId: "reporter-s-unity-baghaichhari",
  storageBucket: "reporter-s-unity-baghaichhari.firebasestorage.app",
  messagingSenderId: "443366391033",
  appId: "1:443366391033:web:0146977c5aad478e323628",
  measurementId: "G-ZFQC050TK0"
};

const PRESIDENT_UID = 'x9FUnF9an0PxXM6TjSbJrWnad8w2';

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const $ = id => document.getElementById(id);

let currentMember = null;
let currentIsAdmin = false;
let allMembers = [];
let trashedMembers = [];
let allPayments = [];
let allPositions = [];
let selectedMemberId = null;
let committeeMembers = [];
let committeeContacts = {};

const categories = {
  lifetime: 'আজীবন সদস্য',
  permanent: 'স্থায়ী সদস্য',
  associate: 'সহযোগী সদস্য'
};

const defaultPositions = [
  'সভাপতি',
  'সাধারণ সম্পাদক',
  'সাংগঠনিক সম্পাদক',
  'অর্থ সম্পাদক',
  'দফতর সম্পাদক',
  'কার্যনির্বাহী সদস্য'
];

let savedCacheCleanupTimer = null;

function scheduleSavedDataCacheCleanup() {
  if (savedCacheCleanupTimer) clearTimeout(savedCacheCleanupTimer);
  savedCacheCleanupTimer = setTimeout(() => {
    savedCacheCleanupTimer = null;
    if (navigator.serviceWorker?.controller) {
      navigator.serviceWorker.controller.postMessage({ type: 'CLEAR_SAVED_DATA_CACHE' });
    }
  }, 5000);
}

function message(t, err = false) {
  const n = $('notice');
  n.textContent = t;
  n.hidden = false;
  n.className = 'notice' + (err ? ' error' : ' success');
  if (!err) scheduleSavedDataCacheCleanup();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function clearMessage() {
  $('notice').hidden = true;
}

function errorText(e) {
  const map = {
    'auth/email-already-in-use': 'এই ইমেইল দিয়ে আগে অ্যাকাউন্ট খোলা হয়েছে।',
    'auth/invalid-email': 'ইমেইল ঠিকানা সঠিক নয়।',
    'auth/weak-password': 'পাসওয়ার্ডের দৈর্ঘ্য বা নিরাপত্তার শর্ত পূরণ হয়নি।',
    'auth/invalid-credential': 'ইমেইল অথবা পাসওয়ার্ড সঠিক নয়।',
    'permission-denied': 'Firestore Rules অনুমতি দেয়নি। Rules আপডেট করতে হবে।',
    'auth/network-request-failed': 'ইন্টারনেট সংযোগ পরীক্ষা করুন।'
  };
  return map[e.code] || ('সমস্যা হয়েছে: ' + (e.message || 'অজানা সমস্যা'));
}

function setupPasswordVisibility() {
  ['loginPassword', 'accountPassword', 'accountConfirmPassword'].forEach(id => {
    const input = $(id);
    if (!input || input.dataset.visibilityReady) return;
    input.dataset.visibilityReady = 'true';
    const wrapper = document.createElement('div');
    wrapper.className = 'password-field';
    input.parentNode.insertBefore(wrapper, input);
    wrapper.appendChild(input);
    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'password-toggle';
    toggle.textContent = 'দেখুন';
    toggle.setAttribute('aria-label', 'পাসওয়ার্ড দেখুন');
    toggle.setAttribute('aria-pressed', 'false');
    toggle.addEventListener('click', () => {
      const showing = input.type === 'password';
      input.type = showing ? 'text' : 'password';
      toggle.textContent = showing ? 'লুকান' : 'দেখুন';
      toggle.setAttribute('aria-label', showing ? 'পাসওয়ার্ড লুকান' : 'পাসওয়ার্ড দেখুন');
      toggle.setAttribute('aria-pressed', String(showing));
    });
    wrapper.appendChild(toggle);
  });
}

function safe(v = '') {
  return String(v ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;',
    '"': '&quot;', "'": '&#39;'
  }[c]));
}

function money(v) {
  return Number(v || 0).toLocaleString('bn-BD') + ' টাকা';
}

function today() {
  return new Date().toISOString().slice(0, 10);
}

function currentMonth() {
  return new Date().getMonth() + 1;
}

function currentYear() {
  return new Date().getFullYear();
}

function monthName(n) {
  return [
    '', 'জানুয়ারি', 'ফেব্রুয়ারি', 'মার্চ', 'এপ্রিল',
    'মে', 'জুন', 'জুলাই', 'আগস্ট', 'সেপ্টেম্বর',
    'অক্টোবর', 'নভেম্বর', 'ডিসেম্বর'
  ][Number(n)] || '';
}

function categoryName(v) {
  return categories[v] || v || 'নির্ধারিত নয়';
}

function organizationalRoleName(v) {
  const role = String(v || '').trim();
  return !role || role === 'সাধারণ সদস্য' ? 'পদ নির্ধারিত হয়নি' : role;
}

function dateValue(v) {
  if (!v) return 'উল্লেখ নেই';
  if (v.toDate) return v.toDate().toLocaleDateString('bn-BD');
  return safe(v);
}

function countWords(v) {
  return v.trim() ? v.trim().split(/\s+/).length : 0;
}


function printOfficeSection() {
  return '<section class="print-office"><h3>অফিস ব্যবহারের জন্য</h3>' +
    '<div class="print-office-grid"><div>আবেদন/নবায়ন ফি প্রাপ্ত: __________________ টাকা</div>' +
    '<div>সাধারণ সভার তারিখ: __________________</div>' +
    '<div>কার্যনির্বাহী কমিটির সিদ্ধান্ত: অনুমোদিত / অননুমোদিত / স্থগিত</div>' +
    '<div>কমিটির পর্যালোচনা: __________________________________________</div>' +
    '<div>মন্তব্য: ____________________________________________________</div>' +
    '<div class="print-signatures"><span>সাধারণ সম্পাদকের স্বাক্ষর: ______________</span><span>সভাপতির স্বাক্ষর: ______________</span></div></div></section>';
}

function prepareTwoPagePrint(sourceForm, kind) {
  const target = $('printDocument');
  if (!sourceForm || !target) return;
  const clone = sourceForm.cloneNode(true);
  clone.removeAttribute('id');
  clone.hidden = false;
  const sourceControls = sourceForm.querySelectorAll('input,textarea,select');
  const clonedControls = clone.querySelectorAll('input,textarea,select');
  sourceControls.forEach((control, index) => {
    const copy = clonedControls[index];
    if (!copy) return;
    if (control.tagName === 'TEXTAREA') {
      const flowingText = document.createElement('div');
      flowingText.className = 'paper-text-content';
      flowingText.textContent = control.value;
      flowingText.setAttribute('aria-label', control.getAttribute('aria-label') || 'লিখিত বিবরণ');
      copy.replaceWith(flowingText);
    } else if (control.tagName === 'SELECT') {
      Array.from(copy.options).forEach((option, optionIndex) => {
        option.selected = control.options[optionIndex]?.selected || false;
      });
    } else {
      copy.setAttribute('value', control.value);
      if (control.checked) copy.setAttribute('checked', 'checked');
      else copy.removeAttribute('checked');
    }
  });
  clone.querySelectorAll('button,.registration-form-actions,.renewal-form-actions,.paper-heading').forEach(node => node.remove());
  clone.querySelectorAll('input[type="password"]').forEach(node => node.closest('label')?.remove());
  const children = Array.from(clone.children);
  const pageOne = document.createElement('section');
  const pageTwo = document.createElement('section');
  pageOne.className = 'print-page';
  pageTwo.className = 'print-page';
  const makeHeading = (continued) => {
    const heading = document.createElement('div');
    heading.className = 'print-page-heading';
    heading.innerHTML = '<h2>রিপোর্টার্স ইউনিটি, বাঘাইছড়ি</h2><p>বাঘাইছড়ি, রাঙামাটি পার্বত্য জেলা</p><h3>' +
      (kind === 'registration' ? 'নতুন সদস্যপদ আবেদন ফরম' : 'সদস্যপদ নবায়ন ফরম') +
      (continued ? ' — ২য় পৃষ্ঠা' : '') + '</h3>';
    return heading;
  };
  pageOne.appendChild(makeHeading(false));
  pageTwo.appendChild(makeHeading(true));

  if (kind === 'registration') {
    const termsIndex = children.findIndex(node => node.classList?.contains('formsection') && node.querySelector('ol'));
    const terms = termsIndex >= 0 ? children[termsIndex] : null;
    children.slice(0, termsIndex >= 0 ? termsIndex : children.length).forEach(node => pageOne.appendChild(node));
    if (terms) {
      const firstTerms = terms.cloneNode(true);
      const firstList = firstTerms.querySelector('ol');
      Array.from(firstList?.children || []).slice(1).forEach(node => node.remove());
      pageOne.appendChild(firstTerms);
      const remainingTerms = terms.cloneNode(true);
      const remainingList = remainingTerms.querySelector('ol');
      if (remainingList) {
        Array.from(remainingList.children).slice(0, 1).forEach(node => node.remove());
        const title = remainingTerms.querySelector('h3');
        if (title) title.textContent = '৪. সদস্যপদের শর্তাবলি (অব্যাহত)';
      }
      pageTwo.appendChild(remainingTerms);
      children.slice(termsIndex + 1).forEach(node => pageTwo.appendChild(node));
    }
  } else {
    const feeIndex = children.findIndex(node => node.tagName === 'H4' && node.textContent.trim().startsWith('৬.'));
    const splitIndex = feeIndex >= 0 ? feeIndex : Math.ceil(children.length / 2);
    children.slice(0, splitIndex).forEach(node => pageOne.appendChild(node));
    children.slice(splitIndex).forEach(node => pageTwo.appendChild(node));
  }
  pageTwo.insertAdjacentHTML('beforeend', printOfficeSection());
  pageOne.insertAdjacentHTML('beforeend', '<div class="print-page-number">পৃষ্ঠা ১ / ২</div>');
  pageTwo.insertAdjacentHTML('beforeend', '<div class="print-page-number">পৃষ্ঠা ২ / ২</div>');
  target.replaceChildren(pageOne, pageTwo);
  window.print();
}

setupPasswordVisibility();

// Login and account-creation tabs
$('loginTab').onclick = () => {
  $('loginTab').classList.add('active');
  $('registerTab').classList.remove('active');
  $('loginForm').hidden = false;
  $('createAccountForm').hidden = true;
  clearMessage();
};

$('registerTab').onclick = () => {
  $('registerTab').classList.add('active');
  $('loginTab').classList.remove('active');
  $('loginForm').hidden = true;
  $('createAccountForm').hidden = false;
  clearMessage();
};

$('printRegistrationForm').addEventListener('click', () => prepareTwoPagePrint($('registerForm'), 'registration'));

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

// Founder designation is required only when the applicant selects yes.
$('isFounder').addEventListener('change', () => {
  const selected = $('isFounder').value === 'yes';
  $('foundingPositionField').hidden = !selected;
  $('foundingPosition').required = selected;
  if (!selected) $('foundingPosition').value = '';
});

// Word count
$('motivation').addEventListener('input', () => {
  $('wordCount').textContent =
    countWords($('motivation').value).toLocaleString('bn-BD');
});

// Create an immediately usable login account; membership approval is separate.
$('createAccountForm').addEventListener('submit', async e => {
  e.preventDefault();
  const name = $('accountName').value.trim();
  const gender = $('accountGender').value;
  const email = $('accountEmail').value.trim();
  const phone = $('accountPhone').value.trim();
  const pass = $('accountPassword').value;
  const confirmPass = $('accountConfirmPassword').value;
  if (pass !== confirmPass) return message('দুইবার দেওয়া পাসওয়ার্ড মিলছে না।', true);
  if (pass.length < 12 || pass.length > 128) return message('পাসওয়ার্ড ১২ থেকে ১২৮ অক্ষরের মধ্যে হতে হবে।', true);
  if (!/[A-Z]/.test(pass) || !/[a-z]/.test(pass) || !/[0-9]/.test(pass) || !/[\^$*.[\]{}()?"!@#%&/\\,><':;|_~`-]/.test(pass)) {
    return message('পাসওয়ার্ডে বড় হাতের অক্ষর, ছোট হাতের অক্ষর, সংখ্যা ও বিশেষ চিহ্ন থাকতে হবে।', true);
  }
  let passwordStatus;
  try { passwordStatus = await validatePassword(auth, pass); }
  catch { return message('পাসওয়ার্ড যাচাই করা যায়নি। ইন্টারনেট সংযোগ পরীক্ষা করুন।', true); }
  if (!passwordStatus.isValid) return message('পাসওয়ার্ড Firebase নিরাপত্তা নীতিমালা পূরণ করেনি।', true);
  try {
    message('অ্যাকাউন্ট তৈরি হচ্ছে, অপেক্ষা করুন।');
    const cred = await createUserWithEmailAndPassword(auth, email, pass);
    await setDoc(doc(db, 'accounts', cred.user.uid), {
      uid: cred.user.uid, fullName: name, gender, email, phone, createdAt: serverTimestamp()
    });
    $('createAccountForm').reset();
    await renderUser(cred.user);
    message('অ্যাকাউন্ট তৈরি হয়েছে। এখন সদস্যপদের আবেদন ফরম পূরণ করুন।');
  } catch (err) {
    message(errorText(err), true);
  }
});

// Submit the full membership application using the already-created account.
$('registerForm').addEventListener('submit', async e => {
  e.preventDefault();
  const user = auth.currentUser;
  if (!user) return message('আবেদন জমা দিতে আগে লগইন করুন।', true);
  const email = user.email || '';
  const motivation = $('motivation').value.trim();
  if (countWords(motivation) < 1 || countWords(motivation) > 500) return message('সদস্য হওয়ার কারণ ১ থেকে ৫০০ শব্দের মধ্যে লিখুন।', true);
  if (!$('docsReady').checked) return message('কাগজপত্র জমা দেওয়ার সম্মতি দিন।', true);
  if (!$('category').value) return message('সদস্য ক্যাটাগরি নির্বাচন করুন।', true);
  const isFounder = $('isFounder').value;
  const foundingPosition = $('foundingPosition').value;
  if (!['yes', 'no'].includes(isFounder)) return message('প্রতিষ্ঠাতা সদস্য কিনা নির্বাচন করুন।', true);
  if (isFounder === 'yes' && !foundingPosition) return message('প্রতিষ্ঠাকালীন পদবি নির্বাচন করুন।', true);
  try {
    message('সদস্যপদের আবেদন জমা হচ্ছে, অপেক্ষা করুন।');
    const accountSnap = await getDoc(doc(db, 'accounts', user.uid));
    if (!accountSnap.exists()) throw new Error('অ্যাকাউন্টের তথ্য পাওয়া যায়নি। আবার লগইন করুন।');
    const account = accountSnap.data();
    await setDoc(doc(db, 'members', user.uid), {
      uid: user.uid,
      fullName: account.fullName,
      gender: account.gender,
      englishName: $('englishName').value.trim(),
      motherName: $('motherName').value.trim(),
      nidNumber: $('nidNumber').value.trim(),
      profession: $('profession').value.trim(),
      experienceYears: Number($('experienceYears').value || 0),
      applicantSignature: $('applicantSignature').value.trim(),
      applicantSignName: $('applicantSignName').value.trim(),
      applicationDate: $('applicationDate').value,
      guardianName: $('guardianName').value.trim(),
      phone: account.phone,
      email: account.email,
      presentAddress: $('presentAddress').value.trim(),
      permanentAddress: $('permanentAddress').value.trim(),
      birthDate: $('birthDate').value,
      mediaName: $('mediaName').value.trim(),
      mediaDesignation: $('mediaDesignation').value.trim(),
      workplace: $('workplace').value.trim(),
      previousOrgStatus: $('previousOrgStatus').value,
      previousOrgDetails: $('previousOrgDetails').value.trim(),
      isFounder: isFounder === 'yes',
      foundingPosition: isFounder === 'yes' ? foundingPosition : '',
      motivation,
      appliedCategory: $('category').value,
      category: null, role: 'member', roleName: '', monthlyDues: null,
      documents: { submissionMethod: 'in_person', verified: false, nidCopy: $('docNid').checked, photo: $('docPhoto').checked, pressProof: $('docPress').checked, recommendingMember: $('docReference').checked },
      reference: { name: $('refName').value.trim(), designation: $('refDesignation').value.trim(), address: $('refAddress').value.trim(), phone: $('refPhone').value.trim(), signature: $('refSignature').value.trim() },
      status: 'pending', memberNo: null, proposedMemberNo: $('proposedMemberNo').value.trim().toUpperCase(), createdAt: serverTimestamp(), membershipYear: currentYear()
    });
    $('pendingApplicationPanel').hidden = true;
    $('applicationStatusPanel').hidden = false;
    $('registerForm').reset();
    $('wordCount').textContent = '০';
    message('সদস্যপদের আবেদন জমা হয়েছে। অ্যাডমিন অনুমোদনের অপেক্ষায় থাকুন।');
    await renderUser(user);
  } catch (err) {
    message(errorText(err), true);
  }
});

// Member renewal form based on the supplied two-page paper form.
function renderRenewalForm(m) {
  const host = $('renewalFormArea');
  if (!host) return;
  host.innerHTML = [
    '<form id="memberRenewalForm" class="paper-form">',
    '<div class="paper-heading"><h2>রিপোর্টার্স ইউনিটি, বাঘাইছড়ি</h2><p>ঠিকানা: বাঘাইছড়ি, রাঙামাটি পার্বত্য জেলা।</p><h3><u>সদস্যপদ নবায়ন ফরম</u></h3><p>(গঠনতন্ত্রের ধারা ৪.১৪ অনুযায়ী)</p></div>',
    '<p>নবায়ন সাল: <select id="renewalYear" required><option value="">সাল নির্বাচন করুন</option>' + Array.from({ length: 6 }, (_, index) => currentYear() + 1 + index).map(year => '<option value="' + year + '"' + (year === currentYear() + 1 ? ' selected' : '') + '>' + year + '</option>').join('') + '</select> ইং। ফরম নং: <b>' + safe(m.memberNo || '') + '</b>। আবেদনকারীর তারিখ: <input id="renewDate" type="date" value="' + today() + '" required></p>',
    '<p class="hint">নির্বাচিত নবায়ন সালের আগের বছরের ১ ডিসেম্বর থেকে ৩০ ডিসেম্বরের মধ্যে নবায়নের আবেদন করা যাবে। (ধারা ৪.১৪.১)</p>',
    '<h4>১. সদস্যের ধরন (যে-কোনো একটিতে টিক দিন)</h4>',
    '<label><input type="radio" name="renewCategory" value="permanent" ' + (m.category==='permanent'?'checked':'') + '> স্থায়ী সদস্য</label>',
    '<label><input type="radio" name="renewCategory" value="associate" ' + (m.category==='associate'?'checked':'') + '> সহযোগী সদস্য</label>',
    '<label><input type="radio" name="renewCategory" value="lifetime" ' + (m.category==='lifetime'?'checked':'') + '> আজীবন সদস্য</label>',
    '<h4>২. ব্যক্তিগত তথ্য</h4><div class="grid">',
    '<label>সদস্যের নাম<input value="' + safe(m.fullName) + '" disabled></label>',
    '<label>পিতার নাম<input value="' + safe(m.guardianName || '') + '" disabled></label>',
    '<label>মাতার নাম<input value="' + safe(m.motherName || '') + '" disabled></label>',
    '<label>সদস্য নম্বর<input value="' + safe(m.memberNo || '') + '" disabled></label>',
    '<label>বর্তমান ঠিকানা<textarea id="renewPresentAddress">' + safe(m.presentAddress || '') + '</textarea></label>',
    '<label>স্থায়ী ঠিকানা<textarea id="renewPermanentAddress">' + safe(m.permanentAddress || '') + '</textarea></label>',
    '<label>জাতীয় পরিচয়পত্র (এনআইডি) নম্বর<input id="renewNid" value="' + safe(m.nidNumber || '') + '"></label></div>',
    '<h4>৩. পেশাগত তথ্য (হালনাগাদ)</h4><div class="grid">',
    '<label>বর্তমান পেশা<input id="renewProfession" value="' + safe(m.profession || m.workplace || '') + '"></label>',
    '<label>কর্মরত প্রতিষ্ঠান/পত্রিকা/চ্যানেল<input id="renewMedia" value="' + safe(m.mediaName || '') + '"></label>',
    '<label>পদবি<input id="renewDesignation" value="' + safe(m.mediaDesignation || '') + '"></label>',
    '<label>পূর্বের তথ্য থেকে পরিবর্তন থাকলে উল্লেখ করুন<textarea id="renewChanges"></textarea></label></div>',
    '<h4>৪. যোগাযোগের তথ্য (হালনাগাদ)</h4><div class="grid">',
    '<label>মোবাইল নম্বর<input id="renewPhone" value="' + safe(m.phone || '') + '" required></label>',
    '<label>হোয়াটসঅ্যাপ নম্বর (ঐচ্ছিক)<input id="renewWhatsapp"></label>',
    '<label>ইমেইল (ঐচ্ছিক)<input id="renewEmail" type="email" value="' + safe(m.email || '') + '"></label>',
    '<label>ফেসবুক/অন্যান্য আইডি (ঐচ্ছিক)<input id="renewSocial"></label></div>',
    '<h4>৫. ফি সংক্রান্ত তথ্য</h4><div class="grid">',
    '<label>নবায়ন বাবদ বার্ষিক/মাসিক ফি (সংগঠন নির্ধারিত)<input id="renewFee" type="number" min="0" max="1000000" value="0"></label>',
    '<label>পূর্বের বকেয়া (যদি থাকে)<input id="renewArrears" type="number" min="0" max="1000000" value="0"></label>',
    '<label>মোট জমা<input id="renewTotal" type="number" min="0" max="1000000" value="0"></label>',
    '<label>জমার মাধ্যম<select id="renewMethod"><option value="cash">নগদ</option><option value="mobile">বিকাশ/নগদ</option><option value="bank">ব্যাংক</option></select></label>',
    '<label>রশিদ/ট্রানজেকশন নম্বর<input id="renewReceipt" maxlength="100"></label></div>',
    '<h4>৬. অনুপস্থিত সদস্যের জন্য</h4><p>নবায়নের সময় সরাসরি উপস্থিত থাকতে না পারলে ডিজিটাল (মেসেজ/ইমেইল) বা লিখিত আবেদনের মাধ্যমে এই ফরম জমা দেওয়া যাবে। (ধারা ৪.১৪.৩)</p>',
    '<label>উপস্থিত থাকতে না পারার কারণ<textarea id="renewAbsenceReason"></textarea></label>',
    '<h4>৭. শপথ ও অঙ্গীকারনামা</h4><p>আমি অঙ্গীকার করছি যে—</p><ol>',
    '<li>আমি রিপোর্টার্স ইউনিটি, বাঘাইছড়ি-এর নীতি ও গঠনতন্ত্র মেনে চলব।</li>',
    '<li>এই ফরমে প্রদত্ত সকল তথ্য আমার জানামতে সত্য ও সঠিক। কোনো তথ্য মিথ্যা প্রমাণিত হলে গঠনতন্ত্র অনুযায়ী কার্যনির্বাহী কমিটি ব্যবস্থা নিতে পারবে।</li>',
    '<li>পূর্ববর্তী বছর/মাসের ফি বা বকেয়া থাকলে তা পরিশোধ করেছি বা করব।</li>',
    '<li>সংগঠন ও সমাজের প্রতি নৈতিক দায়িত্ববোধ বজায় রাখব।</li>',
    '<li>আমার প্রদত্ত ব্যক্তিগত তথ্য (এনআইডি নম্বরসহ) শুধুমাত্র সংগঠনের সদস্য তালিকা ও যোগাযোগের কাজে ব্যবহারের জন্য আমি সম্মতি দিচ্ছি।</li>',
    '<li>আমি অবগত আছি যে, শুধু ফরম জমা বা ফি প্রদান করলেই নবায়ন নিশ্চিত হয় না; কার্যনির্বাহী কমিটির যাচাই-বাছাই ও সাধারণ সভার সুপারিশ/অনুমোদন সাপেক্ষে নবায়ন কার্যকর হবে।</li></ol>',
    '<div class="grid"><label>আবেদনকারীর স্বাক্ষর<input id="renewSignature" required></label><label>নাম<input value="' + safe(m.fullName) + '" disabled></label></div>',
    '<p class="hint">শূন্যতা বা নৈতিক স্খলনের অভিযোগ রয়েছে এমন সদস্যের নবায়ন কার্যনির্বাহী কমিটির পর্যালোচনা সাপেক্ষে অনুমোদিত হবে। (ধারা ৪.১৪.৫)</p>',
    '<div class="renewal-form-actions"><button class="secondary" type="button" id="printRenewalForm">ফরম প্রিন্ট / PDF</button><button class="primary" type="submit">নবায়ন আবেদন জমা দিন</button></div></form>'
  ].join('');
  $('printRenewalForm').addEventListener('click', () => prepareTwoPagePrint($('memberRenewalForm'), 'renewal'));
  $('memberRenewalForm').addEventListener('submit', async e => {
    e.preventDefault();
    const category = document.querySelector('input[name="renewCategory"]:checked')?.value;
    if (!category) return message('সদস্যের ধরন নির্বাচন করুন।', true);
    const renewalYear = Number($('renewalYear').value);
    if (!Number.isInteger(renewalYear) || renewalYear < currentYear() + 1 || renewalYear > currentYear() + 6) return message('ড্রপডাউন থেকে সঠিক নবায়ন সাল নির্বাচন করুন।', true);
    const amount = id => Number($(id).value || 0);
    const fee = amount('renewFee'), arrears = amount('renewArrears'), total = amount('renewTotal');
    if ([fee, arrears, total].some(n => !Number.isFinite(n) || n < 0 || n > 1000000)) return message('ফি ও জমার অঙ্ক সঠিকভাবে লিখুন।', true);
    try {
      await addDoc(collection(db, 'renewalApplications'), {
        uid: auth.currentUser.uid, memberNo: m.memberNo || '', fullName: m.fullName || '',
        category, presentAddress: $('renewPresentAddress').value.trim(), permanentAddress: $('renewPermanentAddress').value.trim(),
        nidNumber: $('renewNid').value.trim(), profession: $('renewProfession').value.trim(), mediaName: $('renewMedia').value.trim(),
        mediaDesignation: $('renewDesignation').value.trim(), changes: $('renewChanges').value.trim(), phone: $('renewPhone').value.trim(),
        whatsapp: $('renewWhatsapp').value.trim(), email: $('renewEmail').value.trim(), social: $('renewSocial').value.trim(),
        fee, arrears, total, paymentMethod: $('renewMethod').value, receiptNo: $('renewReceipt').value.trim(),
        absenceReason: $('renewAbsenceReason').value.trim(), signature: $('renewSignature').value.trim(),
        applicationDate: $('renewDate').value, status: 'pending', renewalYear, createdAt: serverTimestamp()
      });
      message('নবায়ন আবেদন জমা হয়েছে। অনুমোদন না হওয়া পর্যন্ত বর্তমান সদস্যপদের তথ্য অপরিবর্তিত থাকবে।');
      renderRenewalForm(m);
    } catch (err) { message(errorText(err), true); }
  });
}

async function renderRenewalApplications() {
  const host = $('renewalApplications');
  if (!host) return;
  try {
    const snap = await getDocs(collection(db, 'renewalApplications'));
    const rows = snap.docs.map(d => ({id:d.id, ...d.data()})).sort((a,b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
    host.innerHTML = rows.length ? rows.map(r => [
      '<div class="pending"><b>' + safe(r.fullName) + ' — ' + safe(r.memberNo) + '</b>',
      '<p>নবায়ন সাল: ' + safe(r.renewalYear) + ' · প্রস্তাবিত ধরন: ' + safe(categoryName(r.category)) + '</p>',
      '<p>মোবাইল: ' + safe(r.phone) + ' · ইমেইল: ' + safe(r.email) + '</p>',
      '<p>ফি: ' + money(r.fee) + ' · বকেয়া: ' + money(r.arrears) + ' · ফরমে উল্লিখিত জমা: ' + money(r.total) + '</p>',
      '<p>রশিদ/লেনদেন: ' + safe(r.receiptNo || 'উল্লেখ নেই') + '</p><p>অবস্থা: ' + safe(r.status) + '</p>',
      '<h4>অফিস ব্যবহারের জন্য</h4>',
      '<div class="grid">',
      '<label>অফিসে প্রাপ্ত ফি (টাকা)<input type="number" min="0" max="1000000" data-office-field="feeReceived" data-office-id="' + safe(r.id) + '" value="' + safe(r.officeFeeReceived ?? '') + '"></label>',
      '<label>সাধারণ সভার তারিখ<input type="date" data-office-field="meetingDate" data-office-id="' + safe(r.id) + '" value="' + safe(r.generalMeetingDate || '') + '"></label>',
      '<label>নবায়নের সিদ্ধান্ত<select data-office-field="decision" data-office-id="' + safe(r.id) + '"><option value="pending" ' + ((r.officeDecision || 'pending') === 'pending' ? 'selected' : '') + '>সিদ্ধান্ত অপেক্ষমাণ</option><option value="renewed" ' + (r.officeDecision === 'renewed' ? 'selected' : '') + '>নবায়ন অনুমোদিত</option><option value="not_renewed" ' + (r.officeDecision === 'not_renewed' ? 'selected' : '') + '>নবায়ন হয়নি</option><option value="cancelled" ' + (r.officeDecision === 'cancelled' ? 'selected' : '') + '>বাতিল</option></select></label>',
      '<label>কার্যনির্বাহী কমিটির পর্যালোচনা<textarea data-office-field="committeeReview" data-office-id="' + safe(r.id) + '" rows="2">' + safe(r.committeeReview || '') + '</textarea></label>',
      '<label>মন্তব্য<textarea data-office-field="remarks" data-office-id="' + safe(r.id) + '" rows="2">' + safe(r.officeRemarks || '') + '</textarea></label>',
      '<label>সাধারণ সম্পাদকের স্বাক্ষর<input data-office-field="secretarySignature" data-office-id="' + safe(r.id) + '" value="' + safe(r.secretarySignature || '') + '"></label>',
      '<label>সভাপতির স্বাক্ষর<input data-office-field="presidentSignature" data-office-id="' + safe(r.id) + '" value="' + safe(r.presidentSignature || '') + '"></label>',
      '</div><button class="secondary" type="button" data-renew-office-save="' + safe(r.id) + '">অফিসের সিদ্ধান্ত সংরক্ষণ</button>',
      r.status === 'pending' ? '<button class="primary" type="button" data-renew-review="' + safe(r.id) + '">যাচাই সম্পন্ন</button><button class="secondary" type="button" data-renew-reject="' + safe(r.id) + '">প্রত্যাখ্যান</button>' : '',
      '</div>'
    ].join('')).join('') : '<p class="empty">কোনো নবায়ন আবেদন নেই।</p>';
    host.querySelectorAll('[data-renew-review]').forEach(b => b.onclick = () => reviewRenewal(b.dataset.renewReview, 'reviewed'));
    host.querySelectorAll('[data-renew-reject]').forEach(b => b.onclick = () => reviewRenewal(b.dataset.renewReject, 'rejected'));
    host.querySelectorAll('[data-renew-office-save]').forEach(b => b.onclick = () => saveRenewalOfficeReview(b.dataset.renewOfficeSave));
  } catch (e) { host.textContent = 'নবায়ন আবেদন লোড করা যায়নি: ' + errorText(e); }
}

async function saveRenewalOfficeReview(id) {
  const field = name => document.querySelector('[data-office-id="' + id + '"][data-office-field="' + name + '"]');
  const feeReceived = Number(field('feeReceived')?.value || 0);
  const meetingDate = field('meetingDate')?.value || '';
  const decision = field('decision')?.value || 'pending';
  const committeeReview = field('committeeReview')?.value.trim() || '';
  const remarks = field('remarks')?.value.trim() || '';
  const secretarySignature = field('secretarySignature')?.value.trim() || '';
  const presidentSignature = field('presidentSignature')?.value.trim() || '';
  if (!Number.isFinite(feeReceived) || feeReceived < 0 || feeReceived > 1000000) {
    return message('অফিসে প্রাপ্ত ফি ০ থেকে ১০,০০,০০০ টাকার মধ্যে লিখুন।', true);
  }
  if (!['pending', 'renewed', 'not_renewed', 'cancelled'].includes(decision)) {
    return message('সঠিক নবায়ন সিদ্ধান্ত নির্বাচন করুন।', true);
  }
  if ([committeeReview, remarks].some(v => v.length > 1000) ||
      [secretarySignature, presidentSignature].some(v => v.length > 120)) {
    return message('মন্তব্য সর্বোচ্চ ১০০০ এবং স্বাক্ষরের নাম সর্বোচ্চ ১২০ অক্ষর হতে পারবে।', true);
  }
  try {
    await updateDoc(doc(db, 'renewalApplications', id), {
      officeFeeReceived: feeReceived,
      generalMeetingDate: meetingDate,
      officeDecision: decision,
      committeeReview,
      officeRemarks: remarks,
      secretarySignature,
      presidentSignature,
      officeReviewedAt: serverTimestamp(),
      officeReviewedBy: auth.currentUser.uid
    });
    message('নবায়ন ফরমের অফিস-ব্যবহারের তথ্য সংরক্ষণ হয়েছে।');
    await renderRenewalApplications();
  await renderAdminMemberLetters();
  } catch (e) {
    message(errorText(e), true);
  }
}

async function reviewRenewal(id, status) {
  if (!confirm(status === 'reviewed' ? 'এই আবেদন যাচাই সম্পন্ন হিসেবে চিহ্নিত করবেন?' : 'এই নবায়ন আবেদন প্রত্যাখ্যান করবেন?')) return;
  try {
    await updateDoc(doc(db, 'renewalApplications', id), { status, reviewedAt: serverTimestamp(), reviewedBy: auth.currentUser.uid });
    message('নবায়ন আবেদনের অবস্থা হালনাগাদ হয়েছে।');
    await renderRenewalApplications();
  } catch (e) { message(errorText(e), true); }
}

// Admin verification
async function isAdmin(uid) {
  if (uid === PRESIDENT_UID) return true;
  const snap = await getDoc(doc(db, 'admins', uid));
  return snap.exists() && snap.data().active === true;
}

// Logout
$('logout').onclick = async () => {
  try {
    await signOut(auth);
    currentMember = null;
    currentIsAdmin = false;
    clearMessage();
  } catch (e) {
    message(errorText(e), true);
  }
};

// Common member status labels
function statusName(status) {
  return ({
    approved: 'অনুমোদিত',
    pending: 'অনুমোদনের অপেক্ষায়',
    rejected: 'প্রত্যাখ্যাত',
    cancelled: 'বাতিল'
  })[status] || status || 'অজানা';
}

// Dashboard
async function renderUser(user) {
  $('auth').hidden = true;
  $('dashboard').hidden = false;
  $('adminArea').hidden = true;
  $('memberArea').hidden = true;
  $('pendingApplicationPanel').hidden = true;
  $('applicationStatusPanel').hidden = true;
  currentMember = null;

  currentIsAdmin = await isAdmin(user.uid);
  $('adminPortalNav').hidden = !currentIsAdmin;
  $('memberPortalNav').hidden = true;

  if (currentIsAdmin) {
    $('welcome').textContent = 'স্বাগতম, অ্যাডমিন';
    $('memberState').textContent = 'প্রশাসনিক ড্যাশবোর্ড';
    $('adminArea').hidden = false;
    await renderAdmin();
    applyPortalPageFromUrl();
    return;
  }

  const snap = await getDoc(doc(db, 'members', user.uid));
  if (!snap.exists()) {
    const accountSnap = await getDoc(doc(db, 'accounts', user.uid));
    if (!accountSnap.exists()) {
      $('welcome').textContent = 'অ্যাকাউন্টের তথ্য পাওয়া যায়নি';
      $('memberState').textContent = 'আবার লগইন করুন অথবা প্রশাসকের সঙ্গে যোগাযোগ করুন।';
      return;
    }
    const account = accountSnap.data();
    $('welcome').textContent = 'স্বাগতম, ' + (account.fullName || '');
    $('memberState').textContent = 'আপনার সদস্যপদের আবেদন এখনো জমা হয়নি।';
    $('pendingApplicationPanel').hidden = false;
    $('fullName').value = account.fullName || '';
    $('gender').value = account.gender || '';
    $('email').value = account.email || user.email || '';
    $('phone').value = account.phone || '';
    $('fullName').readOnly = true;
    $('gender').disabled = true;
    $('email').readOnly = true;
    $('phone').readOnly = true;
    applyPortalPageFromUrl();
    return;
  }

  if (snap.data().deletedAt) {
    $('welcome').textContent = 'অ্যাকাউন্টটি সাময়িকভাবে নিষ্ক্রিয়';
    $('memberState').textContent = 'আপনার সদস্য তথ্য ট্র্যাশে আছে। পুনরুদ্ধারের জন্য প্রশাসকের সঙ্গে যোগাযোগ করুন।';
    return;
  }

  currentMember = { id: snap.id, ...snap.data() };
  const m = currentMember;
  $('welcome').textContent = 'স্বাগতম, ' + (m.fullName || '');
  $('memberState').innerHTML = `<span class="status">${safe(statusName(m.status))}</span>`;
  if (m.status === 'rejected') {
    $('memberState').textContent = 'আপনার আগের আবেদনটি প্রত্যাখ্যাত হয়েছে। একই অ্যাকাউন্টে লগইন করে সংশোধিত আবেদন আবার জমা দিতে পারবেন।';
    $('pendingApplicationPanel').hidden = false;
    $('applicationStatusPanel').hidden = true;
    const accountSnap = await getDoc(doc(db, 'accounts', user.uid));
    if (accountSnap.exists()) {
      const account = accountSnap.data();
      $('fullName').value = account.fullName || m.fullName || '';
      $('gender').value = account.gender || m.gender || '';
      $('email').value = account.email || user.email || '';
      $('phone').value = account.phone || m.phone || '';
      $('fullName').readOnly = true;
      $('gender').disabled = true;
      $('email').readOnly = true;
      $('phone').readOnly = true;
    }
    applyPortalPageFromUrl();
    return;
  }
  if (m.status !== 'approved') {
    $('applicationStatusPanel').hidden = false;
    $('memberArea').hidden = true;
    return;
  }
  $('memberArea').hidden = false;
  $('memberPortalNav').hidden = false;
  await renderMember(m);
  applyPortalPageFromUrl();
}

// Member dashboard
async function renderMemberDirectory() {
  const host = $('memberDirectory');
  try {
    const snap = await getDocs(query(collection(db, 'memberDirectory'), where('active', '==', true)));
    const rows = snap.docs.map(d => d.data()).sort((x,y) => String(x.fullName || '').localeCompare(String(y.fullName || ''), 'bn'));
    const groups = ['lifetime','permanent','associate'];
    host.innerHTML = rows.length ? groups.map(category => {
      const members = rows.filter(m => m.category === category);
      return members.length ? '<div class="formsection"><h4>' + categoryName(category) + ' (' + members.length.toLocaleString('bn-BD') + ')</h4>' +
        members.map(m => '<div class="profilebox"><b>' + safe(m.fullName) + '</b><p>সদস্য নম্বর: ' + safe(m.memberNo) + '</p>' +
          '<p>সাংগঠনিক পদ: ' + safe(organizationalRoleName(m.roleName)) + '</p>' +
          (m.mediaName ? '<p>গণমাধ্যম: ' + safe(m.mediaName) + '</p>' : '') + '</div>').join('') + '</div>' : '';
    }).join('') : '<p class="empty">এখনো কোনো অনুমোদিত সদস্য প্রকাশ করা হয়নি।</p>';
  } catch (error) { host.textContent = 'সদস্য তালিকা লোড করা যায়নি। ' + errorText(error); }
}

async function syncMemberDirectory() {
  const records = [...allMembers, ...trashedMembers];
  for (let offset = 0; offset < records.length; offset += 400) {
    const batch = writeBatch(db);
    records.slice(offset, offset + 400).forEach(m => {
      batch.set(doc(db, 'memberDirectory', m.id), {
        uid: m.id, fullName: m.fullName || '', memberNo: m.memberNo || '',
        category: m.category || '', roleName: m.roleName || '',
        mediaName: m.mediaName || '', active: m.status === 'approved' && !m.deletedAt,
        updatedAt: serverTimestamp(), updatedBy: auth.currentUser.uid
      });
    });
    await batch.commit();
  }
}
async function renderMember(m) {
  $('profile').innerHTML = `
    <div class="profilebox">
      <b>ব্যক্তিগত তথ্য</b>
      <p>নাম: ${safe(m.fullName)}</p>
      <p>পিতা/স্বামীর নাম: ${safe(m.guardianName)}</p>
      <p>মোবাইল: ${safe(m.phone)}</p>
      <p>ইমেইল: ${safe(m.email)}</p>
      <p>জন্ম তারিখ: ${safe(m.birthDate)}</p>
      <p>গণমাধ্যম: ${safe(m.mediaName)}</p>
      <p>গণমাধ্যমে পদবি: ${safe(m.mediaDesignation)}</p>
      <p>সাংগঠনিক পদ: ${safe(organizationalRoleName(m.roleName))}</p>
      <p>সদস্য ক্যাটাগরি: ${safe(categoryName(m.category))}</p>
      <p>সদস্য নম্বর: ${safe(m.memberNo)}</p>
      <p>বর্তমান ঠিকানা: ${safe(m.presentAddress)}</p>
    </div>
  `;

  await renderMemberDirectory();
  await renderIdCard(m);
  renderRenewalForm(m);
  renderMemberLetters(m);
  await renderMemberPayments(m);
  await renderMemberNotices();
  await renderMemberLetterSubmissions();
}

async function compressIdCardPhoto(file) {
  const source = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('ছবিটি পড়া যায়নি।'));
    reader.readAsDataURL(file);
  });
  const image = await new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('ছবিটি খোলা যায়নি।'));
    img.src = source;
  });
  const canvas = document.createElement('canvas');
  const maxWidth = 420, maxHeight = 560;
  const scale = Math.min(maxWidth / image.width, maxHeight / image.height, 1);
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  const context = canvas.getContext('2d');
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  for (const quality of [0.76, 0.66, 0.56, 0.46, 0.36]) {
    const compressed = canvas.toDataURL('image/jpeg', quality);
    if (compressed.length <= 780000) return compressed;
  }
  throw new Error('ছবিটি ছোট করা যায়নি। আরও ছোট ছবি নির্বাচন করুন।');
}

async function renderIdCard(m) {
  const host = $('myIdCard');
  host.innerHTML = '<p class="empty">আইডি কার্ডের তথ্য লোড হচ্ছে...</p>';
  try {
    const requestQuery = query(collection(db, 'idCardRequests'), where('uid', '==', m.uid));
    const snapshot = await getDocs(requestQuery);
    const requests = snapshot.docs.map(d => ({ id: d.id, ...d.data() }))
      .sort((x, y) => (y.createdAt?.seconds || 0) - (x.createdAt?.seconds || 0));
    const approved = requests.find(r => r.status === 'approved');
    const pending = requests.find(r => r.status === 'pending');
    const cardSettingsSnap = await getDoc(doc(db, 'siteSettings', 'idCard'));
    const cardSettings = cardSettingsSnap.exists() ? cardSettingsSnap.data() : {};
    const statusText = r => r.status === 'approved' ? 'অনুমোদিত' : r.status === 'rejected' ? 'প্রত্যাখ্যাত' : 'পর্যালোচনাধীন';
    host.innerHTML = `
      ${approved ? `
        <div id="printCard" class="id-card">
          <div class="id-card-header">
            <img class="id-card-logo" src="assets/rub-logo-transparent.webp" alt="রিপোর্টার্স ইউনিটি, বাঘাইছড়ির লোগো">
            <div class="id-card-heading">
              <h3>রিপোর্টার্স ইউনিটি, বাঘাইছড়ি</h3>
              <p class="id-card-label">পরিচয় পত্র</p>
            </div>
          </div>
          ${approved.photoData ? '<img class="id-card-photo" src="' + safe(approved.photoData) + '" alt="সদস্যের ছবি">' : '<div class="id-card-photo-placeholder">সদস্যের ছবি</div>'}
          <div class="id-card-member-name">${safe(approved.memberName)}</div>
          <div class="id-card-details">
            <p><b>সদস্য নম্বর</b><span>:</span><span>${safe(approved.memberNo)}</span></p>
            <p><b>মোবাইল</b><span>:</span><span>${safe(approved.phone)}</span></p>
            <p><b>জাতীয় পরিচয়পত্র</b><span>:</span><span>${safe(approved.nidNumber || 'উল্লেখ নেই')}</span></p>
            <p><b>গণমাধ্যম</b><span>:</span><span>${safe(approved.mediaName)}</span></p>
            <p><b>ইস্যুর তারিখ</b><span>:</span><span>${safe(approved.issueDate)}</span></p>
            <p><b>মেয়াদ</b><span>:</span><span>${safe(approved.expiryDate)}</span></p>
          </div>
          <div class="id-card-sign">
            ${cardSettings.signaturePhoto ? '<img class="id-card-signature-image" src="' + safe(cardSettings.signaturePhoto) + '" alt="সভাপতি/সম্পাদকের স্বাক্ষর">' : ''}
            <span>সভাপতি / সাধারণ সম্পাদকের স্বাক্ষর</span>
          </div>
        </div>
        <button class="primary" id="printMemberCard" type="button">আইডি কার্ড প্রিন্ট / PDF</button>
      ` : '<p class="empty">এখনো অনুমোদিত আইডি কার্ড ইস্যু হয়নি।</p>'}
      ${requests.length ? '<div class="profilebox"><b>আবেদনের অবস্থা</b>' + requests.map(r => '<p>' + (r.requestType === 'correction' ? 'সংশোধন আবেদন' : 'নতুন কার্ড আবেদন') + ': ' + statusText(r) + '</p>').join('') + '</div>' : ''}
      ${pending ? '<p class="hint">আপনার একটি আবেদন পর্যালোচনাধীন। সিদ্ধান্ত না হওয়া পর্যন্ত নতুন আবেদন করা যাবে না।</p>' : `
        <form id="idCardRequestForm" class="formsection">
          <h4>${approved ? 'আইডি কার্ড সংশোধনের আবেদন' : 'নতুন আইডি কার্ডের আবেদন'}</h4>
          <label>নাম <input value="${safe(m.fullName)}" disabled></label>
          <label>সদস্য নম্বর <input value="${safe(m.memberNo)}" disabled></label>
          <label>মোবাইল <input value="${safe(m.phone)}" disabled></label>
          <label>জাতীয় পরিচয়পত্র নম্বর <input value="${safe(m.nidNumber || '')}" disabled></label>
          <label>গণমাধ্যম <input value="${safe(m.mediaName || '')}" disabled></label>
          <label>নিজের পাসপোর্ট সাইজ ছবি *
            <input id="idCardPhotoFile" type="file" accept="image/jpeg,image/png,image/webp" required>
          </label>
          <small class="hint">JPG, PNG বা WEBP ছবি দিন। সর্বোচ্চ ২ MB; আপলোডের আগে স্বয়ংক্রিয়ভাবে সংকুচিত হবে।</small>
          <div id="idCardPhotoPreview" class="id-card-photo-preview" hidden></div>
          ${approved ? '<label>কী সংশোধন প্রয়োজন? <textarea id="idCardCorrectionReason" rows="3" maxlength="500" required></textarea></label>' : ''}
          <button class="primary" type="submit">ছবিসহ আবেদন জমা দিন</button>
        </form>
      `}
    `;
    const printButton = $('printMemberCard');
    if (printButton) printButton.onclick = () => {
      const card = $('printCard');
      if (!card) return;
      const originalParent = card.parentNode;
      const originalNext = card.nextSibling;
      document.body.appendChild(card);
      const restoreCard = () => {
        if (originalParent) originalParent.insertBefore(card, originalNext && originalNext.parentNode === originalParent ? originalNext : null);
        window.removeEventListener('afterprint', restoreCard);
      };
      window.addEventListener('afterprint', restoreCard, { once: true });
      window.print();
      setTimeout(restoreCard, 2000);
    };
    const photoInput = $('idCardPhotoFile');
    if (photoInput) photoInput.onchange = () => {
      const file = photoInput.files?.[0];
      const preview = $('idCardPhotoPreview');
      if (!file || !preview) return;
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 2 * 1024 * 1024) {
        photoInput.value = '';
        preview.hidden = true;
        return message('JPG, PNG বা WEBP ছবি দিন; ফাইল ২ MB-এর বেশি হতে পারবে না।', true);
      }
      const reader = new FileReader();
      reader.onload = () => {
        preview.innerHTML = '<img class="id-card-photo" src="' + safe(reader.result) + '" alt="আপলোডের আগে ছবির প্রিভিউ">';
        preview.hidden = false;
      };
      reader.readAsDataURL(file);
    };
    const form = $('idCardRequestForm');
    if (form) form.onsubmit = async event => {
      event.preventDefault();
      const file = $('idCardPhotoFile')?.files?.[0];
      if (!file) return message('আইডি কার্ডের জন্য নিজের ছবি নির্বাচন করুন।', true);
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 2 * 1024 * 1024) {
        return message('JPG, PNG বা WEBP ছবি দিন; ফাইল ২ MB-এর বেশি হতে পারবে না।', true);
      }
      try {
        const photoData = await compressIdCardPhoto(file);
        const requestRef = doc(collection(db, 'idCardRequests'));
        message('ছবি সংকুচিত করে আবেদন জমা হচ্ছে...');
        await setDoc(requestRef, {
          uid: m.uid, memberName: m.fullName, memberNo: m.memberNo,
          phone: m.phone, nidNumber: m.nidNumber || '',
          mediaName: m.mediaName || '', photoData,
          requestType: approved ? 'correction' : 'new',
          correctionReason: approved ? $('idCardCorrectionReason').value.trim() : '',
          status: 'pending', createdAt: serverTimestamp()
        });
        message('ছবিসহ আইডি কার্ডের আবেদন জমা হয়েছে। প্রশাসকের অনুমোদনের অপেক্ষা করুন।');
        await renderIdCard(m);
      } catch (error) { message(errorText(error), true); }
    };
  } catch (error) {
    host.textContent = 'আইডি কার্ডের তথ্য লোড করা যায়নি। ' + errorText(error);
  }
}

// Load payments for a member
async function getPayments(uid) {
  const q = query(collection(db, 'payments'), where('uid', '==', uid));
  const snap = await getDocs(q);
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}

function duesFromPayments(m, payments) {
  const monthly = Number(
    m.monthlyDues !== null && m.monthlyDues !== undefined
      ? m.monthlyDues
      : (allPositions.find(p => p.roleName === m.roleName)?.monthlyAmount || 0)
  );

  const start = m.membershipStart || today().slice(0, 7) + '-01';
  const startDate = new Date(start);
  const now = new Date();

  let months = 0;
  if (startDate <= now) {
    months = (now.getFullYear() - startDate.getFullYear()) * 12
      + now.getMonth() - startDate.getMonth() + 1;
  }

  const expected = months * monthly;
  const paid = payments.reduce((sum, p) => sum + Number(p.amount || 0), 0);

  return {
    monthly,
    months,
    expected,
    paid,
    due: Math.max(0, expected - paid)
  };
}

async function renderMemberPayments(m) {
  try {
    const payments = await getPayments(m.uid);
    const d = duesFromPayments(m, payments);

    $('myFeeSummary').innerHTML = `
      <div class="profilebox">
        <p>মাসিক চাঁদা: <b>${money(d.monthly)}</b></p>
        <p>হিসাবের মাস: ${d.months.toLocaleString('bn-BD')}</p>
        <p>মোট ধার্য: ${money(d.expected)}</p>
        <p>মোট জমা: ${money(d.paid)}</p>
        <p>বর্তমান বকেয়া: <b>${money(d.due)}</b></p>
      </div>
    `;

    $('myPaymentHistory').innerHTML = payments.length
      ? payments.sort((a, b) => (b.year * 100 + b.month) - (a.year * 100 + a.month))
        .map(p => `
          <div class="profilebox">
            ${safe(monthName(p.month))} ${safe(p.year)}
            — <b>${money(p.amount)}</b>
            <p>জমার তারিখ: ${safe(p.paymentDate || '')}</p>
            <p>রসিদ নম্বর: ${safe(p.receiptNo || 'নেই')}</p>
            <button type="button" class="secondary" data-print-payment="${safe(p.id)}">রসিদ প্রিন্ট / PDF</button>
          </div>
        `).join('')
      : '<p class="empty">এখনো কোনো টাকা জমা দেখানো হয়নি।</p>';
    $('myPaymentHistory').querySelectorAll('[data-print-payment]').forEach(button => {
      const payment = payments.find(p => p.id === button.dataset.printPayment);
      button.onclick = () => payment && printPaymentReceipt(payment);
    });

  } catch (e) {
    $('myFeeSummary').textContent = errorText(e);
    $('myPaymentHistory').textContent = 'হিসাব লোড করা যায়নি।';
  }
}

async function renderMemberNotices() {
  try {
    const snap = await getDocs(collection(db, 'notices'));
    const items = snap.docs.map(d => ({ id: d.id, ...d.data() }))
      .sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));

    $('myNotices').innerHTML = items.length
      ? items.map((n, index) => `
        <div class="profilebox">
          <b>${safe(n.title)}</b>
          <p>${safe(n.body)}</p>
          <small>${safe(dateValue(n.createdAt))}</small>
          <button type="button" class="secondary" data-print-notice="${index}">নোটিশ প্রিন্ট / PDF</button>
        </div>
      `).join('')
      : '<p class="empty">কোনো নোটিশ নেই।</p>';
    $('myNotices').querySelectorAll('[data-print-notice]').forEach((button, index) => {
      const item = items[index];
      button.onclick = () => item && printNotice(item.title, item.body, dateValue(item.createdAt));
    });
  } catch (e) {
    $('myNotices').textContent = 'নোটিশ লোড করা যায়নি। Rules আপডেট প্রয়োজন হতে পারে।';
  }
}


function fitPaperTextarea(textarea) {
  if (!textarea || textarea.dataset.autoFlowBound === '1') return;
  textarea.dataset.autoFlowBound = '1';
  const resize = () => {
    textarea.style.height = 'auto';
    textarea.style.height = Math.max(textarea.id === 'letterClosing' ? 40 : 88, textarea.scrollHeight) + 'px';
  };
  textarea.addEventListener('input', resize);
  resize();
}
function bindPaperAutoFlow(form) {
  if (!form) return;
  form.querySelectorAll('textarea').forEach(fitPaperTextarea);
}
function openPaperPreview(formId) {
  const source = $(formId);
  if (!source) return;
  const clone = source.cloneNode(true);
  clone.removeAttribute('id');
  clone.querySelectorAll('button,.paper-form-actions').forEach(node => node.remove());
  const sourceControls = source.querySelectorAll('input,textarea,select');
  const previewControls = clone.querySelectorAll('input,textarea,select');
  sourceControls.forEach((control, index) => {
    const copy = previewControls[index];
    if (!copy) return;
    if (control.tagName === 'TEXTAREA') {
      const flowingText = document.createElement('div');
      flowingText.className = 'paper-text-content';
      flowingText.textContent = control.value;
      flowingText.setAttribute('aria-label', control.getAttribute('aria-label') || 'লিখিত বিবরণ');
      copy.replaceWith(flowingText);
    } else if (control.tagName === 'SELECT') {
      Array.from(copy.options).forEach((option, i) => { option.selected = !!control.options[i]?.selected; });
    } else {
      copy.setAttribute('value', control.value);
      if (control.type === 'checkbox' || control.type === 'radio') {
        if (control.checked) copy.setAttribute('checked', 'checked');
        else copy.removeAttribute('checked');
      }
    }
    copy.removeAttribute('required');
  });
  const modal = document.createElement('div');
  modal.className = 'paper-preview-modal';
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-modal', 'true');
  modal.setAttribute('aria-label', 'ফরম প্রিভিউ');
  const title = formId === 'noticeReplyForm' ? 'নোটিশের জবাব — প্রিভিউ' : 'আবেদন — প্রিভিউ';
  modal.innerHTML = '<div class="paper-preview-toolbar"><strong>' + title + '</strong><div><button type="button" class="secondary" data-preview-print>প্রিন্ট / PDF</button><button type="button" class="secondary" data-preview-close>বন্ধ করুন</button></div></div><div class="paper-preview-sheet"></div>';
  modal.querySelector('.paper-preview-sheet').appendChild(clone);
  document.body.appendChild(modal);
  modal.querySelector('[data-preview-close]').onclick = () => modal.remove();
  modal.addEventListener('click', event => { if (event.target === modal) modal.remove(); });
  modal.querySelector('[data-preview-print]').onclick = () => window.print();
  document.addEventListener('keydown', function closePreview(event) {
    if (event.key === 'Escape' && document.body.contains(modal)) {
      modal.remove();
      document.removeEventListener('keydown', closePreview);
    }
  });
}
document.addEventListener('click', event => {
  const trigger = event.target.closest('[data-paper-preview]');
  if (trigger) openPaperPreview(trigger.dataset.paperPreview);
});

function renderMemberLetters(m) {
  const host = $('memberLettersArea');
  if (!host) return;
  host.innerHTML = `
    <div class="formsection paper-form" id="memberLetterFormSection">
      <h3>আবেদন</h3>
      <form id="memberLetterForm" class="rub-paper-form">
        <div class="rub-pad-letterhead" aria-label="রিপোর্টার্স ইউনিটি, বাঘাইছড়ির প্যাডের হেডার">
  <img class="rub-pad-logo" src="assets/rub-logo-transparent.webp" alt="রিপোর্টার্স ইউনিটি, বাঘাইছড়ির লোগো">
  <div class="rub-pad-heading">
    <p class="rub-bismillah">بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ</p>
    <h1>রিপোর্টার্স ইউনিটি, বাঘাইছড়ি</h1>
    <h2>REPORTER'S UNITY, BAGHAICHARI (RUB)</h2>
    <p class="rub-pad-slogan">( অগ্রগামী সাংবাদিকদের সংগঠন )</p>
    <p class="rub-pad-address">বাঘাইছড়ি, রাঙামাটি পার্বত্য জেলা। প্রতিষ্ঠাকাল: ২০২৬</p>
  </div>
</div>
<div class="rub-pad-rule" aria-hidden="true"></div>
        <div class="paper-inline-row paper-reference-date-row"><div class="paper-reference-cell"><label for="letterReference">সূত্র:</label><input id="letterReference" maxlength="120"></div><div class="paper-date-cell"><label for="letterReferenceDate">তারিখ:</label><input id="letterReferenceDate" type="date" value="${today()}"></div></div>
        <div class="paper-inline-row paper-application-date-row"><label for="letterDate">তারিখ</label><input id="letterDate" type="date" value="${today()}" required></div>
        <p>বরাবর,<br>সভাপতি/সম্পাদক,<br>রিপোর্টার্স ইউনিটি, বাঘাইছড়ি<br>বাঘাইছড়ি, রাঙামাটি পার্বত্য জেলা।</p>
        <div class="paper-inline-row paper-subject-row"><label for="letterSubject">বিষয়</label><input id="letterSubject" required></div><p>জনাব,</p>
        <textarea id="letterBody" rows="1" required aria-label="আবেদন লিখুন"></textarea>
        <div class="paper-inline-row paper-closing-row"><label for="letterClosing">অতএব,</label><textarea id="letterClosing" rows="1" aria-label="সমাপনী বক্তব্য লিখুন"></textarea></div>
        <p>বিনীত নিবেদক</p>
        <p>নাম: <b>${safe(m.fullName || '')}</b><br>পদবি: <b>${safe(organizationalRoleName(m.roleName))}</b><br>সদস্য নম্বর: <b>${safe(m.memberNo || '')}</b></p>
        <div class="paper-form-actions"><button class="secondary" type="button" data-paper-preview="memberLetterForm">প্রিভিউ দেখুন</button><button class="primary" type="submit">আবেদন জমা দিন</button></div>
      </form>
    </div>
    <div class="formsection paper-form" id="noticeReplyFormSection">
      <h3>নোটিশের জবাব</h3>
      <form id="noticeReplyForm" class="showcause-paper rub-paper-form">
        <div class="rub-pad-letterhead" aria-label="রিপোর্টার্স ইউনিটি, বাঘাইছড়ির প্যাডের হেডার">
  <img class="rub-pad-logo" src="assets/rub-logo-transparent.webp" alt="রিপোর্টার্স ইউনিটি, বাঘাইছড়ির লোগো">
  <div class="rub-pad-heading">
    <p class="rub-bismillah">بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ</p>
    <h1>রিপোর্টার্স ইউনিটি, বাঘাইছড়ি</h1>
    <h2>REPORTER'S UNITY, BAGHAICHARI (RUB)</h2>
    <p class="rub-pad-slogan">( অগ্রগামী সাংবাদিকদের সংগঠন )</p>
    <p class="rub-pad-address">বাঘাইছড়ি, রাঙামাটি পার্বত্য জেলা। প্রতিষ্ঠাকাল: ২০২৬</p>
  </div>
</div>
<div class="rub-pad-rule" aria-hidden="true"></div>
        <div class="paper-inline-row paper-reference-date-row"><div class="paper-reference-cell"><label for="replyReference">সূত্র:</label><input id="replyReference" maxlength="120"></div><div class="paper-date-cell"><label for="replyTopDate">তারিখ:</label><input id="replyTopDate" type="date" value="${today()}" required></div></div>
        <p style="line-height:1.5;margin:10px 0 22px">বরাবর,<br>সভাপতি/সম্পাদক<br>রিপোর্টার্স ইউনিটি, বাঘাইছড়ি<br>বাঘাইছড়ি, রাঙামাটি।</p>
        <p style="margin:18px 0">মাধ্যম: যথাযথ কর্তৃপক্ষ।</p>
        <p style="display:flex;align-items:center;flex-wrap:wrap;gap:5px;line-height:1.8">
          <b>বিষয়:</b> স্মারক নং- <input id="showCauseMemo" maxlength="120" aria-label="নোটিশের স্মারক নম্বর" style="width:220px;max-width:30%">
          , তারিখ- <input id="showCauseDate" type="date" aria-label="নোটিশের তারিখ" style="width:190px;max-width:28%">
          এর কারণ দর্শানোর জবাব প্রসঙ্গে।
        </p>
        <p style="margin:18px 0 8px">জনাব,</p>
        <textarea id="replyBody" rows="1" required aria-label="কারণ দর্শানোর নোটিশের জবাব" placeholder="এখানে কারণ দর্শানোর নোটিশের জবাব লিখুন" style="display:block;width:100%;border:7px solid #111;border-radius:0;padding:14px;box-sizing:border-box;font:inherit;resize:vertical"></textarea>
        <p style="margin:22px 0 18px;line-height:1.7">অতএব, মহোদয় সমীপে আমার বিনীত আবেদন আমার উক্ত অনাকাঙ্ক্ষিত ভুলের জন্য ক্ষমা করতে আপনার একান্ত মর্জি হয়।</p>
        <p style="margin:14px 0">বিনীত নিবেদক</p>
        <label style="display:flex;align-items:center;gap:10px;margin:8px 0"> <span>নাম</span><input id="replyMemberName" value="${safe(m.fullName || '')}" readonly style="max-width:400px;flex:1"></label>
        <label style="display:flex;align-items:center;gap:10px;margin:8px 0"><span>পদবি</span><input id="replyMemberRole" value="${safe(organizationalRoleName(m.roleName))}" readonly style="max-width:400px;flex:1"></label>
        <div class="paper-form-actions"><button class="secondary" type="button" data-paper-preview="noticeReplyForm">প্রিভিউ দেখুন</button><button class="primary" type="submit">নোটিশের জবাব জমা দিন</button></div>
      </form>
    </div>`;
  bindPaperAutoFlow($('memberLetterForm'));
  bindPaperAutoFlow($('noticeReplyForm'));
  $('memberLetterForm').addEventListener('submit', async e => {
    e.preventDefault();
    try {
      await addDoc(collection(db, 'applicationLetters'), {
        uid:m.uid, memberNo:m.memberNo || '', fullName:m.fullName || '', roleName:m.roleName || '',
        reference:$('letterReference').value.trim(), referenceDate:$('letterReferenceDate').value, applicationDate:$('letterDate').value, subject:$('letterSubject').value.trim(),
        body:$('letterBody').value.trim(), closing:$('letterClosing').value.trim(),
        status:'pending', createdAt:serverTimestamp()
      });
      message('আপনার আবেদন জমা হয়েছে।'); $('memberLetterForm').reset(); $('letterDate').value=today();
    } catch(error) { message(errorText(error), true); }
  });
  $('noticeReplyForm').addEventListener('submit', async e => {
    e.preventDefault();
    const subject='স্মারক নং- '+$('showCauseMemo').value.trim()+', তারিখ- '+$('showCauseDate').value+' এর কারণ দর্শানোর জবাব প্রসঙ্গে।';
    const body=$('replyBody').value.trim();
    if(!body) return message('জবাবের বিবরণ লিখুন।',true);
    try {
      await addDoc(collection(db,'noticeReplies'), {
        uid:m.uid, memberNo:m.memberNo || '', fullName:m.fullName || '', roleName:m.roleName || '',
        reference:$('replyReference').value.trim(), referenceDate:$('replyTopDate').value,
        replyDate:$('replyTopDate').value, showCauseMemo:$('showCauseMemo').value.trim(),
        showCauseDate:$('showCauseDate').value, subject, body, status:'pending', createdAt:serverTimestamp()
      });
      message('কারণ দর্শানোর নোটিশের জবাব জমা হয়েছে。');
      $('noticeReplyForm').reset(); $('replyTopDate').value=today(); $('replyMemberName').value=m.fullName || ''; $('replyMemberRole').value=organizationalRoleName(m.roleName);
    } catch(error) { message(errorText(error),true); }
  });
}
async function renderMemberLetterSubmissions() {
  const host=$('memberLetterHistory'); if(!host || !currentMember) return;
  try {
    const [a,b]=await Promise.all([
      getDocs(query(collection(db,'applicationLetters'),where('uid','==',currentMember.uid))),
      getDocs(query(collection(db,'noticeReplies'),where('uid','==',currentMember.uid)))
    ]);
    const rows=[...a.docs.map(d=>({...d.data(),kind:'আবেদন'})),...b.docs.map(d=>({...d.data(),kind:'নোটিশের জবাব'}))]
      .sort((x,y)=>(y.createdAt?.seconds||0)-(x.createdAt?.seconds||0));
    host.innerHTML=rows.length?rows.map(x=>'<div class="profilebox"><b>'+safe(x.kind)+' — '+safe(x.subject)+'</b><p>তারিখ: '+safe(x.applicationDate||x.replyDate||'')+' · অবস্থা: '+safe(x.status)+'</p></div>').join(''):'<p class="empty">এখনো কোনো আবেদন বা জবাব জমা দেওয়া হয়নি।</p>';
  } catch(e) { host.textContent='আবেদনের ইতিহাস লোড করা যায়নি।'; }
}
async function renderAdminMemberLetters() {
  const host=$('adminMemberLetters'); if(!host) return;
  try {
    const [a,b]=await Promise.all([getDocs(collection(db,'applicationLetters')),getDocs(collection(db,'noticeReplies'))]);
    const rows=[...a.docs.map(d=>({...d.data(),kind:'আবেদন'})),...b.docs.map(d=>({...d.data(),kind:'নোটিশের জবাব'}))]
      .sort((x,y)=>(y.createdAt?.seconds||0)-(x.createdAt?.seconds||0));
    host.innerHTML=rows.length?rows.map(x=>'<div class="profilebox"><b>'+safe(x.kind)+' — '+safe(x.fullName)+' ('+safe(x.memberNo)+')</b><p>বিষয়: '+safe(x.subject)+'</p><p>তারিখ: '+safe(x.applicationDate||x.replyDate||'')+'</p><p>'+safe(x.body).replace(/\n/g,'<br>')+'</p></div>').join(''):'<p class="empty">কোনো আবেদন বা নোটিশের জবাব নেই।</p>';
  } catch(e) { host.textContent='সদস্যদের আবেদন ও জবাব লোড করা যায়নি।'; }
}

// Admin dashboard
async function loadHomepageSettings() {
  try {
    const snap = await getDoc(doc(db, 'siteSettings', 'homepage'));
    const data = snap.exists() ? snap.data() : {};
    $('publicAboutText').textContent = data.aboutText || 'সংগঠনের অনুমোদিত লক্ষ্য ও উদ্দেশ্যের তথ্য এখনো প্রকাশ করা হয়নি।';
    $('publicPresidentName').textContent = data.presidentName || 'তথ্য সংযোজন করা হয়নি';
    $('publicPresidentPhone').textContent = data.presidentPhone ? 'মোবাইল: ' + data.presidentPhone : '';
    $('publicSecretaryName').textContent = data.secretaryName || 'তথ্য সংযোজন করা হয়নি';
    $('publicSecretaryPhone').textContent = data.secretaryPhone ? 'মোবাইল: ' + data.secretaryPhone : '';
    [['presidentPhoto','publicPresidentPhoto'],['secretaryPhoto','publicSecretaryPhoto']].forEach(([key,id]) => {
      const img = $(id); if (data[key]) { img.src = data[key]; img.hidden = false; } else { img.removeAttribute('src'); img.hidden = true; }
    });
    return data;
  } catch (error) { $('publicAboutText').textContent = 'হোমপেজের তথ্য লোড করা যায়নি।'; return {}; }
}

async function compressHomepagePhoto(file) {
  const source = await new Promise((resolve,reject) => { const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.onerror = () => reject(new Error('ছবি পড়া যায়নি।')); reader.readAsDataURL(file); });
  const img = await new Promise((resolve,reject) => { const image = new Image(); image.onload = () => resolve(image); image.onerror = () => reject(new Error('ছবি খোলা যায়নি।')); image.src = source; });
  const canvas = document.createElement('canvas'); const scale = Math.min(320 / img.width, 380 / img.height, 1);
  canvas.width = Math.max(1, Math.round(img.width * scale)); canvas.height = Math.max(1, Math.round(img.height * scale));
  canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
  for (const quality of [0.65,0.55,0.45,0.35]) { const data = canvas.toDataURL('image/jpeg', quality); if (data.length <= 180000) return data; }
  throw new Error('ছবিটি আরও ছোট করে নির্বাচন করুন।');
}

async function renderHomepageSettings() {
  const data = await loadHomepageSettings();
  $('siteAboutText').value = data.aboutText || '';
  $('sitePresidentName').value = data.presidentName || '';
  $('sitePresidentPhone').value = data.presidentPhone || '';
  $('siteSecretaryName').value = data.secretaryName || '';
  $('siteSecretaryPhone').value = data.secretaryPhone || '';
  const hasPublishedData = Boolean(
    data.aboutText || data.presidentName || data.presidentPhone ||
    data.secretaryName || data.secretaryPhone || data.presidentPhoto || data.secretaryPhoto
  );
  $('homepageSettingsEditor').hidden = hasPublishedData;
  $('editHomepageSettings').hidden = !hasPublishedData;
  $('editHomepageSettings').onclick = () => {
    $('homepageSettingsEditor').hidden = false;
    $('editHomepageSettings').hidden = true;
    $('homepageSettingsEditor').scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  $('saveHomepageSettings').onclick = saveHomepageSettings;
}

async function saveHomepageSettings() {
  const pFile = $('sitePresidentPhotoFile').files?.[0], sFile = $('siteSecretaryPhotoFile').files?.[0];
  const valid = f => !f || (['image/jpeg','image/png','image/webp'].includes(f.type) && f.size <= 2 * 1024 * 1024);
  if (!valid(pFile) || !valid(sFile)) return message('ছবি JPG/PNG/WEBP হতে হবে এবং ২ MB-এর মধ্যে হতে হবে।', true);
  try {
    const oldSnap = await getDoc(doc(db, 'siteSettings', 'homepage')); const old = oldSnap.exists() ? oldSnap.data() : {};
    const presidentPhoto = pFile ? await compressHomepagePhoto(pFile) : (old.presidentPhoto || '');
    const secretaryPhoto = sFile ? await compressHomepagePhoto(sFile) : (old.secretaryPhoto || '');
    await setDoc(doc(db, 'siteSettings', 'homepage'), {
      aboutText: $('siteAboutText').value.trim(), presidentName: $('sitePresidentName').value.trim(),
      presidentPhone: $('sitePresidentPhone').value.trim(), presidentPhoto,
      secretaryName: $('siteSecretaryName').value.trim(), secretaryPhone: $('siteSecretaryPhone').value.trim(), secretaryPhoto,
      updatedAt: serverTimestamp(), updatedBy: auth.currentUser.uid
    });
    await loadHomepageSettings();
    $('siteAboutText').value = '';
    $('sitePresidentName').value = '';
    $('sitePresidentPhone').value = '';
    $('siteSecretaryName').value = '';
    $('siteSecretaryPhone').value = '';
    $('sitePresidentPhotoFile').value = '';
    $('siteSecretaryPhotoFile').value = '';
    $('homepageSettingsEditor').hidden = true;
    $('editHomepageSettings').hidden = false;
    $('homepageSettingsStatus').textContent = 'তথ্য সংরক্ষিত ও প্রকাশিত হয়েছে। পরিবর্তন করতে “হোমপেজের তথ্য সম্পাদনা” বাটনে চাপ দিন।';
    message('হোমপেজের তথ্য প্রকাশ হয়েছে।');
  } catch (error) { message(errorText(error), true); }
}

function printPortalDocument(title, html, id) {
  document.getElementById(id)?.remove(); const section = document.createElement('section'); section.id = id;
  section.innerHTML = '<h2>' + safe(title) + '</h2>' + html; document.body.appendChild(section);
  const cleanup = () => { section.remove(); window.removeEventListener('afterprint', cleanup); };
  window.addEventListener('afterprint', cleanup, { once: true }); window.print(); setTimeout(cleanup, 1500);
}

function printPaymentReceipt(p) {
  printPortalDocument('টাকা জমার রসিদ', '<p><b>সংগঠন:</b> রিপোর্টার্স ইউনিটি, বাঘাইছড়ি</p>' +
    '<p><b>সদস্যের নাম:</b> ' + safe(p.memberName) + '</p><p><b>সদস্য নম্বর:</b> ' + safe(p.memberNo) + '</p>' +
    '<p><b>জমার খাত:</b> ' + safe(monthName(Number(p.month))) + ' ' + safe(p.year) + ' মাসের চাঁদা</p>' +
    '<p><b>জমার পরিমাণ:</b> ' + money(p.amount) + '</p><p><b>জমার তারিখ:</b> ' + safe(p.paymentDate || '') + '</p>' +
    '<p><b>রসিদ নম্বর:</b> ' + safe(p.receiptNo || 'উল্লেখ নেই') + '</p><div class="receipt-signatures"><span>গ্রহণকারীর স্বাক্ষর</span><span>সদস্যের স্বাক্ষর</span></div>', 'printReceipt');
}

function printNotice(title, body, date) {
  printPortalDocument(title, '<p>' + safe(body).replace(/\n/g, '<br>') + '</p><p>প্রকাশের তারিখ: ' + safe(date) + '</p>', 'printNotice');
}

function showPortalNavigationPage(targetId) {
  const publicLeadership = $('publicLeadershipSection');
  const publicCommittee = $('publicCommitteeSection');
  const publicHome = $('publicHomeSection');
  const memberArea = $('memberArea');
  const adminArea = $('adminArea');

  // Keep all existing content and data in the DOM; only change which page is visible.
  [publicLeadership, publicCommittee, publicHome].forEach(section => {
    if (section) section.hidden = true;
  });
  const hideChildren = parent => {
    if (parent) Array.from(parent.children).forEach(child => { child.hidden = true; });
  };
  hideChildren(memberArea);
  hideChildren(adminArea);

  if (targetId === 'publicHomeSection') {
    if (publicLeadership) publicLeadership.hidden = false;
    if (publicHome) publicHome.hidden = false;
    if (memberArea) memberArea.hidden = true;
    if (adminArea) adminArea.hidden = true;
    return;
  }
  if (targetId === 'publicCommitteeSection') {
    if (publicCommittee) publicCommittee.hidden = false;
    if (memberArea) memberArea.hidden = true;
    if (adminArea) adminArea.hidden = true;
    return;
  }

  const target = $(targetId);
  if (!target) {
    message('নির্বাচিত পেজটি পাওয়া যায়নি।', true);
    return;
  }

  if (targetId.startsWith('admin')) {
    if (adminArea) adminArea.hidden = false;
    if (memberArea) memberArea.hidden = true;
    target.hidden = false;
    return;
  }

  if (memberArea) memberArea.hidden = false;
  if (adminArea) adminArea.hidden = true;

  if (targetId === 'memberLetterFormSection' || targetId === 'noticeReplyFormSection') {
    const formsHost = $('memberLettersArea');
    if (formsHost) {
      formsHost.hidden = false;
      Array.from(formsHost.children).forEach(child => {
        child.hidden = child.id !== targetId;
      });
    }
    const history = $('memberLetterHistory');
    if (history) history.hidden = false;
    target.hidden = false;
    return;
  }

  target.hidden = false;
  // Some member pages use a heading followed by the page's data container.
  if (target.tagName === 'H3' && target.nextElementSibling) {
    target.nextElementSibling.hidden = false;
  }
}

function applyPortalPageFromUrl() {
  const targetId = new URLSearchParams(window.location.search).get('page');
  if (!targetId) return;
  showPortalNavigationPage(targetId);
  document.querySelectorAll('.portal-nav [aria-current="page"]').forEach(item => item.removeAttribute('aria-current'));
  const activeItem = Array.from(document.querySelectorAll('[data-page-target]'))
    .find(item => item.dataset.pageTarget === targetId);
  if (activeItem) activeItem.setAttribute('aria-current', 'page');
}

function navigatePortalPage(targetId) {
  if (!targetId) return;
  const nextUrl = new URL(window.location.href);
  nextUrl.searchParams.set('page', targetId);
  // Change the address without reloading Firebase authentication or rebuilding
  // the dashboard. This lets every menu item switch pages reliably.
  window.history.pushState({ portalPage: targetId }, '', nextUrl.href);
  applyPortalPageFromUrl();
  document.querySelectorAll('.portal-nav details[open]').forEach(menu => menu.removeAttribute('open'));
}

document.addEventListener('click', event => {
  const origin = event.target instanceof Element ? event.target : event.target?.parentElement;
  const button = origin?.closest('[data-page-target]');
  if (!button) return;
  event.preventDefault();
  navigatePortalPage(button.dataset.pageTarget);
});

window.addEventListener('popstate', () => {
  applyPortalPageFromUrl();
});
async function renderAdmin() {
  await loadAdminData();
  try {
    await syncMemberDirectory();
    await purgeExpiredTrash();
  } catch (error) {
    console.error('Member directory sync or expired trash cleanup failed:', error);
  }
  try {
    await loadCommitteeData();
    renderCommitteeManagement();
  } catch (error) {
    console.error('Committee member list could not be loaded:', error);
    $('committeeManagementList').textContent =
      'কমিটির সদস্য তালিকা লোড করা যায়নি। ' + errorText(error);
  }
  await loadPublicCommittee();
  await renderHomepageSettings();
  renderAdminSummary();
  renderPending();
  await renderRenewalApplications();
  await renderAdminMemberLetters();
  renderMemberList();
  renderTrash();
  renderPositionSettings();
  renderIndividualFeeSettings();
  renderPaymentManagement();
  renderDueManagement();
  renderMemberChangeManagement();
  renderNoticeManagement();
  renderFinancialReports();
  await renderIdCardManagement();
}

async function loadAdminData() {
  const [membersSnap, paymentsSnap, positionsSnap] = await Promise.all([
    getDocs(collection(db, 'members')),
    getDocs(collection(db, 'payments')),
    getDocs(collection(db, 'duesSettings'))
  ]);

  const memberRecords = membersSnap.docs.map(d => ({ id: d.id, ...d.data() }));
  trashedMembers = memberRecords.filter(m => !!m.deletedAt);
  allMembers = memberRecords.filter(m => !m.deletedAt);
  allPayments = paymentsSnap.docs.map(d => ({ id: d.id, ...d.data() }));
  allPositions = positionsSnap.docs.map(d => ({ id: d.id, ...d.data() }));
}

function renderAdminSummary() {
  const approved = allMembers.filter(m => m.status === 'approved').length;
  const pending = allMembers.filter(m => m.status === 'pending').length;
  const rejected = allMembers.filter(m => m.status === 'rejected').length;
  const cancelled = allMembers.filter(m => m.status === 'cancelled').length;
  const totalPaid = allPayments.reduce((s, p) => s + Number(p.amount || 0), 0);

  $('adminSummary').innerHTML = `
    <div class="profilebox">
      <p>মোট সদস্য: <b>${approved.toLocaleString('bn-BD')}</b></p>
      <p>অপেক্ষমাণ আবেদন: ${pending.toLocaleString('bn-BD')}</p>
      <p>প্রত্যাখ্যাত আবেদন: ${rejected.toLocaleString('bn-BD')}</p>
      <p>বাতিল আবেদন: ${cancelled.toLocaleString('bn-BD')}</p>
      <p>সর্বমোট জমা: <b>${money(totalPaid)}</b></p>
    </div>
  `;
}

// Pending applications
async function renderPending() {
  const list = $('pendingList');
  const pending = allMembers.filter(m => m.status === 'pending');

  list.innerHTML = pending.length
    ? pending.map(m => `
      <div class="pending">
        <b>${safe(m.fullName)}</b>
        <p>মোবাইল: ${safe(m.phone)} · ${safe(m.email)}</p>
        <p>আবেদিত ক্যাটাগরি: ${safe(categoryName(m.appliedCategory))}</p>
      <label>প্রস্তাবিত সদস্য নম্বর <input data-proposed-member-no="${safe(m.id)}" value="${safe(m.proposedMemberNo || '')}" maxlength="30" placeholder="RUB-001"></label>
        <p>পিতা/স্বামী: ${safe(m.guardianName)}</p>
        <p>জন্ম তারিখ: ${safe(m.birthDate)}</p>
        <p>গণমাধ্যম: ${safe(m.mediaName)} — ${safe(m.mediaDesignation)}</p>
        <p>বর্তমান ঠিকানা: ${safe(m.presentAddress)}</p>
        <p>স্থায়ী ঠিকানা: ${safe(m.permanentAddress)}</p>
        <p>আবেদনের কারণ: ${safe(m.motivation)}</p>
        <p>রেফারেন্স: ${safe(m.reference?.name)} · ${safe(m.reference?.phone)}</p>
        <h4>অফিস ব্যবহারের জন্য</h4>
        <div class="grid">
          <label>জমাকৃত ফি (টাকা)<input type="number" min="0" max="1000000" data-member-office="feeReceived" data-member-id="${safe(m.id)}" value="${safe(m.officeFeeReceived ?? '')}"></label>
          <label>সাধারণ সভার তারিখ<input type="date" data-member-office="meetingDate" data-member-id="${safe(m.id)}" value="${safe(m.officeMeetingDate || '')}"></label>
          <label>আবেদনের সিদ্ধান্ত<select data-member-office="decision" data-member-id="${safe(m.id)}">
            <option value="pending" ${(m.officeDecision || 'pending') === 'pending' ? 'selected' : ''}>সিদ্ধান্ত অপেক্ষমাণ</option>
            <option value="approved" ${m.officeDecision === 'approved' ? 'selected' : ''}>অনুমোদিত</option>
            <option value="rejected" ${m.officeDecision === 'rejected' ? 'selected' : ''}>প্রত্যাখ্যাত</option>
            <option value="deferred" ${m.officeDecision === 'deferred' ? 'selected' : ''}>স্থগিত</option>
          </select></label>
          <label>কার্যনির্বাহী কমিটির সুপারিশ<textarea rows="2" data-member-office="committeeReview" data-member-id="${safe(m.id)}">${safe(m.officeCommitteeReview || '')}</textarea></label>
          <label>মন্তব্য<textarea rows="2" data-member-office="remarks" data-member-id="${safe(m.id)}">${safe(m.officeRemarks || '')}</textarea></label>
          <label>সাধারণ সম্পাদকের স্বাক্ষর<input data-member-office="secretarySignature" data-member-id="${safe(m.id)}" value="${safe(m.officeSecretarySignature || '')}"></label>
          <label>সভাপতির স্বাক্ষর<input data-member-office="presidentSignature" data-member-id="${safe(m.id)}" value="${safe(m.officePresidentSignature || '')}"></label>
        </div>
        <button class="secondary" type="button" data-member-office-save="${safe(m.id)}">অফিসের তথ্য সংরক্ষণ</button>
        <button class="secondary" type="button" data-save-proposed-member-no="${safe(m.id)}">প্রস্তাবিত নম্বর সংরক্ষণ</button>
        <button class="primary" data-approve="${safe(m.id)}">অনুমোদন</button>
        <button class="secondary" data-reject="${safe(m.id)}">প্রত্যাখ্যান</button>
        <button class="danger" data-trash-member="${safe(m.id)}">ট্র্যাশে পাঠান</button>
      </div>
    `).join('')
    : '<p class="empty">নতুন কোনো আবেদন নেই।</p>';

  list.querySelectorAll('[data-member-office-save]').forEach(b => {
    b.onclick = () => saveMemberOfficeReview(b.dataset.memberOfficeSave);
  });
  list.querySelectorAll('[data-save-proposed-member-no]').forEach(b => {
    b.onclick = () => saveProposedMemberNo(b.dataset.saveProposedMemberNo);
  });
  list.querySelectorAll('[data-approve]').forEach(b => {
    b.onclick = () => approve(b.dataset.approve);
  });
  list.querySelectorAll('[data-reject]').forEach(b => {
    b.onclick = () => reject(b.dataset.reject);
  });
  list.querySelectorAll('[data-trash-member]').forEach(b => {
    b.onclick = () => moveMemberToTrash(b.dataset.trashMember);
  });
}

async function saveMemberOfficeReview(uid) {
  const field = name => document.querySelector('[data-member-id="' + uid + '"][data-member-office="' + name + '"]');
  const feeReceived = Number(field('feeReceived')?.value || 0);
  const meetingDate = field('meetingDate')?.value || '';
  const decision = field('decision')?.value || 'pending';
  const committeeReview = field('committeeReview')?.value.trim() || '';
  const remarks = field('remarks')?.value.trim() || '';
  const secretarySignature = field('secretarySignature')?.value.trim() || '';
  const presidentSignature = field('presidentSignature')?.value.trim() || '';
  if (!Number.isFinite(feeReceived) || feeReceived < 0 || feeReceived > 1000000) {
    return message('জমাকৃত ফি ০ থেকে ১০,০০,০০০ টাকার মধ্যে লিখুন।', true);
  }
  if (!['pending', 'approved', 'rejected', 'deferred'].includes(decision)) {
    return message('সঠিক সিদ্ধান্ত নির্বাচন করুন।', true);
  }
  if ([committeeReview, remarks].some(v => v.length > 1000) ||
      [secretarySignature, presidentSignature].some(v => v.length > 120)) {
    return message('মন্তব্য সর্বোচ্চ ১০০০ এবং স্বাক্ষরের নাম সর্বোচ্চ ১২০ অক্ষর হতে পারবে।', true);
  }
  try {
    if (!auth.currentUser || !await isAdmin(auth.currentUser.uid)) throw new Error('এডমিন অনুমতি নেই।');
    await updateDoc(doc(db, 'members', uid), {
      officeFeeReceived: feeReceived,
      officeMeetingDate: meetingDate,
      officeDecision: decision,
      officeCommitteeReview: committeeReview,
      officeRemarks: remarks,
      officeSecretarySignature: secretarySignature,
      officePresidentSignature: presidentSignature,
      officeReviewedAt: serverTimestamp(),
      officeReviewedBy: auth.currentUser.uid
    });
    message('নতুন সদস্য আবেদনের অফিস-ব্যবহারের তথ্য সংরক্ষণ হয়েছে।');
    await renderAdmin();
  } catch (e) {
    message(errorText(e), true);
  }
}

async function saveProposedMemberNo(uid) {
  try {
    if (!auth.currentUser || !await isAdmin(auth.currentUser.uid)) throw new Error('এডমিন অনুমতি নেই।');
    const input = document.querySelector('[data-proposed-member-no="' + uid + '"]');
    const proposedMemberNo = String(input?.value || '').trim().toUpperCase();
    if (!/^RUB-\\d{3,}$/.test(proposedMemberNo)) throw new Error('সদস্য নম্বর RUB-001 ফরম্যাটে লিখুন।');
    if (allMembers.some(x => x.id !== uid && [x.memberNo, x.proposedMemberNo].some(n => String(n || '').trim().toUpperCase() === proposedMemberNo))) {
      throw new Error('এই নম্বরটি অন্য সদস্য বা আবেদনে রয়েছে।');
    }
    await updateDoc(doc(db, 'members', uid), { proposedMemberNo, proposedMemberNoCheckedBy: auth.currentUser.uid, proposedMemberNoCheckedAt: serverTimestamp() });
    message('প্রস্তাবিত সদস্য নম্বর সংরক্ষিত হয়েছে।');
    await renderAdmin();
  } catch (e) { message(errorText(e), true); }
}

async function approve(uid) {
  try {
    if (!await isAdmin(auth.currentUser.uid)) throw new Error('এডমিন অনুমতি নেই।');

    const m = allMembers.find(x => x.id === uid);
    if (!m || m.status !== 'pending') throw new Error('আবেদনটি আর অপেক্ষমাণ নেই।');

    const memberNo = String(m.proposedMemberNo || '').trim().toUpperCase();
    if (!/^RUB-\\d{3,}$/.test(memberNo)) throw new Error('আবেদনকারীর প্রস্তাবিত সদস্য নম্বর সঠিক নয়।');
    if (allMembers.some(x => x.id !== uid && String(x.memberNo || x.proposedMemberNo || '').trim().toUpperCase() === memberNo)) {
      throw new Error('এই সদস্য নম্বরটি ইতিমধ্যে ব্যবহৃত বা অন্য আবেদনে প্রস্তাবিত হয়েছে। আবেদন যাচাই করে নম্বর পরিবর্তন করুন।');
    }
    const year = currentYear();

    // Commit approval and its audit record atomically.
    const batch = writeBatch(db);
    batch.update(doc(db, 'members', uid), {
      status: 'approved',
      memberNo,
      category: m.appliedCategory || 'associate',
      role: 'member',
      roleName: '',
      monthlyDues: null,
      approvedAt: serverTimestamp(),
      membershipStart: today(),
      approvedBy: auth.currentUser.uid
    });

    if (m.isFounder === true && m.foundingPosition) {
      const linkedCommittee = committeeMembers.find(c => c.committeeType === 'executive' && String(c.name || '').trim() === String(m.fullName || '').trim());
      if (linkedCommittee) batch.update(doc(db, 'committeeMembers', linkedCommittee.id), {
        isFounder: true, foundingPosition: m.foundingPosition,
        updatedAt: serverTimestamp(), updatedBy: auth.currentUser.uid
      });
    }

    batch.set(doc(db, 'memberHistory', uid + '_initial'), {
      uid,
      type: 'approval',
      newCategory: m.appliedCategory || 'associate',
      newRole: '',
      decisionReference: 'প্রাথমিক অনুমোদন',
      changedBy: auth.currentUser.uid,
      changedAt: serverTimestamp()
    });
    await batch.commit();

    message('সদস্য আবেদন অনুমোদিত হয়েছে। সদস্য নম্বর: ' + memberNo);
    await renderAdmin();

  } catch (e) {
    message(errorText(e), true);
  }
}

async function reject(uid) {
  try {
    if (!await isAdmin(auth.currentUser.uid)) throw new Error('এডমিন অনুমতি নেই।');
    await updateDoc(doc(db, 'members', uid), {
      status: 'rejected',
      rejectedAt: serverTimestamp(),
      rejectedBy: auth.currentUser.uid
    });
    message('আবেদন প্রত্যাখ্যান করা হয়েছে।');
    await renderAdmin();
  } catch (e) {
    message(errorText(e), true);
  }
}

// Cancel all old pending applications without deleting records
async function cancelOldPending() {
  if (!confirm('সব অপেক্ষমাণ পুরোনো আবেদন বাতিল করবেন? কোনো তথ্য মুছে যাবে না।')) return;

  try {
    if (!await isAdmin(auth.currentUser.uid)) throw new Error('এডমিন অনুমতি নেই।');

    const old = allMembers.filter(m => m.status === 'pending');
    for (const m of old) {
      await updateDoc(doc(db, 'members', m.id), {
        status: 'cancelled',
        cancelledAt: serverTimestamp(),
        cancelledBy: auth.currentUser.uid,
        cancellationNote: 'নতুন সদস্য নিবন্ধন কার্যক্রম শুরুর আগে পুরোনো আবেদন বাতিল'
      });
    }

    message(old.length + 'টি আবেদন বাতিল হয়েছে। রেকর্ড সংরক্ষিত আছে।');
    await renderAdmin();
  } catch (e) {
    message(errorText(e), true);
  }
}


// Admin soft-delete and 24-hour recovery. Payment documents are not modified.
async function moveMemberToTrash(uid) {
  try {
    if (!auth.currentUser || !await isAdmin(auth.currentUser.uid)) throw new Error('এডমিন অনুমতি নেই।');
    const m = allMembers.find(x => x.id === uid);
    if (!m) throw new Error('রেকর্ডটি পাওয়া যায়নি বা ইতিমধ্যে ট্র্যাশে আছে।');
    if (!confirm('“' + (m.fullName || 'এই রেকর্ড') + '” ট্র্যাশে পাঠাবেন? ২৪ ঘণ্টার মধ্যে ফিরিয়ে আনা যাবে। পেমেন্টের ইতিহাস মুছবে না।')) return;
    const now = new Date();
    await updateDoc(doc(db, 'members', uid), {
      deletedAt: now,
      deletedBy: auth.currentUser.uid,
      restoreUntil: new Date(now.getTime() + 24 * 60 * 60 * 1000),
      deletedFromStatus: m.status || null
    });
    message('রেকর্ড ট্র্যাশে পাঠানো হয়েছে। ২৪ ঘণ্টার মধ্যে পুনরুদ্ধার করা যাবে।');
    await renderAdmin();
  } catch (e) { message(errorText(e), true); }
}

function trashExpiry(m) {
  const deletedAt = m.deletedAt?.toDate ? m.deletedAt.toDate() : (m.deletedAt ? new Date(m.deletedAt) : null);
  return deletedAt && Number.isFinite(deletedAt.getTime()) ? new Date(deletedAt.getTime() + 24 * 60 * 60 * 1000) : null;
}

async function purgeExpiredTrash() {
  const expired = trashedMembers.filter(m => {
    const until = trashExpiry(m);
    return until && Number.isFinite(until.getTime()) && until.getTime() <= Date.now();
  });
  if (!expired.length) return;

  let removed = 0;
  for (let offset = 0; offset < expired.length; offset += 20) {
    const batch = writeBatch(db);
    const group = expired.slice(offset, offset + 20);
    for (const member of group) {
      batch.delete(doc(db, 'members', member.id));
      const directoryRef = doc(db, 'memberDirectory', member.id);
      const directorySnapshot = await getDoc(directoryRef);
      if (directorySnapshot.exists() && directorySnapshot.data().active === false) {
        batch.delete(directoryRef);
      }
      batch.set(doc(collection(db, 'memberHistory')), {
        uid: member.id,
        type: 'trash_purged',
        memberName: member.fullName || '',
        oldRole: member.roleName || '',
        newRole: '',
        oldCategory: member.category || '',
        newCategory: '',
        decisionDate: today(),
        decisionReference: 'ট্র্যাশে পাঠানোর ২৪ ঘণ্টার পুনরুদ্ধার সময় শেষ; নির্ধারিত স্বয়ংক্রিয় পরিষ্কার কাজের মাধ্যমে স্থায়ী অপসারণ',
        changedBy: auth.currentUser.uid,
        changedAt: serverTimestamp()
      });
    }
    await batch.commit();
    removed += group.length;
  }
  const removedIds = new Set(expired.map(m => m.id));
  trashedMembers = trashedMembers.filter(m => !removedIds.has(m.id));
  allMembers = allMembers.filter(m => !removedIds.has(m.id));
  message('২৪ ঘণ্টার মেয়াদ শেষ হওয়ায় ' + removed.toLocaleString('bn-BD') + 'টি ট্র্যাশ সদস্য রেকর্ড স্থায়ীভাবে অপসারণ হয়েছে। পেমেন্ট ও সদস্য-ইতিহাস সংরক্ষিত আছে।');
}

function renderTrash() {
  const root = $('trashManagement');
  if (!root) return;
  root.innerHTML = trashedMembers.length ? trashedMembers.map(m => {
    const until = trashExpiry(m);
    const expired = until && until.getTime() <= Date.now();
    return `<div class="profilebox">
      <b>${safe(m.fullName || 'নাম নেই')}</b>
      <p>ইমেইল: ${safe(m.email || '')} · মোবাইল: ${safe(m.phone || '')}</p>
      <p>আগের অবস্থা: ${safe(statusName(m.deletedFromStatus || m.status))}</p>
      <p>পুনরুদ্ধারের শেষ সময় (২৪ ঘণ্টা): ${safe(until ? until.toLocaleString('bn-BD') : 'সময় পাওয়া যায়নি')}</p>
      ${expired ? '<p class="hint">২৪ ঘণ্টার সময় শেষ; স্বয়ংক্রিয় স্থায়ী অপসারণের অপেক্ষায়।</p>' : '<button class="secondary" data-restore-member="' + safe(m.id) + '">পুনরুদ্ধার</button>'}
    </div>`;
  }).join('') : '<p class="empty">ট্র্যাশে কোনো রেকর্ড নেই।</p>';
  root.querySelectorAll('[data-restore-member]').forEach(b => b.onclick = () => restoreMember(b.dataset.restoreMember));
}

async function restoreMember(uid) {
  try {
    if (!auth.currentUser || !await isAdmin(auth.currentUser.uid)) throw new Error('এডমিন অনুমতি নেই।');
    const m = trashedMembers.find(x => x.id === uid);
    if (!m) throw new Error('ট্র্যাশ রেকর্ড পাওয়া যায়নি।');
    const until = trashExpiry(m);
    if (!until || until.getTime() <= Date.now()) throw new Error('পুনরুদ্ধারের ২৪ ঘণ্টার সময় শেষ হয়েছে।');
    if (!confirm('“' + (m.fullName || 'এই রেকর্ড') + '” পুনরুদ্ধার করবেন?')) return;
    await updateDoc(doc(db, 'members', uid), { deletedAt: null, deletedBy: null, restoreUntil: null, deletedFromStatus: null });
    message('রেকর্ড পুনরুদ্ধার হয়েছে।');
    await renderAdmin();
  } catch (e) { message(errorText(e), true); }
}

// Member list and search
function renderMemberList() {
  const search = ($('memberSearch').value || '').toLowerCase();
  const category = $('memberCategoryFilter').value;
  const status = $('memberStatusFilter').value;

  const filtered = allMembers.filter(m => {
    const matchesSearch =
      (m.fullName || '').toLowerCase().includes(search) ||
      (m.memberNo || '').toLowerCase().includes(search) ||
      (m.phone || '').includes(search);

    return matchesSearch &&
      (!category || m.category === category) &&
      (!status || m.status === status);
  });

  $('memberList').innerHTML = filtered.length
    ? filtered.map(m => `
      <div class="profilebox" data-member-card="${safe(m.id)}">
        <b>${safe(m.fullName)}</b>
        <p>সদস্য নম্বর: ${safe(m.memberNo || 'নেই')}</p>
        <p>পদ: ${safe(organizationalRoleName(m.roleName))}</p>
        <p>ক্যাটাগরি: ${safe(categoryName(m.category || m.appliedCategory))}</p>
        <p>অবস্থা: ${safe(statusName(m.status))}</p>
        <button class="secondary" data-select-member="${safe(m.id)}" type="button">প্রোফাইল ও ব্যবস্থাপনা</button>
        <button class="danger" data-trash-member="${safe(m.id)}" type="button">ট্র্যাশে পাঠান</button>
        <div class="member-inline-management" data-member-management="${safe(m.id)}" hidden></div>
      </div>
    `).join('')
    : '<p class="empty">কোনো সদস্য পাওয়া যায়নি।</p>';

  $('memberList').querySelectorAll('[data-select-member]').forEach(b => {
    b.onclick = async () => {
      selectedMemberId = b.dataset.selectMember;
      try {
        document.querySelectorAll('[data-member-management]').forEach(item => {
          item.hidden = true;
          item.innerHTML = '';
        });
        const card = b.closest('[data-member-card]');
        const panel = card?.querySelector('[data-member-management]');
        if (!panel) throw new Error('সদস্যের সম্পাদনা অংশ পাওয়া যায়নি।');
        await renderSelectedMember(panel);
        panel.hidden = false;
        panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      } catch (error) {
        message('সদস্যের প্রোফাইল খোলা যায়নি: ' + errorText(error), true);
      }
    };
  });
  $('memberList').querySelectorAll('[data-trash-member]').forEach(b => {
    b.onclick = () => moveMemberToTrash(b.dataset.trashMember);
  });
}

$('memberSearch').addEventListener('input', renderMemberList);
$('memberCategoryFilter').addEventListener('change', renderMemberList);
$('memberStatusFilter').addEventListener('change', renderMemberList);

// Position and role settings
function renderPositionSettings() {
  $('positionSettings').innerHTML = `
    <label>নতুন পদ তৈরি করুন
      <input id="newRoleName" placeholder="যেমন: সহ-সাধারণ সম্পাদক">
    </label>
    <label>এই পদের মাসিক চাঁদা
      <input id="newRoleFee" type="number" min="0" value="0">
    </label>
    <button class="primary" id="addPositionBtn" type="button">পদ সংরক্ষণ</button>
    <hr>
    ${allPositions.map(p => `
      <div class="profilebox">
        <b>${safe(p.roleName)}</b>
        <p>মাসিক চাঁদা: ${money(p.monthlyAmount)}</p>
        <button class="secondary" data-edit-position="${safe(p.id)}">চাঁদা পরিবর্তন</button>
      </div>
    `).join('')}
  `;

  $('addPositionBtn').onclick = addPosition;

  $('positionSettings').querySelectorAll('[data-edit-position]').forEach(b => {
    b.onclick = () => editPosition(b.dataset.editPosition);
  });
}

async function addPosition() {
  try {
    const roleName = $('newRoleName').value.trim();
    const monthlyAmount = Number($('newRoleFee').value);

    if (!roleName || monthlyAmount < 0) {
      return message('পদের নাম ও সঠিক চাঁদা লিখুন।', true);
    }

    await addDoc(collection(db, 'duesSettings'), {
      roleName,
      monthlyAmount,
      createdAt: serverTimestamp(),
      createdBy: auth.currentUser.uid
    });

    message('নতুন পদ ও চাঁদা সংরক্ষণ হয়েছে।');
    await renderAdmin();
  } catch (e) {
    message(errorText(e), true);
  }
}

async function editPosition(id) {
  const p = allPositions.find(x => x.id === id);
  if (!p) return;

  const value = prompt('"' + p.roleName + '" পদের নতুন মাসিক চাঁদা লিখুন:', p.monthlyAmount);
  if (value === null) return;

  const amount = Number(value);
  if (!Number.isFinite(amount) || amount < 0) {
    return message('সঠিক টাকার পরিমাণ লিখুন।', true);
  }

  try {
    await updateDoc(doc(db, 'duesSettings', id), {
      monthlyAmount: amount,
      updatedAt: serverTimestamp(),
      updatedBy: auth.currentUser.uid
    });
    message('পদের চাঁদা পরিবর্তন হয়েছে।');
    await renderAdmin();
  } catch (e) {
    message(errorText(e), true);
  }
}

// Individual member fee
function renderIndividualFeeSettings() {
  const approved = allMembers.filter(m => m.status === 'approved');

  $('individualFeeSettings').innerHTML = approved.length
    ? approved.map(m => `
      <div class="profilebox">
        <b>${safe(m.fullName)}</b>
        <p>${safe(m.memberNo)} · ${safe(categoryName(m.category || m.appliedCategory))}</p>
        <p>বর্তমান ব্যক্তিগত চাঁদা: ${
          m.monthlyDues === null || m.monthlyDues === undefined
            ? 'পদভিত্তিক'
            : money(m.monthlyDues)
        }</p>
        <button class="secondary" data-member-fee="${safe(m.id)}">ব্যক্তিগত চাঁদা নির্ধারণ</button>
      </div>
    `).join('')
    : '<p class="empty">অনুমোদিত সদস্য নেই।</p>';

  $('individualFeeSettings').querySelectorAll('[data-member-fee]').forEach(b => {
    b.onclick = () => setIndividualFee(b.dataset.memberFee);
  });
}

async function setIndividualFee(uid) {
  const m = allMembers.find(x => x.id === uid);
  const value = prompt(m.fullName + ' এর মাসিক চাঁদা লিখুন। 0 দিলে বিনা চাঁদা।', m.monthlyDues ?? '');
  if (value === null) return;

  const amount = Number(value);
  if (!Number.isFinite(amount) || amount < 0) return message('সঠিক টাকার পরিমাণ লিখুন।', true);

  try {
    await updateDoc(doc(db, 'members', uid), {
      monthlyDues: amount,
      duesUpdatedAt: serverTimestamp(),
      duesUpdatedBy: auth.currentUser.uid
    });
    message('সদস্যের ব্যক্তিগত চাঁদা সংরক্ষণ হয়েছে।');
    await renderAdmin();
  } catch (e) {
    message(errorText(e), true);
  }
}

// Payment management
function renderPaymentManagement() {
  const approved = allMembers.filter(m => m.status === 'approved');

  $('paymentManagement').innerHTML = `
    <label>সদস্য নির্বাচন
      <select id="paymentMember">
        <option value="">সদস্য নির্বাচন করুন</option>
        ${approved.map(m => `<option value="${safe(m.id)}">${safe(m.fullName)} — ${safe(m.memberNo)}</option>`).join('')}
      </select>
    </label>
    <div class="grid">
      <label>মাস
        <select id="paymentMonth">
          ${Array.from({ length: 12 }, (_, i) => `<option value="${i + 1}" ${i + 1 === currentMonth() ? 'selected' : ''}>${monthName(i + 1)}</option>`).join('')}
        </select>
      </label>
      <label>বছর
        <input id="paymentYear" type="number" value="${currentYear()}">
      </label>
      <label>জমার পরিমাণ
        <input id="paymentAmount" type="number" min="1" placeholder="টাকার পরিমাণ">
      </label>
      <label>জমার তারিখ
        <input id="paymentDate" type="date" value="${today()}">
      </label>
    </div>
    <label>রসিদ নম্বর
      <input id="receiptNo" placeholder="ঐচ্ছিক">
    </label>
    <label>মন্তব্য
      <input id="paymentNote" placeholder="ঐচ্ছিক">
    </label>
    <button class="primary" id="savePayment" type="button">টাকা জমা সংরক্ষণ</button>
  `;

  $('savePayment').onclick = savePayment;
}

async function savePayment() {
  const uid = $('paymentMember').value;
  const amount = Number($('paymentAmount').value);
  const month = Number($('paymentMonth').value);
  const year = Number($('paymentYear').value);

  if (!uid || amount <= 0 || !Number.isFinite(amount) || !year) {
    return message('সদস্য, মাস, বছর ও টাকার পরিমাণ সঠিকভাবে দিন।', true);
  }

  try {
    const m = allMembers.find(x => x.id === uid);

    await addDoc(collection(db, 'payments'), {
      uid,
      memberName: m?.fullName || '',
      memberNo: m?.memberNo || '',
      month,
      year,
      amount,
      paymentDate: $('paymentDate').value,
      receiptNo: $('receiptNo').value.trim(),
      note: $('paymentNote').value.trim(),
      recordedAt: serverTimestamp(),
      recordedBy: auth.currentUser.uid
    });

    message('টাকা জমার হিসাব সংরক্ষণ হয়েছে।');
    await renderAdmin();
  } catch (e) {
    message(errorText(e), true);
  }
}

// Due list
function renderDueManagement() {
  const approved = allMembers.filter(m => m.status === 'approved');

  $('dueManagement').innerHTML = `
    <button class="secondary" id="refreshDue" type="button">বকেয়া হিসাব দেখুন</button>
    <div id="dueList"></div>
  `;

  $('refreshDue').onclick = async () => {
    const results = [];

    for (const m of approved) {
      const payments = allPayments.filter(p => p.uid === m.id);
      const d = duesFromPayments(m, payments);
      if (d.due > 0) {
        results.push(`
          <div class="profilebox">
            <b>${safe(m.fullName)}</b>
            <p>${safe(m.memberNo)} · ${safe(m.phone)}</p>
            <p>মাসিক চাঁদা: ${money(d.monthly)}</p>
            <p>মোট বকেয়া: <b>${money(d.due)}</b></p>
          </div>
        `);
      }
    }

    $('dueList').innerHTML = results.length
      ? results.join('')
      : '<p class="empty">হিসাব অনুযায়ী কোনো বকেয়া পাওয়া যায়নি।</p>';
  };
}

// Selected member: profile, role, category, history
function renderMemberChangeManagement() {
  $('memberChangeManagement').innerHTML =
    '<p class="hint">সদস্য তালিকা থেকে “প্রোফাইল ও ব্যবস্থাপনা” নির্বাচন করুন।</p>';
}

async function renderSelectedMember(host = $('memberChangeManagement')) {
  const m = allMembers.find(x => x.id === selectedMemberId);
  if (!m) return;

  const roleOptions = [
    ...defaultPositions,
    ...allPositions.map(p => p.roleName)
  ].filter((v, i, a) => a.indexOf(v) === i);

  host.innerHTML = `
    <div class="profilebox">
      <b>${safe(m.fullName)}</b>
      <p>বর্তমান সদস্য নম্বর: <b>${safe(m.memberNo)}</b></p>
      <label>নতুন সদস্য নম্বর
        <input id="newMemberNo" value="${safe(m.memberNo || '')}" maxlength="30" placeholder="যেমন: RUB-025">
      </label>
      <label>নম্বর পরিবর্তনের তারিখ
        <input id="memberNoDecisionDate" type="date" value="${today()}">
      </label>
      <label>নম্বর পরিবর্তনের কারণ / রেজুলেশন
        <textarea id="memberNoDecisionReference" rows="2" maxlength="500" placeholder="কেন সদস্য নম্বর পরিবর্তন করা হচ্ছে লিখুন"></textarea>
      </label>
      <button class="secondary" id="saveMemberNo" type="button">সদস্য নম্বর পরিবর্তন</button>
      <hr>
      <p>বর্তমান পদ: ${safe(organizationalRoleName(m.roleName))}</p>
      <p>বর্তমান ক্যাটাগরি: ${safe(categoryName(m.category))}</p>
      <label>নতুন সাংগঠনিক পদ
        <select id="changeRole">
          ${roleOptions.map(r => `<option ${r === m.roleName ? 'selected' : ''}>${safe(r)}</option>`).join('')}
        </select>
      </label>
      <label>নতুন সদস্য ক্যাটাগরি
        <select id="changeCategory">
          ${Object.entries(categories).map(([k, v]) => `<option value="${k}" ${k === m.category ? 'selected' : ''}>${v}</option>`).join('')}
        </select>
      </label>
      <label>বোর্ড মিটিংয়ের তারিখ
        <input id="decisionDate" type="date" value="${today()}">
      </label>
      <label>সিদ্ধান্ত / রেজুলেশন নম্বর ও বিবরণ
        <textarea id="decisionReference" rows="3" placeholder="সভা নম্বর, তারিখ ও সিদ্ধান্ত লিখুন"></textarea>
      </label>
      <button class="primary" id="saveMemberChanges" type="button">পরিবর্তন সংরক্ষণ</button>
    </div>
    <div id="historyList"></div>
  `;

  host.querySelector('#saveMemberChanges').onclick = saveMemberChanges;
  host.querySelector('#saveMemberNo').onclick = saveMemberNumber;
  await renderMemberHistory(m.id, host.querySelector('#historyList'));
}

async function saveMemberNumber() {
  const m = allMembers.find(x => x.id === selectedMemberId);
  if (!m) return;

  const newMemberNo = $('newMemberNo').value.trim();
  const decisionDate = $('memberNoDecisionDate').value;
  const decisionReference = $('memberNoDecisionReference').value.trim();

  if (!newMemberNo) return message('নতুন সদস্য নম্বর লিখুন।', true);
  if (newMemberNo.length > 30) return message('সদস্য নম্বর সর্বোচ্চ ৩০ অক্ষরের হতে পারবে।', true);
  if (allMembers.some(x => x.id !== m.id && String(x.memberNo || '').trim().toLowerCase() === newMemberNo.toLowerCase())) {
    return message('এই সদস্য নম্বরটি অন্য একজন সদস্যের আছে। অন্য নম্বর দিন।', true);
  }
  if (newMemberNo === String(m.memberNo || '').trim()) {
    return message('নতুন সদস্য নম্বরটি আগের নম্বরের মতোই।', true);
  }
  if (!decisionReference) return message('নম্বর পরিবর্তনের কারণ বা রেজুলেশন লিখুন।', true);

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'members', m.id), {
      memberNo: newMemberNo,
      lastChangeAt: serverTimestamp(),
      lastChangedBy: auth.currentUser.uid
    });
    batch.set(doc(db, 'memberDirectory', m.id), {
      uid: m.id,
      fullName: m.fullName || '',
      memberNo: newMemberNo,
      category: m.category || '',
      roleName: m.roleName || '',
      mediaName: m.mediaName || '',
      active: m.status === 'approved' && !m.deletedAt,
      updatedAt: serverTimestamp(),
      updatedBy: auth.currentUser.uid
    });
    const historyRef = doc(collection(db, 'memberHistory'));
    batch.set(historyRef, {
      uid: m.id,
      type: 'memberNo',
      memberName: m.fullName || '',
      oldMemberNo: m.memberNo || '',
      newMemberNo,
      decisionDate,
      decisionReference,
      changedBy: auth.currentUser.uid,
      changedAt: serverTimestamp()
    });
    await batch.commit();

    message('সদস্য নম্বর সফলভাবে পরিবর্তন হয়েছে।');
    await renderAdmin();
    selectedMemberId = m.id;
    const card = document.querySelector('[data-member-card="' + CSS.escape(m.id) + '"]');
    const panel = card?.querySelector('[data-member-management]');
    if (panel) {
      await renderSelectedMember(panel);
      panel.hidden = false;
    }
  } catch (e) {
    message('সদস্য নম্বর পরিবর্তন করা যায়নি: ' + errorText(e), true);
  }
}

async function saveMemberChanges() {
  const m = allMembers.find(x => x.id === selectedMemberId);
  if (!m) return;

  const newRole = $('changeRole').value;
  const newCategory = $('changeCategory').value;
  const decisionDate = $('decisionDate').value;
  const decisionReference = $('decisionReference').value.trim();

  if (!decisionReference) {
    return message('বোর্ড মিটিংয়ের সিদ্ধান্ত ও রেফারেন্স লিখুন।', true);
  }

  try {
    // Commit the member change and its audit history atomically.
    const batch = writeBatch(db);
    batch.update(doc(db, 'members', m.id), {
      roleName: newRole,
      role: 'member',
      category: newCategory,
      lastChangeAt: serverTimestamp(),
      lastChangedBy: auth.currentUser.uid
    });

    const historyRef = doc(collection(db, 'memberHistory'));
    batch.set(historyRef, {
      uid: m.id,
      memberName: m.fullName,
      oldRole: m.roleName || '',
      newRole,
      oldCategory: m.category || '',
      newCategory,
      decisionDate,
      decisionReference,
      changedBy: auth.currentUser.uid,
      changedAt: serverTimestamp()
    });
    await batch.commit();

    message('সদস্যের পদ ও ক্যাটাগরি পরিবর্তন সংরক্ষণ হয়েছে।');
    await renderAdmin();
    selectedMemberId = m.id;
    const card = document.querySelector('[data-member-card="' + CSS.escape(m.id) + '"]');
    const panel = card?.querySelector('[data-member-management]');
    if (panel) {
      await renderSelectedMember(panel);
      panel.hidden = false;
    }
  } catch (e) {
    message(errorText(e), true);
  }
}

async function renderMemberHistory(uid, host = $('historyList')) {
  try {
    const q = query(collection(db, 'memberHistory'), where('uid', '==', uid));
    const snap = await getDocs(q);

    host.innerHTML = snap.empty
      ? '<p class="empty">পরিবর্তনের কোনো ইতিহাস নেই।</p>'
      : snap.docs.map(d => {
        const h = d.data();
        return `
          <div class="profilebox">
            <b>পরিবর্তনের ইতিহাস</b>
            ${h.type === 'memberNo'
              ? '<p>আগের সদস্য নম্বর: ' + safe(h.oldMemberNo || 'নেই') + ' → নতুন সদস্য নম্বর: ' + safe(h.newMemberNo || 'নেই') + '</p>'
              : '<p>আগের পদ: ' + safe(h.oldRole || 'নেই') + ' → নতুন পদ: ' + safe(h.newRole || 'নেই') + '</p><p>আগের ক্যাটাগরি: ' + safe(categoryName(h.oldCategory)) + ' → নতুন ক্যাটাগরি: ' + safe(categoryName(h.newCategory)) + '</p>'}
            <p>সিদ্ধান্তের তারিখ: ${safe(h.decisionDate || '')}</p>
            <p>রেজুলেশন: ${safe(h.decisionReference || '')}</p>
            <p>সংরক্ষণের তারিখ: ${safe(dateValue(h.changedAt))}</p>
          </div>
        `;
      }).join('');
  } catch (e) {
    host.textContent = 'ইতিহাস দেখার অনুমতি নেই। Firestore Rules আপডেট প্রয়োজন।';
  }
}

// Admin notice publishing
function renderNoticeManagement() {
  $('noticeManagement').innerHTML = `
    <label>নোটিশের শিরোনাম
      <input id="noticeTitle" maxlength="150">
    </label>
    <label>নোটিশের বিবরণ
      <textarea id="noticeBody" rows="4" maxlength="10000"></textarea>
    </label>
    <label>মূল PDF ফাইল (ঐচ্ছিক; সর্বোচ্চ ৩ MB)
      <input id="noticePdfFile" type="file" accept="application/pdf,.pdf">
    </label>
    <p class="hint">লিখিত নোটিশ অথবা PDF ফাইল—যেকোনো একটি বা দুটিই প্রকাশ করতে পারবেন।</p>
    <button class="primary" id="publishNotice" type="button">নোটিশ প্রকাশ</button>
    <div id="publishedNotices"></div>
  `;

  $('publishNotice').onclick = publishNotice;
  loadPublishedNotices();
}

async function readNoticePdf(file) {
  if (!file || file.type !== 'application/pdf' || file.size > 3 * 1024 * 1024) {
    throw new Error('PDF ফাইল নির্বাচন করুন; সর্বোচ্চ আকার ৩ MB।');
  }
  const dataUrl = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('PDF ফাইল পড়া যায়নি।'));
    reader.readAsDataURL(file);
  });
  const base64 = dataUrl.split(',')[1] || '';
  if (!base64.startsWith('JVBERi0')) throw new Error('ফাইলটি বৈধ PDF নয়।');
  const chunkSize = 600000;
  const chunks = [];
  for (let i = 0; i < base64.length; i += chunkSize) chunks.push(base64.slice(i, i + chunkSize));
  if (!chunks.length || chunks.length > 8) throw new Error('PDF ফাইলের আকার সীমার বেশি।');
  return chunks;
}

async function publishNotice() {
  const title = $('noticeTitle').value.trim();
  const body = $('noticeBody').value.trim();
  const file = $('noticePdfFile').files?.[0];
  if (!title || (!body && !file)) return message('নোটিশের শিরোনাম এবং বিবরণ অথবা PDF ফাইল দিন।', true);
  if (body.length > 10000) return message('নোটিশের বিবরণ ১০,০০০ অক্ষরের বেশি হতে পারবে না।', true);

  try {
    let chunks = [];
    if (file) chunks = await readNoticePdf(file);
    const noticeRef = doc(collection(db, 'notices'));
    const batch = writeBatch(db);
    chunks.forEach((data, index) => {
      batch.set(doc(db, 'noticeFiles', noticeRef.id + '_' + index), {
        noticeId: noticeRef.id, index, data,
        createdAt: serverTimestamp(), createdBy: auth.currentUser.uid
      });
    });
    const record = {
      title, body, createdAt: serverTimestamp(), createdBy: auth.currentUser.uid
    };
    if (file) {
      record.attachmentName = file.name.slice(0, 150);
      record.attachmentSize = file.size;
      record.attachmentChunks = chunks.length;
    }
    batch.set(noticeRef, record);
    await batch.commit();
    message('নোটিশ প্রকাশ হয়েছে।');
    $('noticeTitle').value = '';
    $('noticeBody').value = '';
    $('noticePdfFile').value = '';
    await loadPublishedNotices();
  } catch (e) {
    message(errorText(e), true);
  }
}

async function downloadNoticePdf(noticeId, fileName, chunkCount) {
  try {
    const snap = await getDocs(query(collection(db, 'noticeFiles'), where('noticeId', '==', noticeId)));
    const rows = snap.docs.map(d => d.data()).sort((a, b) => Number(a.index) - Number(b.index));
    if (rows.length !== chunkCount || rows.some((row, index) => row.index !== index)) {
      throw new Error('PDF-এর সব অংশ পাওয়া যায়নি। অ্যাডমিনকে জানান।');
    }
    const bytes = new Uint8Array(rows.reduce((total, row) => total + atob(row.data).length, 0));
    let offset = 0;
    rows.forEach(row => {
      const binary = atob(row.data);
      for (let i = 0; i < binary.length; i++) bytes[offset++] = binary.charCodeAt(i);
    });
    const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = fileName || 'notice.pdf';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch (error) {
    message(errorText(error), true);
  }
}

async function loadPublishedNotices() {
  try {
    const snap = await getDocs(collection(db, 'notices'));
    const docs = snap.docs.slice().sort((a, b) =>
      (b.data().createdAt?.seconds || 0) - (a.data().createdAt?.seconds || 0));
    $('publishedNotices').innerHTML = docs.map(d => {
      const notice = d.data();
      return `
        <div class="profilebox">
          <b>${safe(notice.title)}</b>
          ${notice.body ? '<p>' + safe(notice.body) + '</p>' : ''}
          <small>${safe(dateValue(notice.createdAt))}</small>
          ${notice.attachmentName ? '<p>সংযুক্তি: ' + safe(notice.attachmentName) + ' (' + safe(notice.attachmentSize) + ' bytes)</p><button type="button" class="secondary" data-download-notice="${safe(d.id)}">মূল PDF ডাউনলোড</button>' : ''}
          ${notice.body ? '<button type="button" class="secondary" data-print-notice="${safe(d.id)}">নোটিশ প্রিন্ট / PDF</button>' : ''}
        </div>
      `;
    }).join('') || '<p class="empty">এখনো কোনো নোটিশ প্রকাশ করা হয়নি।</p>';
    docs.forEach(d => {
      const notice = d.data();
      const download = $('publishedNotices').querySelector('[data-download-notice="' + d.id + '"]');
      if (download) download.onclick = () => downloadNoticePdf(d.id, notice.attachmentName, notice.attachmentChunks);
      const print = $('publishedNotices').querySelector('[data-print-notice="' + d.id + '"]');
      if (print) print.onclick = () => printNotice(notice.title, notice.body, dateValue(notice.createdAt));
    });
  } catch (e) {
    $('publishedNotices').textContent = 'নোটিশ তালিকা লোড করা যায়নি।';
  }
}


// Committee management
async function loadCommitteeData() {
  // Load the committee list independently so a private-contact permission
  // issue cannot prevent the member list from appearing.
  const membersSnap = await getDocs(collection(db, 'committeeMembers'));
  committeeMembers = membersSnap.docs.map(d => ({ id: d.id, ...d.data() }));

  committeeContacts = {};
  try {
    const contactsSnap = await getDocs(collection(db, 'committeeContacts'));
    committeeContacts = Object.fromEntries(
      contactsSnap.docs.map(d => [d.id, d.data().phone || ''])
    );
  } catch (error) {
    // Phone numbers are admin-only. Keep the committee list usable even
    // when this separate private collection is unavailable.
    console.warn('Committee contact details could not be loaded:', error);
  }
}

async function loadPublicCommittee() {
  try {
    const snap = await getDocs(collection(db, 'committeeMembers'));
    const items = snap.docs.map(d => ({ id: d.id, ...d.data() }))
      .filter(m => m.active === true)
      .sort((a, b) => Number(a.sortOrder || 0) - Number(b.sortOrder || 0));
    const executive = items.filter(m => m.committeeType === 'executive');
    const advisory = items.filter(m => m.committeeType === 'advisory');
    const roleText = m => String(m.position || '').replace(/\s/g, '');
    const isPresident = m => /সভাপতি/.test(roleText(m)) && !/সহসভাপতি/.test(roleText(m));
    const rowOne = executive.filter(m => isPresident(m) || /সাধারণসম্পাদক/.test(roleText(m)))
      .sort((a, b) => (isPresident(a) ? 0 : 1) - (isPresident(b) ? 0 : 1));
    const rowTwoRank = m => /সাংগঠনিকসম্পাদক/.test(roleText(m)) ? 0 : /অর্থসম্পাদক/.test(roleText(m)) ? 1 : 2;
    const rowTwo = executive.filter(m => /সাংগঠনিকসম্পাদক|অর্থসম্পাদক|দফতরসম্পাদক|দপ্তরসম্পাদক/.test(roleText(m)))
      .sort((a, b) => rowTwoRank(a) - rowTwoRank(b));
    const rowFour = executive.filter(m => /সহযোগীসদস্য/.test(roleText(m)));
    const rowThree = executive.filter(m => !rowOne.includes(m) && !rowTwo.includes(m) && !rowFour.includes(m));
    const renderCards = members => members.map(m => `
      <article class="committee-card">
        ${m.committeePhoto ? '<img class="committee-member-photo" src="' + safe(m.committeePhoto) + '" alt="' + safe(m.name) + ' এর ছবি">' : '<div class="committee-member-photo placeholder">ছবি</div>'}
        <div><b>${safe(m.name)}</b><p class="committee-position">${safe(m.isFounder && m.foundingPosition ? 'প্রতিষ্ঠাতা ' + m.foundingPosition : m.position)}</p>
        ${m.mediaName ? '<p>গণমাধ্যম: ' + safe(m.mediaName) + '</p>' : ''}</div>
      </article>`).join('');
    const renderRow = (members, cls) => members.length ? `
      <div class="committee-row-section"><div class="committee-row ${cls}">${renderCards(members)}</div></div>` : '';
    const executiveHtml = executive.length ? `
      <div class="committee-group committee-executive">
        ${renderRow(rowOne, 'committee-row-two')}
        ${renderRow(rowTwo, 'committee-row-three')}
        ${renderRow(rowThree, 'committee-row-members')}
        ${renderRow(rowFour, 'committee-row-members')}
      </div>` : '';
    const advisoryHtml = advisory.length ? `<div class="committee-group"><h3>উপদেষ্টা কমিটি</h3><div class="committee-row committee-row-members">${renderCards(advisory)}</div></div>` : '';
    $('publicCommitteeList').innerHTML = executiveHtml + advisoryHtml || '<p class="empty">কমিটির তথ্য এখনো প্রকাশ করা হয়নি।</p>';
  } catch (e) {
    console.error('Public committee could not be loaded:', e);
    $('publicCommitteeList').textContent = 'কমিটির তথ্য লোড করা যায়নি।';
  }
}

function renderCommitteeManagement() {
  const list = $('committeeManagementList');
  list.innerHTML = committeeMembers.length
    ? committeeMembers.slice().sort((a, b) => Number(a.sortOrder || 0) - Number(b.sortOrder || 0))
      .map(m => `
        <div class="profilebox">
          <b>${safe(m.name)}</b>
          <p>${m.committeeType === 'advisory' ? 'উপদেষ্টা কমিটি' : 'কার্যনির্বাহী কমিটি'} · ${safe(m.position)}</p>
          ${m.committeePhoto ? '<img class="committee-admin-thumb" src="' + safe(m.committeePhoto) + '" alt="কমিটির সদস্যের ছবি">' : ''}
          <p>গণমাধ্যম: ${safe(m.mediaName || 'উল্লেখ নেই')} · মোবাইল: ${safe(committeeContacts[m.id] || 'উল্লেখ নেই')}</p>
          <p>অবস্থা: ${m.active ? 'প্রকাশিত' : 'নিষ্ক্রিয়'} · ক্রম: ${Number(m.sortOrder || 0)}</p>
          <button class="secondary" type="button" data-committee-edit="${safe(m.id)}">সম্পাদনা</button>
          <button class="secondary" type="button" data-committee-toggle="${safe(m.id)}">${m.active ? 'নিষ্ক্রিয় করুন' : 'আবার প্রকাশ করুন'}</button>
        </div>
      `).join('')
    : '<p class="empty">এখনো কোনো কমিটির সদস্য যোগ করা হয়নি।</p>';

  $('committeeManagementList').querySelectorAll('[data-committee-edit]').forEach(button => {
    button.onclick = () => editCommitteeMember(button.dataset.committeeEdit);
  });
  $('committeeManagementList').querySelectorAll('[data-committee-toggle]').forEach(button => {
    button.onclick = () => toggleCommitteeMember(button.dataset.committeeToggle);
  });
  $('saveCommittee').onclick = saveCommitteeMember;
  $('committeePhotoFile').onchange = () => {
    const file = $('committeePhotoFile').files?.[0], preview = $('committeePhotoPreview');
    if (!file) { preview.hidden = true; preview.innerHTML = ''; return; }
    if (!['image/jpeg','image/png','image/webp'].includes(file.type) || file.size > 2 * 1024 * 1024) {
      $('committeePhotoFile').value = ''; preview.hidden = true; preview.innerHTML = '';
      return message('ছবি JPG/PNG/WEBP হতে হবে এবং ২ MB-এর বেশি নয়।', true);
    }
    const reader = new FileReader();
    reader.onload = () => { preview.hidden = false; preview.innerHTML = '<img class="committee-member-photo" src="' + safe(reader.result) + '" alt="ছবির প্রিভিউ">'; };
    reader.readAsDataURL(file);
  };
  $('cancelCommitteeEdit').onclick = resetCommitteeForm;
}

function editCommitteeMember(id) {
  const member = committeeMembers.find(m => m.id === id);
  if (!member) return;
  $('committeeEditId').value = id;
  $('committeeType').value = member.committeeType;
  $('committeeName').value = member.name || '';
  $('committeePosition').value = member.position || '';
  $('committeeMedia').value = member.mediaName || '';
  $('committeePhone').value = committeeContacts[id] || '';
  $('committeeSortOrder').value = Number(member.sortOrder || 0);
  $('committeePhotoFile').value = '';
  $('committeePhotoPreview').hidden = !member.committeePhoto;
  $('committeePhotoPreview').innerHTML = member.committeePhoto ? '<img class="committee-member-photo" src="' + safe(member.committeePhoto) + '" alt="বর্তমান কমিটির ছবি">' : '';
  $('saveCommittee').textContent = 'পরিবর্তন সংরক্ষণ';
  $('cancelCommitteeEdit').hidden = false;
  $('committeeName').focus();
}

function resetCommitteeForm() {
  $('committeeEditId').value = '';
  $('committeeType').value = 'executive';
  $('committeeName').value = '';
  $('committeePosition').value = '';
  $('committeeMedia').value = '';
  $('committeePhone').value = '';
  $('committeeSortOrder').value = '0';
  $('committeePhotoFile').value = '';
  $('committeePhotoPreview').hidden = true;
  $('committeePhotoPreview').innerHTML = '';
  $('saveCommittee').textContent = 'কমিটির তথ্য সংরক্ষণ';
  $('cancelCommitteeEdit').hidden = true;
}

async function saveCommitteeMember() {
  const id = $('committeeEditId').value;
  const photoFile = $('committeePhotoFile').files?.[0];
  if (photoFile && (!['image/jpeg','image/png','image/webp'].includes(photoFile.type) || photoFile.size > 2 * 1024 * 1024)) return message('ছবি JPG/PNG/WEBP হতে হবে এবং ২ MB-এর বেশি নয়।', true);
  const name = $('committeeName').value.trim();
  const position = $('committeePosition').value.trim();
  const committeeType = $('committeeType').value;
  const mediaName = $('committeeMedia').value.trim();
  const phone = $('committeePhone').value.trim();
  const sortOrder = Number($('committeeSortOrder').value);

  if (!name || !position || !['executive', 'advisory'].includes(committeeType)) {
    return message('নাম, পদবি ও কমিটির ধরন সঠিকভাবে দিন।', true);
  }
  if (!Number.isInteger(sortOrder) || sortOrder < 0 || sortOrder > 10000) {
    return message('প্রদর্শনের ক্রম ০ থেকে ১০০০০-এর মধ্যে পূর্ণসংখ্যা হতে হবে।', true);
  }

  try {
    const batch = writeBatch(db);
    const now = serverTimestamp();
    const userId = auth.currentUser.uid;
    const oldMember = id ? committeeMembers.find(m => m.id === id) : null;
    const committeePhoto = photoFile ? await compressHomepagePhoto(photoFile) : (oldMember?.committeePhoto || '');
    const linkedMember = allMembers.find(member => member.status === 'approved' && String(member.fullName || '').trim() === name);
    const founderFields = linkedMember?.isFounder === true && linkedMember.foundingPosition
      ? { isFounder: true, foundingPosition: linkedMember.foundingPosition }
      : { isFounder: false, foundingPosition: '' };
    if (id) {
      batch.update(doc(db, 'committeeMembers', id), {
        committeeType, name, position, mediaName, sortOrder, committeePhoto, ...founderFields,
        updatedAt: now, updatedBy: userId
      });
      if (Object.prototype.hasOwnProperty.call(committeeContacts, id)) {
        batch.update(doc(db, 'committeeContacts', id), {
          phone, updatedAt: now, updatedBy: userId
        });
      } else {
        batch.set(doc(db, 'committeeContacts', id), {
          phone, createdAt: now, createdBy: userId
        });
      }
    } else {
      const memberRef = doc(collection(db, 'committeeMembers'));
      batch.set(memberRef, {
        committeeType, name, position, mediaName, sortOrder, committeePhoto, ...founderFields,
        active: true, createdAt: now, createdBy: userId
      });
      batch.set(doc(db, 'committeeContacts', memberRef.id), {
        phone, createdAt: now, createdBy: userId
      });
    }
    await batch.commit();
    message(id ? 'কমিটির তথ্য সংশোধন হয়েছে।' : 'নতুন কমিটির সদস্য যোগ হয়েছে।');
    resetCommitteeForm();
    await renderAdmin();
  } catch (e) {
    message(errorText(e), true);
  }
}

async function toggleCommitteeMember(id) {
  const member = committeeMembers.find(m => m.id === id);
  if (!member) return;
  const action = member.active ? 'নিষ্ক্রিয়' : 'আবার প্রকাশ';
  if (!confirm(`এই কমিটির সদস্যকে ${action} করতে চান?`)) return;
  try {
    await updateDoc(doc(db, 'committeeMembers', id), {
      active: !member.active,
      updatedAt: serverTimestamp(),
      updatedBy: auth.currentUser.uid
    });
    message(member.active ? 'কমিটির সদস্যের প্রকাশনা বন্ধ হয়েছে।' : 'কমিটির সদস্য আবার প্রকাশ হয়েছে।');
    await renderAdmin();
  } catch (e) {
    message(errorText(e), true);
  }
}

// ID card admin list and review actions
async function renderIdCardManagement() {
  const host = $('idCardManagement');
  try {
    const snapshot = await getDocs(collection(db, 'idCardRequests'));
    const requests = snapshot.docs.map(d => ({ id: d.id, ...d.data() }))
      .sort((x, y) => (y.createdAt?.seconds || 0) - (x.createdAt?.seconds || 0));
    const rows = requests.map(r => `
      <div class="profilebox">
        ${r.photoData ? '<img class="id-card-photo" src="' + safe(r.photoData) + '" alt="সদস্যের আপলোড করা ছবি">' : ''}
        <b>${safe(r.memberName)} — ${safe(r.memberNo)}</b>
        <p>ধরন: ${r.requestType === 'correction' ? 'সংশোধন' : 'নতুন কার্ড'}</p>
        <p>মোবাইল: ${safe(r.phone)} | NID: ${safe(r.nidNumber || 'উল্লেখ নেই')}</p>
        <p>গণমাধ্যম: ${safe(r.mediaName || '')}</p>
        ${r.correctionReason ? '<p>সংশোধনের কারণ: ' + safe(r.correctionReason) + '</p>' : ''}
        <p>অবস্থা: ${r.status === 'approved' ? 'অনুমোদিত' : r.status === 'rejected' ? 'প্রত্যাখ্যাত' : 'অপেক্ষমাণ'}</p>
        ${r.status === 'pending' ? '<button type="button" class="primary" data-card-review="approved" data-request-id="' + safe(r.id) + '">অনুমোদন ও কার্ড ইস্যু</button> <button type="button" class="secondary" data-card-review="rejected" data-request-id="' + safe(r.id) + '">প্রত্যাখ্যান</button>' : ''}
        ${r.status === 'approved' ? '<p>ইস্যু: ' + safe(r.issueDate) + ' | মেয়াদ: ' + safe(r.expiryDate) + '</p>' : ''}
      </div>
    `);
    const settingsSnap = await getDoc(doc(db, 'siteSettings', 'idCard'));
    const settings = settingsSnap.exists() ? settingsSnap.data() : {};
    host.innerHTML = `
      <div class="profilebox id-card-signature-settings">
        <b>আইডি কার্ডে সভাপতি/সাধারণ সম্পাদকের স্বাক্ষর</b>
        <p class="hint">স্বাক্ষরের ছবি কার্ডের নিচের নির্ধারিত জায়গার অনুপাতে স্বয়ংক্রিয়ভাবে মাপ ঠিক করে দেখানো হবে। JPG, PNG বা WEBP; সর্বোচ্চ ২ MB।</p>
        ${settings.signaturePhoto ? '<img class="id-card-signature-preview" src="' + safe(settings.signaturePhoto) + '" alt="বর্তমান স্বাক্ষরের ছবি">' : '<p class="hint">এখনো কোনো স্বাক্ষরের ছবি আপলোড করা হয়নি।</p>'}
        <label>স্বাক্ষরের ছবি আপলোড <input id="idCardSignatureFile" type="file" accept="image/jpeg,image/png,image/webp"></label>
        <button class="primary" id="saveIdCardSignature" type="button">স্বাক্ষর সংরক্ষণ</button>
        <span id="idCardSignatureStatus" class="hint"></span>
      </div>
      <h4>সদস্যদের আইডি কার্ড আবেদন</h4>
      ${rows.length ? rows.join('') : '<p class="empty">কোনো আইডি কার্ডের আবেদন নেই।</p>'}
    `;
    $('saveIdCardSignature').onclick = async () => {
      const file = $('idCardSignatureFile').files?.[0];
      if (!file) return message('প্রথমে স্বাক্ষরের ছবি নির্বাচন করুন।', true);
      if (!['image/jpeg','image/png','image/webp'].includes(file.type) || file.size > 2 * 1024 * 1024) return message('JPG, PNG বা WEBP ছবি দিন; সর্বোচ্চ ২ MB।', true);
      try {
        const signaturePhoto = await compressHomepagePhoto(file);
        await setDoc(doc(db, 'siteSettings', 'idCard'), { signaturePhoto, updatedAt: serverTimestamp(), updatedBy: auth.currentUser.uid }, { merge: true });
        $('idCardSignatureStatus').textContent = 'স্বাক্ষরের ছবি সংরক্ষিত হয়েছে।';
        await renderIdCardManagement();
        message('আইডি কার্ডের স্বাক্ষর সংরক্ষিত হয়েছে।');
      } catch (error) { message(errorText(error), true); }
    };
    host.querySelectorAll('[data-card-review]').forEach(button => {
      button.onclick = () => reviewIdCardRequest(button.dataset.requestId, button.dataset.cardReview);
    });
  } catch (error) {
    host.textContent = 'আইডি কার্ডের আবেদন লোড করা যায়নি। ' + errorText(error);
  }
}

async function reviewIdCardRequest(requestId, status) {
  if (!['approved', 'rejected'].includes(status)) return;
  try {
    const approved = status === 'approved';
    const date = today();
    await updateDoc(doc(db, 'idCardRequests', requestId), {
      status,
      issueDate: approved ? date : '',
      expiryDate: approved ? currentYear() + '-12-31' : '',
      reviewedAt: serverTimestamp(),
      reviewedBy: auth.currentUser.uid,
      adminNote: ''
    });
    message(approved ? 'আইডি কার্ড অনুমোদন ও ইস্যু হয়েছে।' : 'আবেদন প্রত্যাখ্যান করা হয়েছে।');
    await renderIdCardManagement();
  } catch (error) { message(errorText(error), true); }
}

// Financial report
function renderFinancialReports() {
  const total = allPayments.reduce((s, p) => s + Number(p.amount || 0), 0);
  const thisMonthPayments = allPayments.filter(
    p => Number(p.month) === currentMonth() && Number(p.year) === currentYear()
  );
  const monthTotal = thisMonthPayments.reduce((s, p) => s + Number(p.amount || 0), 0);

  $('financialReports').innerHTML = `
    <div class="profilebox">
      <p>সর্বমোট জমা: <b>${money(total)}</b></p>
      <p>চলতি মাসে জমা: <b>${money(monthTotal)}</b></p>
      <p>চলতি মাসের লেনদেন: ${thisMonthPayments.length.toLocaleString('bn-BD')}টি</p>
    </div>
    <button class="secondary" id="printReport" type="button">রিপোর্ট প্রিন্ট করুন</button>
    <button class="primary" id="downloadPortalBackup" type="button">সম্পূর্ণ ডেটা ব্যাকআপ ডাউনলোড</button>
    <p class="hint">ব্যাকআপ ফাইলে সদস্যদের ব্যক্তিগত তথ্য ও আইডি/নোটিশের ছবি বা PDF থাকতে পারে। নিরাপদ স্থানে সংরক্ষণ করুন। এটি স্বয়ংক্রিয় Restore নয়।</p>
    <div id="backupStatus" class="hint"></div>
  `;

  $('printReport').onclick = () => window.print();
  $('downloadPortalBackup').onclick = exportPortalBackup;
}

async function exportPortalBackup() {
  const status = $('backupStatus');
  const button = $('downloadPortalBackup');
  try {
    if (!auth.currentUser || !await isAdmin(auth.currentUser.uid)) {
      throw new Error('শুধু অনুমোদিত অ্যাডমিন ব্যাকআপ তৈরি করতে পারবেন।');
    }
    button.disabled = true;
    status.textContent = 'ডেটা সংগ্রহ করে ব্যাকআপ তৈরি হচ্ছে...';
    const names = [
      'members', 'payments', 'duesSettings', 'memberHistory',
      'idCardRequests', 'notices', 'noticeFiles', 'committeeMembers',
      'committeeContacts', 'renewalApplications', 'memberDirectory',
      'siteSettings', 'admins'
    ];
    const snapshots = await Promise.all(names.map(name => getDocs(collection(db, name))));
    const collections = {};
    snapshots.forEach((snapshot, index) => {
      collections[names[index]] = snapshot.docs.map(item => ({
        id: item.id,
        data: item.data()
      }));
    });
    const backup = {
      metadata: {
        projectId: firebaseConfig.projectId,
        schemaVersion: 1,
        exportedAt: new Date().toISOString(),
        collectionCount: names.length,
        documentCount: Object.values(collections).reduce((sum, rows) => sum + rows.length, 0),
        restoreNote: 'JSON export only; restore must be implemented and tested separately.'
      },
      collections
    };
    const json = JSON.stringify(backup, null, 2);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    anchor.href = url;
    anchor.download = 'reporters-unity-baghaichhari-backup-' + stamp + '.json';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    status.textContent = 'ব্যাকআপ ফাইল তৈরি হয়েছে। মোট ' + backup.metadata.documentCount.toLocaleString('bn-BD') + 'টি ডকুমেন্ট।';
    message('ডেটা ব্যাকআপ ডাউনলোড শুরু হয়েছে। ফাইলটি নিরাপদ স্থানে রাখুন।');
  } catch (error) {
    status.textContent = errorText(error);
    message(errorText(error), true);
  } finally {
    button.disabled = false;
  }
}

// Load public homepage and committee sections without requiring login.
loadPublicCommittee();
loadHomepageSettings();

// Authentication state
onAuthStateChanged(auth, user => {
  if (user) {
    renderUser(user).catch(e => message(errorText(e), true));
  } else {
    $('auth').hidden = false;
    $('dashboard').hidden = true;
    $('memberArea').hidden = true;
    $('memberPortalNav').hidden = true;
    $('adminArea').hidden = true;
    $('adminPortalNav').hidden = true;
  }
});

// Service worker
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js')
      .catch(err => console.error('Service worker error:', err));
  });
}