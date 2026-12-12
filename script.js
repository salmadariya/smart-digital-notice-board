import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";

import {
  getAuth,
  signInWithEmailAndPassword,
  onAuthStateChanged,
  signOut
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";

import {
  getFirestore,
  collection,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
  onSnapshot,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

// 1. Firebase project configuration
const firebaseConfig = {
  apiKey: "AIzaSyDmtexsCaqEl1VC23J0r9DQswOreTBPOO0",
  authDomain: "digital-notice-board-be939.firebaseapp.com",
  projectId: "digital-notice-board-be939",
  storageBucket: "digital-notice-board-be939.appspot.com",
  messagingSenderId: "1041660951366",
  appId: "1:1041660951366:web:e46f827d7d41fa1be5c347",
  measurementId: "G-Q660M61XVX"
};

// 2. Enter your Firebase admin account's User UID
const ADMIN_UID = "Opmgg1BcGlZgIRIg8dIyDYPgwJJ3";

// 3. Initialize Firebase
const firebaseApp = initializeApp(firebaseConfig);
const auth = getAuth(firebaseApp);
const db = getFirestore(firebaseApp);

// 4. Find website elements
const $ = (id) => document.getElementById(id);

const loginSection = $("loginSection");
const loginForm = $("loginForm");
const loginStatus = $("loginStatus");
const dashboard = $("adminDashboard");
const adminInfo = $("adminInfo");
const titleInput = $("noticeTitle");
const messageInput = $("noticeMessage");
const publishButton = $("publishButton");
const logoutButton = $("logoutButton");
const noticesList = $("noticesList");
const status = $("status");

let stopListening = null;
let notices = [];

// 5. Admin login
loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  const email = $("adminEmail").value.trim();
  const password = $("adminPassword").value;

  loginStatus.textContent = "Signing in...";

  try {
    const result = await signInWithEmailAndPassword(
      auth,
      email,
      password
    );

    if (result.user.uid !== ADMIN_UID) {
      await signOut(auth);
      loginStatus.textContent =
        "Access denied. This account is not an authorized admin.";
      return;
    }

    loginStatus.textContent = "";
  } catch (error) {
    loginStatus.textContent = "Login failed. Check your email and password.";
    console.error("Login error:", error.code);
  }
});

// 6. Watch login state
onAuthStateChanged(auth, (user) => {
  if (stopListening) {
    stopListening();
    stopListening = null;
  }

  const isAdmin = Boolean(user && user.uid === ADMIN_UID);

  loginSection.hidden = isAdmin;
  dashboard.hidden = !isAdmin;

  if (!user) {
    loginStatus.textContent = "Please log in to continue.";
    return;
  }

  if (!isAdmin) {
    loginStatus.textContent = "Access denied.";
    signOut(auth);
    return;
  }

  adminInfo.textContent = "Logged in as " + user.email;
  loginStatus.textContent = "";

  loadNotices();
});

// 7. Load notices from Firestore
function loadNotices() {
  status.textContent = "Loading notices...";

  const noticesRef = collection(db, "notices");

  stopListening = onSnapshot(
    noticesRef,
    (snapshot) => {
      notices = snapshot.docs.map((item) => ({
        id: item.id,
        ...item.data()
      }));

      // Sort by display order, then newest first.
      notices.sort((a, b) => {
        const orderA = Number.isFinite(a.displayOrder)
          ? a.displayOrder : 999999;
        const orderB = Number.isFinite(b.displayOrder)
          ? b.displayOrder : 999999;

        if (orderA !== orderB) return orderA - orderB;

        const timeA = a.createdAt?.toMillis?.() ?? 0;
        const timeB = b.createdAt?.toMillis?.() ?? 0;
        return timeB - timeA;
      });

      renderNotices();
      status.textContent = "";
    },
    (error) => {
      status.textContent =
        "Could not load notices. Check Firestore security rules.";
      console.error("Firestore read error:", error.code);
    }
  );
}

