// The only file that loads Firebase, at one fixed version.
export { initializeApp } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js';
export {
  getAuth, onAuthStateChanged, signOut,
  createUserWithEmailAndPassword, signInWithEmailAndPassword, sendPasswordResetEmail, sendEmailVerification,
  signInWithPopup, linkWithCredential, GoogleAuthProvider, OAuthProvider,
  EmailAuthProvider, reauthenticateWithCredential, reauthenticateWithPopup, deleteUser,
  linkWithPopup, unlink, updatePassword, verifyBeforeUpdateEmail,
  setPersistence, browserLocalPersistence, browserSessionPersistence,
} from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js';
export {
  getFirestore, doc, collection, query, where, getDoc, getDocs, setDoc, deleteDoc, writeBatch, serverTimestamp,
} from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore-lite.js';
