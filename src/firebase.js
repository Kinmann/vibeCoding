import { initializeApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";
import { getAuth, GoogleAuthProvider } from "firebase/auth";

// Firebase configuration (Actual config from Firebase Console)
const firebaseConfig = {
  apiKey: "AIzaSyDriRqjMOYFbvmgBxidNoCEU23QGYugGCs",
  authDomain: "antigravity-dd7c2.firebaseapp.com",
  projectId: "antigravity-dd7c2",
  storageBucket: "antigravity-dd7c2.firebasestorage.app",
  messagingSenderId: "149534308464",
  appId: "1:149534308464:web:33e743a318dd8394511cb5",
  measurementId: "G-BEYLVVGNQ0"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
