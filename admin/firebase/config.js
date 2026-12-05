import { initializeApp } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyB0UzbsykqLcrhEUWvc5NzpTJ0M3-0JB1s",
  authDomain: "madneshwar-track.firebaseapp.com",
  projectId: "madneshwar-track",
  storageBucket: "madneshwar-track.firebasestorage.app",
  messagingSenderId: "888424612949",
  appId: "1:888424612949:web:8275713b3500846c9080dc",
  measurementId: "G-DPCX51XQKV"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

export { auth, db };
