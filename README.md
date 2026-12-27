# MediTrack

A medicine tracker in English and Bangla: dose schedule, reminders, stock and refills, adherence history, and medicines for family members.

It is plain HTML, CSS and JavaScript. There is no build step and no server.

Made by **S M Sadman Al Siam**, Department of CSE, Daffodil International University.

## Run it

```bash
python3 -m http.server 8000
```

Open http://localhost:8000. To host it, serve these files over **https**; accounts need a secure page (`localhost` also works).

## Install it as an app

**Android:** download [MediTrack.apk](https://github.com/Sadmansia88/meditrack/releases/latest/download/MediTrack.apk) and open it. This version reminds you even when the app is closed.

**Without a download:** open the hosted page on a phone. On Android, tap **Install MediTrack**. On iPhone, open it in Safari and choose Share, then Add to Home Screen. It then opens from its own icon and works offline.

## Files

| File | What it holds |
| --- | --- |
| `index.html` | Page shell and styles |
| `app.js` | Accounts, storage, schedule engine, reminders, screens |
| `medicines.json` | Medicine names, forms, generics, manufacturers and strengths |
| `medicines.js` | Common brands to rank first, and Bangla spellings |
| `tools/build_medicines.py` | Builds `medicines.json` from the dataset |
| `pwa.js`, `sw.js`, `manifest.webmanifest`, `icons/` | Install, offline use and notifications |
| `mobile/`, `.github/workflows/android.yml` | Android app, built on GitHub at each push |
| `strings.js` | Every visible string, as `key: [English, Bangla]` |

## Accounts

- Sign up, log in, log out, and reset a forgotten password with a recovery code.
- Each account's data is encrypted (AES-GCM) with a key unlocked by the password (PBKDF2). The password and recovery code are never stored.
- When you host it yourself, accounts and data live in the browser's `localStorage`. **An account does not open on another device or browser.** Clearing browser data deletes it. Settings can save an encrypted backup file, which restores the account on another device.
- Losing both the password and the recovery code means the data can't be recovered.
- Emails are not verified and nothing is emailed.

## Medicine suggestions

Typing two letters, in English or Bangla, suggests medicines with a picture, form, generic and manufacturer. Your own medicines come first. Picking one fills in the name, form and generic. It never fills in a strength or dose; those come from the prescription.

`medicines.json` holds about 18,000 entries adapted from **BDDrugBank: A curated corpus of 24,725 medicines marketed in Bangladesh** (https://zenodo.org/records/20749707, CC BY 4.0), a September 2025 snapshot of medex.com.bd.

Changes made: only names, forms, generics, manufacturers and strengths are kept; products differing only in strength are merged; devices and hospital-only drips are removed; seven strengths with clear unit errors (mg for mcg and similar) are left out. Other errors in the source may remain, so always check against the pack.

To rebuild it: `python3 tools/build_medicines.py medex_merged.csv medicines.json`

## Medicine pictures

Typing a name draws a pack with that name on it, and the form (tablet, syrup, inhaler and so on) is guessed from the name. A photo you added earlier for the same medicine is reused. These are drawings on purpose: a stock photo could show a different maker's tablet.

## Limits

- In the browser version, reminders ring only while the app is open or still running in the background. The Android app reminds you when closed, for two weeks after you last opened it. Don't rely on them for critical doses.
- Family updates are copied and sent by hand. There is no live sharing.
- MediTrack keeps records. It does not give medical advice.

Syncing between devices, email verification, live family sharing and locked-phone alerts need a backend and a native app.
