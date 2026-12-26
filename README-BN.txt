RUB সদস্য পোর্টাল — Firebase Spark (Free) সংস্করণ

এই প্যাকেজটি Firebase Authentication ও Cloud Firestore ব্যবহার করা একটি প্রাথমিক ওয়েব/PWA সোর্স। এটি APK নয় এবং এখনো লাইভ ডেপ্লয় করা হয়নি।

Firebase প্রকল্প:
project_id: reporter-s-unity-baghaichhari
Android package (পরবর্তী APK packaging-এর জন্য): com.rub.baghaichhari

ফ্রি প্ল্যানের সীমাবদ্ধতা:
- এই প্রকল্পে Cloud Storage চালু করতে Billing/Blaze চাইছে। তাই এই সংস্করণে PDF/ছবি অনলাইন আপলোড নেই।
- আবেদনকারী একাডেমিক সনদ, মিডিয়া আইডি, PID সনদ, NID ও পাসপোর্ট ছবি সরাসরি সংগঠনের অনুমোদিত দায়িত্বশীলের কাছে জমা দেবেন।
- NID/ব্যক্তিগত নথি Firestore-এ Base64 হিসেবে রাখা হয়নি; এটি নিরাপদ নয় এবং Firestore document size limit-ও আছে।

সেটআপ:
১) app.js-এ Firebase config ইতিমধ্যে সরবরাহকৃত google-services.json অনুযায়ী বসানো।
২) Firebase Console > Firestore Database > Rules-এ firestore.rules প্রকাশ করুন।
৩) Authentication-এ Email/Password চালু রাখুন।
৪) Authentication > Users থেকে সভাপতির UID কপি করুন।
৫) Firestore-এ admins collection-এ UID-কে document ID করে {"active": true, "role": "president"} ডকুমেন্ট তৈরি করুন।
৬) সাধারণ সম্পাদকের ইমেইল পরে পাওয়া গেলে Authentication-এ account তৈরি করে একইভাবে admins-এ {"active": true, "role": "general_secretary"} যুক্ত করুন।

গুরুত্বপূর্ণ:
- admins ডকুমেন্ট তৈরি না হওয়া পর্যন্ত কাউকে অ্যাডমিন ক্ষমতা দেওয়া হবে না।
- Rules প্রকাশের আগে/পরে কোনো অবস্থাতেই Test mode বা public read/write চালু করবেন না।
- এই সংস্করণে নিবন্ধন আবেদন, ৫০০ শব্দের কারণ, ব্যক্তিগত তথ্য, পূর্বের সংগঠন ও রেফারেন্স সংরক্ষণের ফর্ম আছে।
- সদস্য নম্বর, নবায়ন, চাঁদা, রশিদ, QR যাচাই এবং PDF কার্ড পরবর্তী পর্যায়ে যুক্ত ও পরীক্ষা করতে হবে।
- Production ব্যবহারের আগে নিরাপত্তা পরীক্ষা, hosting এবং Android APK build প্রয়োজন।
