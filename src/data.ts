// Types, validation rules and the local mock back end (localStorage).
// The mock behaves like a server: it adds a delay, checks rules again ("never trust the app alone"),
// refuses work when the device is offline, and can be told to fail for the demo (see README).

export type Role = 'student' | 'warden';
export type Status = 'Pending' | 'In Progress' | 'Resolved';
export const CATEGORIES = ['Maintenance', 'Hygiene', 'Security', 'Noise', 'Other'] as const;

export interface User { id: string; roll: string; name: string; role: Role; room: string; }
export interface Meals { breakfast: boolean; lunch: boolean; dinner: boolean; }
export interface MessState { meals: Meals; submitted: boolean; cutoffAt: number; locked: boolean; }
export interface Complaint {
  id: string; studentId: string; studentName: string; room: string; title: string; category: string;
  description: string; repair: boolean; status: Status; note: string; handledBy: string; createdAt: number; updatedAt: number;
}
export interface Notice { id: string; title: string; meta: string; unread: boolean; }
export interface HomeData { mess: MessState; latest: Complaint | null; notices: Notice[]; }
export interface QueueData { pending: number; inProgress: number; items: Complaint[]; }

export type ErrorCode = 'OFFLINE' | 'AUTH' | 'CUTOFF' | 'VALIDATION' | 'SERVER' | 'SESSION' | 'NOT_FOUND';
export class ApiError extends Error {
  code: ErrorCode;
  constructor(code: ErrorCode, message: string) { super(message); this.code = code; }
}

export interface Api {
  login(roll: string, password: string): Promise<User>;
  logout(): Promise<void>;
  currentUser(): Promise<User | null>;
  home(): Promise<HomeData>;
  mess(): Promise<MessState>;
  saveMess(meals: Meals): Promise<MessState>;
  myComplaints(): Promise<Complaint[]>;
  complaint(id: string): Promise<Complaint>;
  submitComplaint(input: { category: string; description: string; repair: boolean }): Promise<Complaint>;
  withdrawComplaint(id: string): Promise<void>;
  queue(): Promise<QueueData>;
  updateComplaint(id: string, status: Status, note: string): Promise<Complaint>;
}

// ---------- validation shared by the screens and the mock server ----------
export const ROLL_PATTERN = /^(\d{2}[A-Za-z]-\d{4}|[A-Za-z]-\d{3})$/;
export const MSG = {
  roll: 'Enter your roll number like this: 24F-0698.',
  password: 'Enter at least 8 characters.',
  category: 'Choose a category.',
  description: 'Write at least 10 characters so staff can understand the problem.',
  note: 'Add a short note saying what was done before you mark this Resolved.',
  loginWrong: 'Roll number or password is wrong',
  loginWrongBody: 'Check both and try again. If you forgot your password, ask the hostel office.',
  offline: 'No internet connection',
  offlineBody: 'You are seeing saved information. It may be out of date.',
};
export const validRoll = (v: string) => ROLL_PATTERN.test(v.trim());
export const validPassword = (v: string) => v.length >= 8;
export const validDescription = (v: string) => v.trim().length >= 10 && v.trim().length <= 500;
export const validNote = (status: Status, note: string) => status !== 'Resolved' || note.trim().length >= 10;

