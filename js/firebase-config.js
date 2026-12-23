// The site's Firebase project (console.firebase.google.com > Project settings > Your apps > Web app).
// These values are public by design: they only say which project to talk to. Never put a secret here
// (the Microsoft client secret belongs in the Firebase console, not in this file).
export const firebaseConfig = {
  apiKey: 'AIzaSyBZqG3xi241ae_PSPkEURZXnqBrRQ3oAAQ',
  authDomain: 'frimvo.firebaseapp.com',
  projectId: 'frimvo',
  appId: '1:708492037360:web:4dea9841c0b53af910c635',
};

// Set to true once Microsoft is turned on in the Firebase console; until then its button stays hidden.
export const microsoftReady = false;

export const accountsReady = Boolean(firebaseConfig.apiKey && firebaseConfig.authDomain);
