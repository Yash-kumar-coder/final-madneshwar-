import { auth } from './config.js';
import { signInWithEmailAndPassword, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-auth.js";

// Login function
export const loginUser = async (email, password) => {
  try {
    const userCredential = await signInWithEmailAndPassword(auth, email, password);
    return { success: true, user: userCredential.user };
  } catch (error) {
    return { success: false, error: error.message };
  }
};

// Logout function
export const logoutUser = async () => {
  try {
    await signOut(auth);
    window.location.href = 'index.html';
  } catch (error) {
    console.error("Error signing out: ", error);
  }
};

// Auth listener
export const checkAuth = (onAuthenticated, onUnauthenticated) => {
  return onAuthStateChanged(auth, (user) => {
    if (user) {
      if (onAuthenticated) onAuthenticated(user);
    } else {
      if (onUnauthenticated) onUnauthenticated();
    }
  });
};