// 8. Show notice history
function renderNotices() {
  noticesList.replaceChildren();

  if (notices.length === 0) {
    const empty = document.createElement("p");
    empty.textContent = "No notices published yet.";
    noticesList.appendChild(empty);
    return;
  }

  notices.forEach((notice) => {
    const card = document.createElement("article");
    card.className = "notice-card";

    const heading = document.createElement("h3");
    heading.textContent = notice.title || "Untitled notice";

    const message = document.createElement("p");
    message.textContent = notice.message || "";

    const date = document.createElement("small");
    const timestamp = notice.createdAt?.toDate?.();
    date.textContent = timestamp
      ? "Published: " + timestamp.toLocaleString()
      : "Published date unavailable";

    const active = document.createElement("p");
    active.textContent = notice.isActive === false
      ? "Status: Inactive"
      : "Status: Active";

    const editButton = document.createElement("button");
    editButton.textContent = "Edit";
    editButton.className = "edit-button";
    editButton.addEventListener("click", () => editNotice(notice));

    const toggleButton = document.createElement("button");
    toggleButton.textContent =
      notice.isActive === false ? "Activate" : "Deactivate";
    toggleButton.addEventListener("click", () => toggleNotice(notice));

    const deleteButton = document.createElement("button");
    deleteButton.textContent = "Delete";
    deleteButton.className = "delete-button";
    deleteButton.addEventListener("click", () => removeNotice(notice));

    const actions = document.createElement("div");
    actions.className = "notice-actions";
    actions.append(editButton, toggleButton, deleteButton);

    card.append(heading, message, date, active, actions);
    noticesList.appendChild(card);
  });
}

// 9. Publish a notice
publishButton.addEventListener("click", async () => {
  if (auth.currentUser?.uid !== ADMIN_UID) {
    status.textContent = "Please log in as the authorized admin.";
    return;
  }

  const title = titleInput.value.trim();
  const message = messageInput.value.trim();

  if (!title || !message) {
    status.textContent = "Enter both a title and a message.";
    return;
  }

  publishButton.disabled = true;
  status.textContent = "Publishing...";

  try {
    await addDoc(collection(db, "notices"), {
      title,
      message,
      isActive: true,
      displayOrder: Date.now(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });

    titleInput.value = "";
    messageInput.value = "";
    status.textContent = "Notice published successfully.";
  } catch (error) {
    status.textContent = "Could not publish. Check Firestore rules.";
    console.error("Publish error:", error.code);
  } finally {
    publishButton.disabled = false;
  }
});

// 10. Edit a notice
async function editNotice(notice) {
  const newTitle = prompt("Edit notice title:", notice.title);
  if (newTitle === null) return;

  const newMessage = prompt("Edit notice message:", notice.message);
  if (newMessage === null) return;

  if (!newTitle.trim() || !newMessage.trim()) {
    status.textContent = "Title and message cannot be empty.";
    return;
  }

  try {
    await updateDoc(doc(db, "notices", notice.id), {
      title: newTitle.trim(),
      message: newMessage.trim(),
      updatedAt: serverTimestamp()
    });

    status.textContent = "Notice updated successfully.";
  } catch (error) {
    status.textContent = "Could not edit notice. Check database access.";
    console.error("Edit error:", error.code);
  }
}

// 11. Activate or deactivate a notice
async function toggleNotice(notice) {
  try {
    await updateDoc(doc(db, "notices", notice.id), {
      isActive: notice.isActive === false,
      updatedAt: serverTimestamp()
    });

    status.textContent = "Notice status updated.";
  } catch (error) {
    status.textContent = "Could not update notice status.";
    console.error("Status update error:", error.code);
  }
}

// 12. Delete a notice
async function removeNotice(notice) {
  if (!confirm("Are you sure you want to delete this notice?")) {
    return;
  }

  try {
    await deleteDoc(doc(db, "notices", notice.id));
    status.textContent = "Notice deleted successfully.";
  } catch (error) {
    status.textContent = "Could not delete notice. Check database access.";
    console.error("Delete error:", error.code);
  }
}

// 13. Log out
logoutButton.addEventListener("click", async () => {
  try {
    await signOut(auth);
  } catch (error) {
    status.textContent = "Could not log out.";
    console.error("Logout error:", error.code);
  }
});
