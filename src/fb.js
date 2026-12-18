// 플래너 앱의 서버 연결 부분 (Firebase). 화면 코드는 index.html 에 있고, 여기서는 window.PB 로 기능을 넘겨줌.
import { initializeApp } from 'firebase/app';
import { getAuth, connectAuthEmulator, onAuthStateChanged, signInWithEmailAndPassword, signOut, setPersistence, browserLocalPersistence } from 'firebase/auth';
import { initializeFirestore, connectFirestoreEmulator, persistentLocalCache, persistentMultipleTabManager, doc, getDoc, setDoc, onSnapshot, collection, addDoc, updateDoc, query, orderBy, limit, serverTimestamp, arrayUnion } from 'firebase/firestore';
import { getMessaging, getToken, onMessage, isSupported } from 'firebase/messaging';

const C = self.PLANNER || {};
const app = initializeApp(C.firebase);
const auth = getAuth(app);
let db;
try { db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) }); }
catch { db = initializeFirestore(app, {}); }

// 시험용 (실제 앱에서는 쓰지 않음)
if (C.emulator) { connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true }); connectFirestoreEmulator(db, '127.0.0.1', 8080); }

const D = doc(db, 'planner', 'data'), TD = doc(db, 'planner', 'teacher');
let role = null;

// 역할 알아내기: 선생님만 tokens/t 를, 학생만 tokens/s 를 읽을 수 있게 규칙이 잠겨 있음
// 인터넷이 없을 때는 지난번에 알아낸 역할을 씀
async function whoAmI(uid) {
  const key = 'planner2027role_' + uid;
  let offline = false;
  const can = async r => { try { await getDoc(doc(db, 'tokens', r)); return true; } catch (e) { if (e?.code !== 'permission-denied') offline = true; return false; } };
  let r = (await can('t')) ? 't' : (await can('s')) ? 's' : null;
  if (r) localStorage.setItem(key, r);
  else if (offline) r = localStorage.getItem(key);
  return r;
}

let swReg = null;
async function sw() {
  if (!('serviceWorker' in navigator)) return null;
  return swReg ??= await navigator.serviceWorker.register('./sw.js');
}
sw().catch(() => {});

const PB = {
  get role() { return role; },
  get user() { return auth.currentUser; },
  // 로그인 화면 → 로그인되면 cb(role) 호출
  onAuth(cb) {
    onAuthStateChanged(auth, async u => {
      if (!u) { role = null; cb(null); return; }
      role = await whoAmI(u.uid);
      cb(role || 'none');
    });
  },
  async signIn(email, pw) {
    await setPersistence(auth, browserLocalPersistence);
    await signInWithEmailAndPassword(auth, email.trim(), pw);
  },
  signOut: () => signOut(auth),
  idToken: () => auth.currentUser.getIdToken(),
  // 학생 기록 (학생만 저장)
  onData(cb) {
    return onSnapshot(D, { includeMetadataChanges: false }, s => {
      if (s.metadata.hasPendingWrites) return;
      const v = s.data();
      let d = null; try { d = v?.json ? JSON.parse(v.json) : null; } catch {}
      cb(d, v?.at?.toMillis?.() || null, s.metadata.fromCache);
    }, e => console.warn('onData', e));
  },
  save(data, meta) {
    const json = JSON.stringify(data);
    if (json.length > 900000) console.warn('기록이 너무 커지고 있어요', json.length);
    return setDoc(D, { json, meta, at: serverTimestamp() });
  },
  // 선생님 설정 (허락, 아웃 리셋, 업로드 링크) - 선생님만 저장
  onTeacher(cb) { return onSnapshot(TD, s => cb(s.data() || {}), e => console.warn('onTeacher', e)); },
  setTeacher(patch) { return setDoc(TD, patch, { merge: true }); },
  // 쪽지
  onMemos(cb) {
    return onSnapshot(query(collection(db, 'memos'), orderBy('at', 'desc'), limit(150)), s => {
      cb(s.docs.map(d => ({ id: d.id, ...d.data(), at: d.data().at?.toMillis?.() || Date.now() })).reverse());
    }, e => console.warn('onMemos', e));
  },
  sendMemo(text, day) { return addDoc(collection(db, 'memos'), { from: role, text, day: day || '', read: false, at: serverTimestamp() }); },
  markRead(id) { return updateDoc(doc(db, 'memos', id), { read: true }); },
  // 알림 보내기 요청 (알림 발송 스크립트가 1분마다 가져가서 보냄)
  notify(to, title, body) {
    return addDoc(collection(db, 'outbox'), { to, title: String(title).slice(0, 80), body: String(body).slice(0, 300), at: serverTimestamp() }).catch(e => console.warn('notify', e));
  },
  // 알림 켜기
  pushSupported: async () => { try { return await isSupported() && 'Notification' in self; } catch { return false; } },
  pushState: () => ('Notification' in self ? Notification.permission : 'unsupported'),
  async enablePush() {
    if (!(await PB.pushSupported())) throw new Error('unsupported');
    const p = await Notification.requestPermission();
    if (p !== 'granted') throw new Error(p);
    const reg = await sw();
    const token = await getToken(getMessaging(app), { vapidKey: C.vapidKey, serviceWorkerRegistration: reg });
    if (!token) throw new Error('no-token');
    await setDoc(doc(db, 'tokens', role), { list: arrayUnion(token), at: serverTimestamp() }, { merge: true });
    localStorage.setItem('planner2027push', token);
    return token;
  },
  // 앱이 열려 있을 때 온 알림
  async onForeground(cb) {
    if (!(await PB.pushSupported())) return;
    try { onMessage(getMessaging(app), m => cb(m.notification || m.data || {})); } catch {}
  },
};
self.PB = PB;
self.dispatchEvent(new Event('pb-ready'));
