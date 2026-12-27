# MediTrack

A medicine tracker in English and Bangla: dose schedule, reminders, stock and refills, adherence history, and medicines for family members.

It is plain HTML, CSS and JavaScript. There is no build step and no server.

## Run it

```bash
python3 -m http.server 8000
```

Open http://localhost:8000. To host it, serve these files over **https**; accounts need a secure page (`localhost` also works).

## Files

| File | What it holds |
| --- | --- |
| `index.html` | Page shell and styles |
| `app.js` | Accounts, storage, schedule engine, reminders, screens |
| `medicines.js` | Built-in medicine names, forms, generics and strengths |
| `strings.js` | Every visible string, as `key: [English, Bangla]` |

## Accounts

- Sign up, log in, log out, and reset a forgotten password with a recovery code.
- Each account's data is encrypted (AES-GCM) with a key unlocked by the password (PBKDF2). The password and recovery code are never stored.
- When you host it yourself, accounts and data live in the browser's `localStorage`. **An account does not open on another device or browser.** Clearing browser data deletes it.
- Losing both the password and the recovery code means the data can't be recovered.
- Emails are not verified and nothing is emailed.

## Medicine suggestions

Typing two letters suggests medicines, each with a picture. Your own medicines come first. Picking one fills in the name, form and generic. It never fills in a strength or dose; those come from the prescription.

The list in `medicines.js` covers common Bangladeshi brands and is not complete. Its sources are named at the top of the file. A blank generic or strength means it was not confirmed. To add a medicine, add a line: `Brand|form|generic|strengths`.

## Medicine pictures

Typing a name draws a pack with that name on it, and the form (tablet, syrup, inhaler and so on) is guessed from the name. A photo you added earlier for the same medicine is reused. These are drawings on purpose: a stock photo could show a different maker's tablet.

## Limits

- Reminders ring only while the page is open. Don't rely on them for critical doses.
- Family updates are copied and sent by hand. There is no live sharing.
- MediTrack keeps records. It does not give medical advice.

Syncing between devices, email verification, live family sharing and locked-phone alerts need a backend and a native app.
