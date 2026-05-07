import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.5/firebase-app.js";
import {
  createUserWithEmailAndPassword,
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile
} from "https://www.gstatic.com/firebasejs/10.12.5/firebase-auth.js";
import {
  addDoc,
  arrayUnion,
  collection,
  doc,
  getFirestore,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where
} from "https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore.js";

// This app is kept as a plain static website. Because there is no build step,
// the code uses React.createElement directly instead of JSX.
const { useEffect, useRef, useState } = React;
const makeElement = React.createElement;
const root = ReactDOM.createRoot(document.getElementById("root"));

const profileFallback = "Chat Friend";
const stickerColors = ["#17201d", "#127c7c", "#d85d35", "#e4a72d", "#ffffff", "#6a4bc3"];

// ---------- Small Helper Functions ----------

function Icon({ name }) {
  return makeElement("i", { className: "icon", "data-lucide": name, "aria-hidden": "true" });
}

function joinClassNames(...names) {
  const realNames = [];
  for (const name of names) {
    if (name) realNames.push(name);
  }
  return realNames.join(" ");
}

function hasFirebaseConfig(config) {
  return Boolean(
    config &&
      config.apiKey &&
      config.projectId &&
      !String(config.apiKey).startsWith("PASTE_") &&
      !String(config.projectId).startsWith("PASTE_")
  );
}

function getSimpleErrorMessage(error) {
  const code = error?.code || "";
  const text = error?.message || String(error || "Unknown error");
  const cleanMessage = text.replace(/^Firebase:\s*/i, "").replace(/\s*\(auth\/.*\)\.?$/i, "").trim();
  if (code === "auth/unauthorized-domain") {
    return "Google sign in failed: this Hosting domain is not in Firebase Authentication authorized domains.";
  }
  if (code === "auth/popup-closed-by-user") {
    return "Google sign in was canceled before finishing.";
  }
  if (code === "auth/popup-blocked") {
    return "Google sign in popup was blocked by the browser.";
  }
  if (code) {
    return `${cleanMessage || "Firebase error"} (${code})`;
  }
  return cleanMessage || "Unknown error.";
}

function cleanText(text) {
  return String(text || "").trim();
}

function makeSearchText(message) {
  const parts = [];
  if (message.body) parts.push(message.body);
  if (message.senderName) parts.push(message.senderName);
  if (message.type) parts.push(message.type);
  return parts.join(" ").toLowerCase();
}

function getDisplayName(user, profile) {
  return cleanText(profile?.username) || cleanText(user?.displayName) || cleanText(profile?.email) || cleanText(user?.email) || profileFallback;
}

function getEmailText(user, profile) {
  return cleanText(profile?.email) || cleanText(user?.email);
}

function avatarLetter(name) {
  return cleanText(name).slice(0, 1).toUpperCase() || "C";
}

function timestampMillis(value) {
  if (!value) return 0;
  if (typeof value.toMillis === "function") return value.toMillis();
  if (value instanceof Date) return value.getTime();
  return Number(value) || 0;
}

function formatClock(value) {
  const ms = timestampMillis(value);
  if (!ms) return "sending";
  return new Date(ms).toLocaleString("zh-TW", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit"
  });
}

function getRoomMemberNames(room, usersById) {
  const names = [];
  const memberIds = room.memberIds || [];
  for (const uid of memberIds) {
    const person = usersById[uid];
    if (person?.username) {
      names.push(person.username);
    } else if (person?.email) {
      names.push(person.email);
    } else {
      names.push(uid.slice(0, 6));
    }
  }
  return names.join(", ");
}

function makeDefaultRoomTitle(selectedIds, allUsers, currentUid) {
  const names = [];
  for (const uid of selectedIds) {
    if (uid === currentUid) continue;
    const person = allUsers.find((item) => item.id === uid);
    if (person?.username) {
      names.push(person.username);
    } else if (person?.email) {
      names.push(person.email);
    }
  }
  return names.length ? names.join(", ") : "New chat";
}

function saveBasicUserProfile(db, authUser, extra = {}) {
  const username = cleanText(extra.username) || cleanText(authUser.displayName) || cleanText(authUser.email?.split("@")[0]) || profileFallback;
  return setDoc(
    doc(db, "users", authUser.uid),
    {
      uid: authUser.uid,
      username,
      email: cleanText(extra.email) || cleanText(authUser.email),
      photoURL: cleanText(extra.photoURL) || cleanText(authUser.photoURL),
      phone: cleanText(extra.phone),
      address: cleanText(extra.address),
      updatedAt: serverTimestamp(),
      createdAt: serverTimestamp()
    },
    { merge: true }
  );
}

function imageFileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    if (!file || !file.type.startsWith("image/")) {
      reject(new Error("Please choose an image file."));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Image could not be read."));
    reader.onload = () => {
      const image = new Image();
      image.onerror = () => reject(new Error("Image could not be loaded."));
      image.onload = () => {
        const maxSide = 900;
        const scale = Math.min(1, maxSide / Math.max(image.width, image.height));
        const width = Math.max(1, Math.round(image.width * scale));
        const height = Math.max(1, Math.round(image.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const context = canvas.getContext("2d");
        context.drawImage(image, 0, 0, width, height);
        resolve(canvas.toDataURL("image/jpeg", 0.78));
      };
      image.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

function requestBrowserNotice() {
  if (!("Notification" in window)) return Promise.resolve("unsupported");
  if (Notification.permission === "granted") return Promise.resolve("granted");
  if (Notification.permission === "denied") return Promise.resolve("denied");
  return Notification.requestPermission();
}

function showBrowserNotice(roomTitle, body) {
  if (!("Notification" in window) || Notification.permission !== "granted") return;
  const note = new Notification(roomTitle || "Unread message", {
    body: body || "New unread message",
    tag: `chatroom-${roomTitle || "message"}`,
    silent: false
  });
  window.setTimeout(() => note.close(), 4500);
}

// ---------- Page Components ----------

// Page shown before Firebase keys are pasted.
function FirebaseConfigNotice() {
  return makeElement(
    "main",
    { className: "missing-config" },
    makeElement(
      "section",
      { className: "config-box" },
      makeElement(
        "div",
        { className: "auth-cover" },
        makeElement("div", null, makeElement("h1", null, "Firebase config needed"), makeElement("p", null, "Paste your project values before deploying.")),
        makeElement("p", null, "The app file names and Firebase rules are already prepared.")
      ),
      makeElement(
        "div",
        { className: "config-content" },
        makeElement("h2", null, "firebase-config.js"),
        makeElement("p", null, "Replace the placeholder values with the object from Firebase Console."),
        makeElement(
          "pre",
          null,
          `window.CHATROOM_FIREBASE_CONFIG = {
  apiKey: "...",
  authDomain: "...firebaseapp.com",
  projectId: "...",
  storageBucket: "...appspot.com",
  messagingSenderId: "...",
  appId: "..."
};`
        )
      )
    )
  );
}

function Avatar({ person, name }) {
  const label = name || person?.username || person?.email || profileFallback;
  const picture = cleanText(person?.photoURL);
  return makeElement("div", { className: "avatar" }, picture ? makeElement("img", { src: picture, alt: label }) : avatarLetter(label));
}

// Login and sign up page.
function LoginPage({ services }) {
  const [mode, setMode] = useState("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [username, setUsername] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");

  async function submitEmail(event) {
    event.preventDefault();
    setBusy(true);
    setNotice("");
    try {
      if (mode === "signup") {
        const account = await createUserWithEmailAndPassword(services.auth, email, password);
        await updateProfile(account.user, { displayName: cleanText(username) || email.split("@")[0] });
        await saveBasicUserProfile(services.db, account.user, { username, email });
      } else {
        const account = await signInWithEmailAndPassword(services.auth, email, password);
        await saveBasicUserProfile(services.db, account.user);
      }
    } catch (error) {
        setNotice(getSimpleErrorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  async function submitGoogle() {
    setBusy(true);
    setNotice("");
    try {
      const account = await signInWithPopup(services.auth, new GoogleAuthProvider());
      await saveBasicUserProfile(services.db, account.user);
    } catch (error) {
      setNotice(getSimpleErrorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return makeElement(
    "main",
    { className: "auth-screen" },
    makeElement(
      "section",
      { className: "auth-box" },
      makeElement(
        "div",
        { className: "auth-cover" },
        makeElement("div", null, makeElement("h1", null, "Midterm Chatroom"), makeElement("p", null, "Firebase Auth, Firestore chatrooms, profiles, images, notifications, and stickers.")),
        makeElement("p", null, "CS2410 Software Studio")
      ),
      makeElement(
        "form",
        { className: "auth-form", onSubmit: submitEmail },
        makeElement(
          "div",
          { className: "auth-tabs", role: "tablist" },
          makeElement("button", { type: "button", className: joinClassNames(mode === "signin" && "active"), onClick: () => setMode("signin") }, "Sign in"),
          makeElement("button", { type: "button", className: joinClassNames(mode === "signup" && "active"), onClick: () => setMode("signup") }, "Sign up")
        ),
        mode === "signup" &&
          makeElement("label", { className: "field" }, makeElement("span", null, "Username"), makeElement("input", { className: "input", value: username, onChange: (event) => setUsername(event.target.value), required: true })),
        makeElement("label", { className: "field" }, makeElement("span", null, "Email"), makeElement("input", { className: "input", value: email, onChange: (event) => setEmail(event.target.value), type: "email", required: true })),
        makeElement("label", { className: "field" }, makeElement("span", null, "Password"), makeElement("input", { className: "input", value: password, onChange: (event) => setPassword(event.target.value), type: "password", minLength: 6, required: true })),
        makeElement("button", { className: "primary-btn", type: "submit", disabled: busy }, makeElement(Icon, { name: mode === "signup" ? "user-plus" : "log-in" }), mode === "signup" ? "Create account" : "Sign in"),
        makeElement("div", { className: "divider" }, "or"),
        makeElement("button", { className: "ghost-btn", type: "button", disabled: busy, onClick: submitGoogle }, makeElement(Icon, { name: "key-round" }), "Continue with Google"),
        notice && makeElement("div", { className: "notice" }, notice)
      )
    )
  );
}

// Modal for editing the current user's profile.
function EditProfileModal({ auth, db, user, profile, onClose }) {
  const [draft, setDraft] = useState({
    username: profile?.username || "",
    email: getEmailText(user, profile),
    phone: profile?.phone || "",
    address: profile?.address || "",
    photoURL: profile?.photoURL || ""
  });
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  function updateDraft(key, value) {
    setDraft((current) => ({ ...current, [key]: value }));
  }

  async function saveProfile(event) {
    event.preventDefault();
    setBusy(true);
    setNotice("");
    try {
      const payload = {
        username: cleanText(draft.username) || profileFallback,
        email: cleanText(draft.email),
        phone: cleanText(draft.phone),
        address: cleanText(draft.address),
        photoURL: cleanText(draft.photoURL),
        updatedAt: serverTimestamp()
      };
      await setDoc(doc(db, "users", user.uid), payload, { merge: true });
      if (auth.currentUser) {
        await updateProfile(auth.currentUser, {
          displayName: payload.username,
          photoURL: payload.photoURL || null
        });
      }
      onClose();
    } catch (error) {
      setNotice(getSimpleErrorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return makeElement(
    "div",
    { className: "modal-backdrop" },
    makeElement(
      "form",
      { className: "modal-panel", onSubmit: saveProfile },
      makeElement("div", { className: "modal-head" }, makeElement("strong", null, "User profile"), makeElement("button", { className: "icon-btn", type: "button", title: "Close", onClick: onClose }, makeElement(Icon, { name: "x" }))),
      makeElement(
        "div",
        { className: "modal-body" },
        makeElement("label", { className: "field" }, makeElement("span", null, "Profile picture URL"), makeElement("input", { className: "input", value: draft.photoURL, onChange: (event) => updateDraft("photoURL", event.target.value) })),
        makeElement("label", { className: "field" }, makeElement("span", null, "Username"), makeElement("input", { className: "input", value: draft.username, onChange: (event) => updateDraft("username", event.target.value), required: true })),
        makeElement("label", { className: "field" }, makeElement("span", null, "Email"), makeElement("input", { className: "input", value: draft.email, onChange: (event) => updateDraft("email", event.target.value), type: "email", required: true })),
        makeElement("label", { className: "field" }, makeElement("span", null, "Phone number"), makeElement("input", { className: "input", value: draft.phone, onChange: (event) => updateDraft("phone", event.target.value) })),
        makeElement("label", { className: "field" }, makeElement("span", null, "Address"), makeElement("textarea", { className: "textarea", value: draft.address, onChange: (event) => updateDraft("address", event.target.value) })),
        makeElement("div", { className: "button-row" }, makeElement("button", { className: "primary-btn", type: "submit", disabled: busy }, makeElement(Icon, { name: "save" }), "Save"), makeElement("button", { className: "ghost-btn", type: "button", onClick: onClose }, "Cancel")),
        notice && makeElement("div", { className: "notice" }, notice)
      )
    )
  );
}

// Main chat page after login.
function MainChatPage({ services, user, profile }) {
  const [tab, setTab] = useState("rooms");
  const [users, setUsers] = useState([]);
  const [rooms, setRooms] = useState([]);
  const [activeRoomId, setActiveRoomId] = useState("");
  const [messages, setMessages] = useState([]);
  const [selectedIds, setSelectedIds] = useState([]);
  const [inviteIds, setInviteIds] = useState([]);
  const [roomName, setRoomName] = useState("");
  const [messageText, setMessageText] = useState("");
  const [searchText, setSearchText] = useState("");
  const [editingId, setEditingId] = useState("");
  const [editingText, setEditingText] = useState("");
  const [notice, setNotice] = useState("");
  const [profileOpen, setProfileOpen] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [unreadRooms, setUnreadRooms] = useState({});
  const [drawing, setDrawing] = useState(false);
  const [brushColor, setBrushColor] = useState(stickerColors[0]);
  const [brushSize, setBrushSize] = useState(9);
  const fileInputRef = useRef(null);
  const messageListRef = useRef(null);
  const stageRef = useRef(null);
  const canvasRef = useRef(null);
  const drawStateRef = useRef({ active: false, touched: false, minX: 0, minY: 0, maxX: 0, maxY: 0 });
  const roomNoticeGateRef = useRef(new Set());
  const sessionStartedRef = useRef(Date.now());
  const activeRoomRef = useRef("");

  // Make a small lookup table so later code can find a user by uid.
  const usersById = {};
  for (const person of users) {
    usersById[person.id] = person;
  }

  const activeRoom = rooms.find((room) => room.id === activeRoomId);
  const currentName = getDisplayName(user, profile);

  // Search is intentionally simple: check the text fields of every message.
  let filteredMessages = messages;
  const searchNeedle = cleanText(searchText).toLowerCase();
  if (searchNeedle) {
    filteredMessages = [];
    for (const message of messages) {
      if (makeSearchText(message).includes(searchNeedle)) {
        filteredMessages.push(message);
      }
    }
  }

  // Stickers are also messages, but they need an extra layer on top of chat.
  const stickerMessages = [];
  for (const message of messages) {
    if (message.type === "sticker" && !message.deletedAt && message.stickerData) {
      stickerMessages.push(message);
    }
  }

  useEffect(() => {
    window.lucide?.createIcons();
  });

  useEffect(() => {
    activeRoomRef.current = activeRoomId;
    if (activeRoomId) {
      setUnreadRooms((current) => {
        const next = { ...current };
        delete next[activeRoomId];
        return next;
      });
    }
  }, [activeRoomId]);

  useEffect(() => {
    const usersQuery = query(collection(services.db, "users"));
    return onSnapshot(
      usersQuery,
      (snapshot) => {
        const nextUsers = [];
        for (const item of snapshot.docs) {
          nextUsers.push({ id: item.id, ...item.data() });
        }
        setUsers(nextUsers);
      },
      (error) => setNotice(getSimpleErrorMessage(error))
    );
  }, [services.db]);

  useEffect(() => {
    // Only load chatrooms where the current user is a member.
    const roomsQuery = query(collection(services.db, "rooms"), where("memberIds", "array-contains", user.uid));
    return onSnapshot(
      roomsQuery,
      (snapshot) => {
        const nextRooms = [];
        for (const item of snapshot.docs) {
          nextRooms.push({ id: item.id, ...item.data() });
        }
        nextRooms.sort((a, b) => timestampMillis(b.updatedAt || b.createdAt) - timestampMillis(a.updatedAt || a.createdAt));

        snapshot.docChanges().forEach((change) => {
          const room = { id: change.doc.id, ...change.doc.data() };
          const lastMs = timestampMillis(room.lastMessageAt || room.updatedAt);
          const key = `${room.id}:${lastMs}`;
          const isFresh = lastMs > sessionStartedRef.current + 900;
          const isOtherPerson = room.lastMessageSenderId && room.lastMessageSenderId !== user.uid;
          const shouldShow = isFresh && isOtherPerson && !roomNoticeGateRef.current.has(key);
          if (shouldShow) {
            roomNoticeGateRef.current.add(key);
            if (activeRoomRef.current !== room.id || document.hidden) {
              setUnreadRooms((current) => ({ ...current, [room.id]: true }));
              showBrowserNotice(room.title, room.lastMessageText);
            }
          }
        });

        setRooms(nextRooms);
        setActiveRoomId((current) => current || nextRooms[0]?.id || "");
      },
      (error) => setNotice(getSimpleErrorMessage(error))
    );
  }, [services.db, user.uid]);

  useEffect(() => {
    if (!activeRoomId) {
      setMessages([]);
      return undefined;
    }
    const messagesQuery = query(collection(services.db, "rooms", activeRoomId, "messages"), orderBy("createdAt", "asc"));
    return onSnapshot(
      messagesQuery,
      (snapshot) => {
        const nextMessages = [];
        for (const item of snapshot.docs) {
          nextMessages.push({ id: item.id, ...item.data() });
        }
        setMessages(nextMessages);
        window.setTimeout(() => {
          if (!cleanText(searchText)) {
            messageListRef.current?.scrollTo({ top: messageListRef.current.scrollHeight, behavior: "smooth" });
          }
        }, 60);
      },
      (error) => setNotice(getSimpleErrorMessage(error))
    );
  }, [services.db, activeRoomId, searchText]);

  useEffect(() => {
    if (!drawing) return undefined;
    const canvas = canvasRef.current;
    const stage = stageRef.current;
    if (!canvas || !stage) return undefined;

    function sizeCanvas() {
      const stageRect = stage.getBoundingClientRect();
      const canvasRect = canvas.getBoundingClientRect();
      canvas.width = Math.max(320, Math.floor(canvasRect.width || stageRect.width));
      canvas.height = Math.max(240, Math.floor(canvasRect.height || stageRect.height - 72));
      const context = canvas.getContext("2d");
      context.lineCap = "round";
      context.lineJoin = "round";
    }

    requestAnimationFrame(sizeCanvas);
    window.addEventListener("resize", sizeCanvas);
    drawStateRef.current = { active: false, touched: false, minX: 0, minY: 0, maxX: 0, maxY: 0 };
    return () => window.removeEventListener("resize", sizeCanvas);
  }, [drawing]);

  function toggleSelected(id, setter) {
    setter((current) => {
      const alreadySelected = current.includes(id);
      if (!alreadySelected) {
        return [...current, id];
      }

      const next = [];
      for (const item of current) {
        if (item !== id) next.push(item);
      }
      return next;
    });
  }

  async function createRoom(event) {
    event.preventDefault();
    const memberIds = Array.from(new Set([user.uid, ...selectedIds]));
    if (memberIds.length < 2) {
      setNotice("Choose at least one registered member.");
      return;
    }
    setNotice("");
    try {
      const title = cleanText(roomName) || makeDefaultRoomTitle(memberIds, users, user.uid);
      const roomRef = await addDoc(collection(services.db, "rooms"), {
        title,
        memberIds,
        createdBy: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        lastMessageText: "Room created",
        lastMessageSenderId: user.uid,
        lastMessageAt: serverTimestamp(),
        privateRoom: memberIds.length === 2
      });
      setSelectedIds([]);
      setRoomName("");
      setActiveRoomId(roomRef.id);
      setTab("rooms");
    } catch (error) {
      setNotice(getSimpleErrorMessage(error));
    }
  }

  async function inviteMembers() {
    if (!activeRoomId || inviteIds.length === 0) return;
    setNotice("");
    try {
      await updateDoc(doc(services.db, "rooms", activeRoomId), {
        memberIds: arrayUnion(...inviteIds),
        updatedAt: serverTimestamp()
      });
      setInviteIds([]);
      setInviteOpen(false);
    } catch (error) {
      setNotice(getSimpleErrorMessage(error));
    }
  }

  async function sendMessage(event) {
    event.preventDefault();
    const body = cleanText(messageText);
    if (!body || !activeRoomId) return;
    setNotice("");
    try {
      await addDoc(collection(services.db, "rooms", activeRoomId, "messages"), {
        type: "text",
        body,
        searchText: body.toLowerCase(),
        senderId: user.uid,
        senderName: currentName,
        senderPhoto: cleanText(profile?.photoURL || user.photoURL),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
      await updateDoc(doc(services.db, "rooms", activeRoomId), {
        lastMessageText: body.slice(0, 120),
        lastMessageSenderId: user.uid,
        lastMessageAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
      setMessageText("");
    } catch (error) {
      setNotice(getSimpleErrorMessage(error));
    }
  }

  async function sendImage(file) {
    if (!file || !activeRoomId) return;
    setNotice("");
    try {
      const imageData = await imageFileToDataUrl(file);
      await addDoc(collection(services.db, "rooms", activeRoomId, "messages"), {
        type: "image",
        body: file.name,
        searchText: file.name.toLowerCase(),
        imageData,
        senderId: user.uid,
        senderName: currentName,
        senderPhoto: cleanText(profile?.photoURL || user.photoURL),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
      await updateDoc(doc(services.db, "rooms", activeRoomId), {
        lastMessageText: `[image] ${file.name}`.slice(0, 120),
        lastMessageSenderId: user.uid,
        lastMessageAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
    } catch (error) {
      setNotice(getSimpleErrorMessage(error));
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  async function unsendMessage(message) {
    if (!activeRoomId || message.senderId !== user.uid) return;
    setNotice("");
    try {
      await updateDoc(doc(services.db, "rooms", activeRoomId, "messages", message.id), {
        body: "",
        searchText: "",
        imageData: "",
        stickerData: "",
        deletedAt: serverTimestamp(),
        deletedBy: user.uid,
        updatedAt: serverTimestamp()
      });
    } catch (error) {
      setNotice(getSimpleErrorMessage(error));
    }
  }

  async function saveEdit(message) {
    const body = cleanText(editingText);
    if (!body || message.senderId !== user.uid || message.type !== "text") return;
    setNotice("");
    try {
      await updateDoc(doc(services.db, "rooms", activeRoomId, "messages", message.id), {
        body,
        searchText: body.toLowerCase(),
        editedAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
      setEditingId("");
      setEditingText("");
    } catch (error) {
      setNotice(getSimpleErrorMessage(error));
    }
  }

  function beginEdit(message) {
    setEditingId(message.id);
    setEditingText(message.body || "");
  }

  function pointerPoint(event) {
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    // Canvas has its own pixel size, so convert mouse position to canvas pixels.
    return {
      x: Math.max(0, Math.min(canvas.width, (event.clientX - rect.left) * (canvas.width / rect.width))),
      y: Math.max(0, Math.min(canvas.height, (event.clientY - rect.top) * (canvas.height / rect.height)))
    };
  }

  function noteDrawBox(point) {
    // Remember the area touched by the drawing. It is used for sticker position.
    const state = drawStateRef.current;
    if (!state.touched) {
      state.touched = true;
      state.minX = point.x;
      state.maxX = point.x;
      state.minY = point.y;
      state.maxY = point.y;
      return;
    }
    state.minX = Math.min(state.minX, point.x);
    state.maxX = Math.max(state.maxX, point.x);
    state.minY = Math.min(state.minY, point.y);
    state.maxY = Math.max(state.maxY, point.y);
  }

  function startInk(event) {
    const canvas = canvasRef.current;
    const point = pointerPoint(event);
    const context = canvas.getContext("2d");
    drawStateRef.current.active = true;
    noteDrawBox(point);
    context.beginPath();
    context.moveTo(point.x, point.y);
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function moveInk(event) {
    if (!drawStateRef.current.active) return;
    const canvas = canvasRef.current;
    const point = pointerPoint(event);
    const context = canvas.getContext("2d");
    context.strokeStyle = brushColor;
    context.lineWidth = brushSize;
    context.lineTo(point.x, point.y);
    context.stroke();
    noteDrawBox(point);
  }

  function stopInk() {
    drawStateRef.current.active = false;
  }

  function clearStickerCanvas() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.getContext("2d").clearRect(0, 0, canvas.width, canvas.height);
    drawStateRef.current = { active: false, touched: false, minX: 0, minY: 0, maxX: 0, maxY: 0 };
  }

  async function sendSticker() {
    const canvas = canvasRef.current;
    const box = drawStateRef.current;
    if (!canvas || !box.touched || !activeRoomId) {
      setNotice("Draw something before sending the sticker.");
      return;
    }
    const pad = Math.max(brushSize, 10);
    const safeBox = {
      x: Math.max(0, (box.minX - pad) / canvas.width),
      y: Math.max(0, (box.minY - pad) / canvas.height),
      w: Math.min(1, (box.maxX - box.minX + pad * 2) / canvas.width),
      h: Math.min(1, (box.maxY - box.minY + pad * 2) / canvas.height)
    };
    setNotice("");
    try {
      await addDoc(collection(services.db, "rooms", activeRoomId, "messages"), {
        type: "sticker",
        body: "custom sticker",
        searchText: "custom sticker",
        stickerData: canvas.toDataURL("image/png"),
        stickerBox: safeBox,
        senderId: user.uid,
        senderName: currentName,
        senderPhoto: cleanText(profile?.photoURL || user.photoURL),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
      await updateDoc(doc(services.db, "rooms", activeRoomId), {
        lastMessageText: "[custom sticker]",
        lastMessageSenderId: user.uid,
        lastMessageAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
      setDrawing(false);
      clearStickerCanvas();
    } catch (error) {
      setNotice(getSimpleErrorMessage(error));
    }
  }

  async function enableNotifications() {
    const result = await requestBrowserNotice();
    if (result === "granted") setNotice("Chrome notifications are enabled.");
    if (result === "denied") setNotice("Chrome blocked notification permission.");
    if (result === "unsupported") setNotice("This browser does not support notifications.");
  }

  const availableUsers = [];
  for (const person of users) {
    if (person.id !== user.uid) availableUsers.push(person);
  }

  const inviteCandidates = [];
  for (const person of availableUsers) {
    const alreadyInRoom = activeRoom?.memberIds?.includes(person.id);
    if (!alreadyInRoom) inviteCandidates.push(person);
  }

  return makeElement(
    "main",
    { className: "app-shell" },
    makeElement(
      "aside",
      { className: "sidebar" },
      makeElement(
        "div",
        { className: "profile-strip" },
        makeElement(Avatar, { person: profile, name: currentName }),
        makeElement("div", { className: "chat-title" }, makeElement("div", { className: "name-line" }, currentName), makeElement("div", { className: "sub-line" }, getEmailText(user, profile))),
        makeElement("button", { className: "icon-btn", title: "Edit profile", onClick: () => setProfileOpen(true) }, makeElement(Icon, { name: "user-round-cog" }))
      ),
      makeElement(
        "div",
        { className: "side-scroll" },
        makeElement(
          "div",
          { className: "small-tabs" },
          makeElement("button", { className: joinClassNames(tab === "rooms" && "active"), onClick: () => setTab("rooms") }, "Rooms"),
          makeElement("button", { className: joinClassNames(tab === "people" && "active"), onClick: () => setTab("people") }, "People")
        ),
        tab === "rooms" &&
          makeElement(
            React.Fragment,
            null,
            makeElement("div", { className: "section-title" }, "Chatrooms"),
            makeElement(
              "div",
              { className: "room-list" },
              rooms.map((room) =>
                makeElement(
                  "button",
                  { key: room.id, className: joinClassNames("room-row", activeRoomId === room.id && "active", unreadRooms[room.id] && "unread"), onClick: () => setActiveRoomId(room.id) },
                  makeElement("div", { className: "avatar" }, room.privateRoom ? makeElement(Icon, { name: "lock-keyhole" }) : makeElement(Icon, { name: "messages-square" })),
                  makeElement("div", null, makeElement("div", { className: "name-line" }, room.title || getRoomMemberNames(room, usersById)), makeElement("div", { className: "sub-line" }, room.lastMessageText || getRoomMemberNames(room, usersById))),
                  makeElement("span", { className: "sub-line" }, formatClock(room.updatedAt || room.createdAt))
                )
              )
            ),
            rooms.length === 0 && makeElement("div", { className: "notice" }, "Create a room from People.")
          ),
        tab === "people" &&
          makeElement(
            "form",
            { onSubmit: createRoom },
            makeElement("div", { className: "section-title" }, "New chatroom"),
            makeElement("label", { className: "field" }, makeElement("span", null, "Room name"), makeElement("input", { className: "input", value: roomName, onChange: (event) => setRoomName(event.target.value), placeholder: makeDefaultRoomTitle(selectedIds, users, user.uid) })),
            makeElement(
              "div",
              { className: "user-list" },
              availableUsers.map((person) =>
                makeElement(
                  "button",
                  { key: person.id, type: "button", className: "user-row", onClick: () => toggleSelected(person.id, setSelectedIds) },
                  makeElement(Avatar, { person }),
                  makeElement("div", null, makeElement("div", { className: "name-line" }, person.username || person.email), makeElement("div", { className: "sub-line" }, person.email)),
                  makeElement("span", { className: joinClassNames("check-pill", selectedIds.includes(person.id) && "on") }, selectedIds.includes(person.id) ? "OK" : "+")
                )
              )
            ),
            makeElement("button", { className: "primary-btn", type: "submit" }, makeElement(Icon, { name: "message-square-plus" }), "Create")
          ),
        makeElement("div", { className: "section-title" }, "Account"),
        makeElement("div", { className: "button-row" }, makeElement("button", { className: "ghost-btn", onClick: enableNotifications }, makeElement(Icon, { name: "bell" }), "Notifications"), makeElement("button", { className: "ghost-btn", onClick: () => signOut(services.auth) }, makeElement(Icon, { name: "log-out" }), "Sign out")),
        notice && makeElement("div", { className: "notice" }, notice)
      )
    ),
    makeElement(
      "section",
      { className: "chat-panel" },
      activeRoom
        ? makeElement(
            React.Fragment,
            null,
            makeElement(
              "header",
              { className: "chat-header" },
              makeElement("div", { className: "chat-title" }, makeElement("h2", null, activeRoom.title || getRoomMemberNames(activeRoom, usersById)), makeElement("p", null, getRoomMemberNames(activeRoom, usersById))),
              makeElement(
                "div",
                { className: "chat-tools" },
                makeElement("button", { className: "icon-btn", title: "Invite members", onClick: () => setInviteOpen(true), disabled: inviteCandidates.length === 0 }, makeElement(Icon, { name: "user-plus" })),
                makeElement("button", { className: "icon-btn", title: "Draw sticker", onClick: () => setDrawing(true) }, makeElement(Icon, { name: "paintbrush" }))
              )
            ),
            makeElement(
              "div",
              { className: "search-strip" },
              makeElement("input", { className: "input", value: searchText, onChange: (event) => setSearchText(event.target.value), placeholder: "Search messages" }),
              makeElement("span", { className: "sub-line" }, `${filteredMessages.length}/${messages.length}`)
            ),
            makeElement(
              "div",
              { className: "chat-stage", ref: stageRef },
              makeElement(
                "div",
                { className: "sticker-layer" },
                stickerMessages.map((message) => {
                  const box = message.stickerBox || { x: 0.08, y: 0.12 };
                  return makeElement(
                    React.Fragment,
                    { key: message.id },
                    makeElement("img", { className: "sticker-surface", src: message.stickerData, alt: `${message.senderName} sticker` }),
                    makeElement(
                      "div",
                      {
                        className: "sticker-chip",
                        style: {
                          left: `${Math.min(92, Math.max(2, box.x * 100))}%`,
                          top: `${Math.min(94, Math.max(7, box.y * 100))}%`
                        }
                      },
                      makeElement("span", null, message.senderName || "Sticker"),
                      message.senderId === user.uid && makeElement("button", { className: "tiny-btn", onClick: () => unsendMessage(message) }, "Unsend")
                    )
                  );
                })
              ),
              drawing &&
                makeElement(
                  "div",
                  { className: "drawing-layer" },
                  makeElement(
                    "div",
                    { className: "draw-toolbar" },
                    makeElement(
                      "div",
                      { className: "swatch-row" },
                      stickerColors.map((color) =>
                        makeElement("button", {
                          key: color,
                          className: joinClassNames("swatch", brushColor === color && "active"),
                          title: color,
                          style: { background: color },
                          onClick: () => setBrushColor(color)
                        })
                      )
                    ),
                    makeElement("label", { className: "brush-picker" }, makeElement("span", { className: "sub-line" }, "Brush"), makeElement("input", { type: "range", min: "3", max: "32", value: brushSize, onChange: (event) => setBrushSize(Number(event.target.value)) })),
                    makeElement("button", { className: "ghost-btn", onClick: clearStickerCanvas }, makeElement(Icon, { name: "eraser" }), "Clear"),
                    makeElement("button", { className: "primary-btn", onClick: sendSticker }, makeElement(Icon, { name: "send" }), "Send sticker"),
                    makeElement("button", { className: "ghost-btn", onClick: () => setDrawing(false) }, "Cancel")
                  ),
                  makeElement("canvas", { className: "drawing-canvas", ref: canvasRef, onPointerDown: startInk, onPointerMove: moveInk, onPointerUp: stopInk, onPointerCancel: stopInk, onPointerLeave: stopInk })
                ),
              makeElement(
                "div",
                { className: joinClassNames("message-list", drawing && "drawing-muted"), ref: messageListRef },
                filteredMessages.length === 0
                  ? makeElement("div", { className: "empty-state" }, searchText ? "No matching messages." : "No messages yet.")
                  : filteredMessages.map((message) =>
                      makeElement(ChatMessageItem, {
                        key: message.id,
                        message,
                        own: message.senderId === user.uid,
                        profile: usersById[message.senderId],
                        editingId,
                        editingText,
                        setEditingText,
                        beginEdit,
                        saveEdit,
                        cancelEdit: () => setEditingId(""),
                        unsendMessage
                      })
                    )
              )
            ),
            makeElement(
              "form",
              { className: "composer", onSubmit: sendMessage },
              makeElement("button", { className: "icon-btn", type: "button", title: "Send image", onClick: () => fileInputRef.current?.click() }, makeElement(Icon, { name: "image-plus" })),
              makeElement("button", { className: "icon-btn", type: "button", title: "Draw sticker", onClick: () => setDrawing(true) }, makeElement(Icon, { name: "paintbrush" })),
              makeElement("textarea", { className: "textarea", value: messageText, onChange: (event) => setMessageText(event.target.value), placeholder: "Type a message" }),
              makeElement("button", { className: "primary-btn", type: "submit", disabled: !cleanText(messageText) }, makeElement(Icon, { name: "send" }), "Send"),
              makeElement("input", { className: "hidden-file", type: "file", accept: "image/*", ref: fileInputRef, onChange: (event) => sendImage(event.target.files?.[0]) })
            )
          )
        : makeElement("div", { className: "empty-state" }, "Create a chatroom with another registered member.")
    ),
    activeRoom &&
      inviteCandidates.length > 0 &&
      inviteOpen &&
      makeElement(
        "div",
        { className: "modal-backdrop" },
        makeElement(
          "div",
          { className: "modal-panel" },
          makeElement("div", { className: "modal-head" }, makeElement("strong", null, "Invite members"), makeElement("button", { className: "icon-btn", title: "Close", onClick: () => { setInviteIds([]); setInviteOpen(false); } }, makeElement(Icon, { name: "x" }))),
          makeElement(
            "div",
            { className: "modal-body stack" },
            inviteCandidates.map((person) =>
              makeElement(
                "button",
                { key: person.id, className: "user-row", onClick: () => toggleSelected(person.id, setInviteIds) },
                makeElement(Avatar, { person }),
                makeElement("div", null, makeElement("div", { className: "name-line" }, person.username || person.email), makeElement("div", { className: "sub-line" }, person.email)),
                makeElement("span", { className: joinClassNames("check-pill", inviteIds.includes(person.id) && "on") }, inviteIds.includes(person.id) ? "OK" : "+")
              )
            ),
            makeElement("button", { className: "primary-btn", onClick: inviteMembers, disabled: inviteIds.length === 0 }, makeElement(Icon, { name: "user-plus" }), "Invite")
          )
        )
      ),
    profileOpen && makeElement(EditProfileModal, { auth: services.auth, db: services.db, user, profile, onClose: () => setProfileOpen(false) })
  );
}

function ChatMessageItem({ message, own, profile, editingId, editingText, setEditingText, beginEdit, saveEdit, cancelEdit, unsendMessage }) {
  const isEditing = editingId === message.id;
  const deleted = Boolean(message.deletedAt);
  const senderName = message.senderName || profile?.username || profile?.email || "Member";

  let messageBody;
  if (deleted) {
    messageBody = makeElement("div", { className: "bubble deleted" }, "This message was unsent.");
  } else if (isEditing) {
    messageBody = makeElement(
      "div",
      { className: "edit-box" },
      makeElement("textarea", { className: "textarea", value: editingText, onChange: (event) => setEditingText(event.target.value) }),
      makeElement(
        "div",
        { className: "message-actions" },
        makeElement("button", { className: "tiny-btn", onClick: () => saveEdit(message) }, "Save"),
        makeElement("button", { className: "tiny-btn", onClick: cancelEdit }, "Cancel")
      )
    );
  } else {
    let normalContent = message.body;
    if (message.type === "image" && message.imageData) {
      normalContent = makeElement("img", { className: "chat-image", src: message.imageData, alt: message.body || "sent image" });
    }
    if (message.type === "sticker") {
      normalContent = "Custom sticker sent.";
    }
    messageBody = makeElement("div", { className: "bubble" }, normalContent);
  }

  let actionButtons = null;
  if (own && !deleted) {
    actionButtons = makeElement(
      "div",
      { className: "message-actions" },
      message.type === "text" && makeElement("button", { className: "tiny-btn", onClick: () => beginEdit(message) }, "Edit"),
      makeElement("button", { className: "tiny-btn", onClick: () => unsendMessage(message) }, "Unsend")
    );
  }

  return makeElement(
    "article",
    { className: joinClassNames("message-row", own && "own") },
    makeElement(Avatar, { person: profile, name: senderName }),
    makeElement(
      "div",
      { className: "bubble-wrap" },
      makeElement("div", { className: "bubble-meta" }, makeElement("span", null, senderName), makeElement("span", null, formatClock(message.createdAt)), message.editedAt && !deleted && makeElement("span", null, "edited")),
      messageBody,
      actionButtons
    )
  );
}

// ---------- App Entry ----------

function AppRoot() {
  const config = window.CHATROOM_FIREBASE_CONFIG;
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [ready, setReady] = useState(false);

  // Initialize Firebase once. useState with a function runs only on first render.
  const [services] = useState(() => {
    if (!hasFirebaseConfig(config)) return null;
    const app = initializeApp(config);
    return { app, auth: getAuth(app), db: getFirestore(app) };
  });

  useEffect(() => {
    if (!services) return undefined;
    return onAuthStateChanged(services.auth, async (authUser) => {
      setUser(authUser);
      setReady(true);
      if (authUser) await saveBasicUserProfile(services.db, authUser);
    });
  }, [services]);

  useEffect(() => {
    if (!services || !user) {
      setProfile(null);
      return undefined;
    }
    return onSnapshot(doc(services.db, "users", user.uid), (snapshot) => {
      setProfile(snapshot.exists() ? snapshot.data() : null);
    });
  }, [services, user]);

  if (!services) return makeElement(FirebaseConfigNotice);
  if (!ready) return makeElement("div", { className: "empty-state" }, "Loading...");
  if (!user) return makeElement(LoginPage, { services });
  return makeElement(MainChatPage, { services, user, profile });
}

root.render(makeElement(AppRoot));