// ---------- cut-off ----------
const params = () => new URLSearchParams(window.location.search);
export function cutoffToday(): number {
  const [h, m] = (import.meta.env.VITE_MESS_CUTOFF || '22:00').split(':').map(Number);
  const d = new Date();
  d.setHours(h || 22, m || 0, 0, 0);
  return d.getTime();
}
export function cutoffPassed(): boolean {
  if (params().get('cutoff') === 'passed') return true; // demo switch, see README
  if (params().get('cutoff') === 'open') return false;
  return Date.now() >= cutoffToday();
}
export function timeLeft(cutoffAt: number): string {
  const mins = Math.max(0, Math.round((cutoffAt - Date.now()) / 60000));
  const h = Math.floor(mins / 60), m = mins % 60;
  return h > 0 ? `${h} h ${m} min` : `${m} min`;
}
export function mealWords(meals: Meals): string {
  const on = (['breakfast', 'lunch', 'dinner'] as const).filter((k) => meals[k]);
  if (on.length === 0) return 'No meals';
  const text = on.join(' and ');
  return on.length === 3 ? 'Breakfast, lunch and dinner' : text.charAt(0).toUpperCase() + text.slice(1);
}
export function ago(ts: number): string {
  const mins = Math.round((Date.now() - ts) / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} h ago`;
  return `${Math.round(hours / 24)} day${Math.round(hours / 24) === 1 ? '' : 's'} ago`;
}

// ---------- mock store ----------
interface Account extends User { password: string; }
interface Store { accounts: Account[]; complaints: Complaint[]; mess: { [userId: string]: { date: string; meals: Meals } }; notices: Notice[]; nextId: number; }
const KEY = 'hostelflow.v1';
const SESSION_KEY = 'hostelflow.session';
const SESSION_MINUTES = 30;
const HOUR = 3600000;

function seed(): Store {
  const now = Date.now();
  const c = (n: number, title: string, category: string, description: string, status: Status, hoursAgo: number, note = '', handledBy = '', student = 'u1', name = 'Asad', room = 'Block B, Room 214'): Complaint => ({
    id: 'HF-C-0' + n, studentId: student, studentName: name, room, title, category, description, repair: category === 'Maintenance', status, note, handledBy,
    createdAt: now - hoursAgo * HOUR, updatedAt: now - Math.max(0, hoursAgo - 1) * HOUR,
  });
  return {
    accounts: [
      { id: 'u1', roll: '24F-0698', name: 'Asad', role: 'student', room: 'Block B, Room 214', password: 'hostel123' },
      { id: 'u2', roll: '24F-0641', name: 'Bilal', role: 'student', room: 'Block A, Room 105', password: 'hostel123' },
      { id: 'w1', roll: 'W-001', name: 'Rana Sb', role: 'warden', room: 'Warden office', password: 'warden123' },
    ],
    complaints: [
      c(142, 'Leaking sink in washroom', 'Maintenance', 'The sink in the first-floor washroom of Block B is leaking and the floor is wet.', 'Pending', 2),
      c(131, 'Room light not working', 'Maintenance', 'The tube light in Room 214 does not turn on since Friday evening.', 'In Progress', 30, 'Electrician called. He will come tomorrow morning.', 'Rana Sb (warden)'),
      c(118, 'Noise after quiet hours', 'Noise', 'Loud music on the second floor of Block B after 11 PM for three nights.', 'Resolved', 96, 'Spoke to the residents of Room 220. Quiet hours will be checked this week.', 'Rana Sb (warden)'),
      c(139, 'Fan regulator broken', 'Maintenance', 'The fan regulator in Room 105 is stuck on the highest speed.', 'Pending', 5, '', '', 'u9', 'Hamid', 'Block A, Room 105'),
    ],
    mess: {},
    notices: [
      { id: 'n1', title: 'Water off Sunday, 9 to 11 AM', meta: 'New · posted today by the warden', unread: true },
      { id: 'n2', title: 'Mess menu changed for December', meta: 'Posted 2 days ago', unread: false },
      { id: 'n3', title: 'Quiet hours during exam week', meta: 'Posted 5 days ago', unread: false },
    ],
    nextId: 143,
  };
}

function load(): Store {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw) as Store;
  } catch { /* fall through to a fresh store */ }
  const s = seed();
  save(s);
  return s;
}
function save(s: Store) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* storage full or blocked: keep working in memory */ } }
export function resetDemoData() { localStorage.removeItem(KEY); localStorage.removeItem(SESSION_KEY); }

const tomorrow = () => { const d = new Date(); d.setDate(d.getDate() + 1); return d.toISOString().slice(0, 10); };
const publicUser = (a: Account): User => ({ id: a.id, roll: a.roll, name: a.name, role: a.role, room: a.room });

// Every mock request: wait, then fail the way a real server could.
async function request<T>(kind: 'read' | 'write', work: () => T): Promise<T> {
  await new Promise((r) => setTimeout(r, 650));
  if (!navigator.onLine) throw new ApiError('OFFLINE', MSG.offline);
  const fail = params().get('fail'); // demo switch, see README: ?fail=load or ?fail=save
  if ((fail === 'load' && kind === 'read') || (fail === 'save' && kind === 'write')) throw new ApiError('SERVER', 'The hostel system did not answer.');
  return work();
}

function session(): User {
  const raw = localStorage.getItem(SESSION_KEY);
  if (!raw) throw new ApiError('SESSION', 'You have been logged out');
  const s = JSON.parse(raw) as { user: User; lastUsed: number };
  if (Date.now() - s.lastUsed > SESSION_MINUTES * 60000) {
    localStorage.removeItem(SESSION_KEY);
    throw new ApiError('SESSION', 'You have been logged out');
  }
  localStorage.setItem(SESSION_KEY, JSON.stringify({ user: s.user, lastUsed: Date.now() }));
  return s.user;
}

function messFor(s: Store, userId: string): MessState {
  const rec = s.mess[userId];
  const fresh = rec && rec.date === tomorrow();
  return { meals: fresh ? rec.meals : { breakfast: false, lunch: false, dinner: false }, submitted: !!fresh, cutoffAt: cutoffToday(), locked: cutoffPassed() };
}

export const mockApi: Api = {
  login: (roll, password) => request('write', () => {
    if (!validRoll(roll) || !validPassword(password)) throw new ApiError('AUTH', MSG.loginWrong);
    const a = load().accounts.find((x) => x.roll.toLowerCase() === roll.trim().toLowerCase() && x.password === password);
    if (!a) throw new ApiError('AUTH', MSG.loginWrong);
    const user = publicUser(a);
    localStorage.setItem(SESSION_KEY, JSON.stringify({ user, lastUsed: Date.now() }));
    return user;
  }),
  logout: async () => { localStorage.removeItem(SESSION_KEY); },
  currentUser: async () => { try { return session(); } catch { return null; } },
  home: () => request('read', () => {
    const u = session(), s = load();
    const mine = s.complaints.filter((c) => c.studentId === u.id).sort((a, b) => b.createdAt - a.createdAt);
    return { mess: messFor(s, u.id), latest: mine[0] || null, notices: s.notices.slice(0, 3) };
  }),
  mess: () => request('read', () => messFor(load(), session().id)),
  saveMess: (meals) => request('write', () => {
    const u = session(), s = load();
    if (u.role !== 'student') throw new ApiError('VALIDATION', 'Only students can set mess attendance.');
    if (cutoffPassed()) throw new ApiError('CUTOFF', 'The cut-off has passed.'); // server-side check (FR-10)
    s.mess[u.id] = { date: tomorrow(), meals: { breakfast: !!meals.breakfast, lunch: !!meals.lunch, dinner: !!meals.dinner } };
    save(s);
    return messFor(s, u.id);
  }),
  myComplaints: () => request('read', () => {
    const u = session();
    return load().complaints.filter((c) => c.studentId === u.id).sort((a, b) => b.createdAt - a.createdAt);
  }),
  complaint: (id) => request('read', () => {
    const u = session();
    const c = load().complaints.find((x) => x.id === id);
    if (!c || (u.role === 'student' && c.studentId !== u.id)) throw new ApiError('NOT_FOUND', 'This complaint was not found.');
    return c;
  }),
  submitComplaint: (input) => request('write', () => {
    const u = session(), s = load();
    if (!(CATEGORIES as readonly string[]).includes(input.category)) throw new ApiError('VALIDATION', MSG.category);
    if (!validDescription(input.description)) throw new ApiError('VALIDATION', MSG.description);
    const text = input.description.trim();
    const first = text.split(/[.!?\n]/)[0];
    const c: Complaint = {
      id: 'HF-C-0' + s.nextId++, studentId: u.id, studentName: u.name, room: u.room, title: first.length > 40 ? first.slice(0, 38) + '…' : first,
      category: input.category, description: text, repair: !!input.repair, status: 'Pending', note: '', handledBy: '', createdAt: Date.now(), updatedAt: Date.now(),
    };
    s.complaints.push(c);
    save(s);
    return c;
  }),
  withdrawComplaint: (id) => request('write', () => {
    const u = session(), s = load();
    const c = s.complaints.find((x) => x.id === id && x.studentId === u.id);
    if (!c) throw new ApiError('NOT_FOUND', 'This complaint was not found.');
    if (c.status !== 'Pending') throw new ApiError('VALIDATION', 'This complaint is being worked on, so it can no longer be withdrawn.');
    s.complaints = s.complaints.filter((x) => x.id !== id);
    save(s);
  }),
  queue: () => request('read', () => {
    const u = session();
    if (u.role !== 'warden') throw new ApiError('VALIDATION', 'Only staff can open the queue.');
    const all = load().complaints;
    const rank = (c: Complaint) => (c.status === 'Pending' ? 0 : 1);
    const open = all.filter((c) => c.status !== 'Resolved').sort((a, b) => rank(a) - rank(b) || a.createdAt - b.createdAt);
    return { pending: all.filter((c) => c.status === 'Pending').length, inProgress: all.filter((c) => c.status === 'In Progress').length, items: open };
  }),
  updateComplaint: (id, status, note) => request('write', () => {
    const u = session(), s = load();
    if (u.role !== 'warden') throw new ApiError('VALIDATION', 'Only staff can change a complaint.');
    const c = s.complaints.find((x) => x.id === id);
    if (!c) throw new ApiError('NOT_FOUND', 'This complaint was not found.');
    if (!validNote(status, note)) throw new ApiError('VALIDATION', MSG.note); // server-side rule
    if (note.trim().length > 300) throw new ApiError('VALIDATION', 'Keep the note under 300 characters.');
    c.status = status; c.note = note.trim(); c.handledBy = u.name + ' (warden)'; c.updatedAt = Date.now();
    save(s);
    return c;
  }),
};
