// Supabase back end (bonus 7.6). Used only when VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY are set.
// Only the public anon key is used in the browser; Row Level Security and the two database functions
// in supabase/schema.sql enforce the rules on the server.
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { ApiError, MSG, cutoffPassed, cutoffToday, validDescription, validPassword, validRoll, type Api, type Complaint, type Meals, type MessState, type Notice, type Status, type User } from './data';

const emailFor = (roll: string) => roll.trim().toLowerCase() + '@hostelflow.demo';
const tomorrow = () => { const d = new Date(); d.setDate(d.getDate() + 1); return d.toISOString().slice(0, 10); };

function fail(error: { message: string; code?: string } | null): never {
  if (!navigator.onLine) throw new ApiError('OFFLINE', MSG.offline);
  const m = error?.message || '';
  if (m.includes('CUTOFF')) throw new ApiError('CUTOFF', 'The cut-off has passed.');
  if (m.includes('NOTE_REQUIRED')) throw new ApiError('VALIDATION', MSG.note);
  if (m.includes('JWT') || error?.code === 'PGRST301') throw new ApiError('SESSION', 'You have been logged out');
  throw new ApiError('SERVER', 'The hostel system did not answer.');
}

interface Row { id: string; student_id: string; title: string; category: string; description: string; repair: boolean; status: Status; note: string; handled_by: string; created_at: string; updated_at: string; profiles?: { full_name: string; room: string } | null; }
const toComplaint = (r: Row): Complaint => ({
  id: r.id, studentId: r.student_id, studentName: r.profiles?.full_name || '', room: r.profiles?.room || '', title: r.title, category: r.category,
  description: r.description, repair: r.repair, status: r.status, note: r.note || '', handledBy: r.handled_by || '',
  createdAt: Date.parse(r.created_at), updatedAt: Date.parse(r.updated_at),
});
const COLS = '*, profiles!complaints_student_id_fkey(full_name, room)';

export function createSupabaseApi(url: string, anonKey: string): Api {
  const db: SupabaseClient = createClient(url, anonKey);

  async function me(): Promise<User> {
    const { data } = await db.auth.getUser();
    if (!data.user) throw new ApiError('SESSION', 'You have been logged out');
    const { data: p, error } = await db.from('profiles').select('id, roll, full_name, role, room').eq('id', data.user.id).single();
    if (error || !p) fail(error);
    return { id: p.id, roll: p.roll, name: p.full_name, role: p.role === 'student' ? 'student' : 'warden', room: p.room || '' };
  }

  async function messState(userId: string): Promise<MessState> {
    const { data, error } = await db.from('mess_attendance').select('breakfast, lunch, dinner').eq('student_id', userId).eq('meal_date', tomorrow()).maybeSingle();
    if (error) fail(error);
    const meals: Meals = data ? { breakfast: data.breakfast, lunch: data.lunch, dinner: data.dinner } : { breakfast: false, lunch: false, dinner: false };
    return { meals, submitted: !!data, cutoffAt: cutoffToday(), locked: cutoffPassed() };
  }

  return {
    async login(roll, password) {
      if (!navigator.onLine) throw new ApiError('OFFLINE', MSG.offline);
      if (!validRoll(roll) || !validPassword(password)) throw new ApiError('AUTH', MSG.loginWrong);
      const { error } = await db.auth.signInWithPassword({ email: emailFor(roll), password });
      if (error) throw new ApiError('AUTH', MSG.loginWrong);
      return me();
    },
    async logout() { await db.auth.signOut(); },
    async currentUser() { try { return await me(); } catch { return null; } },
    async home() {
      const u = await me();
      const [mess, latest, notices] = await Promise.all([
        messState(u.id),
        db.from('complaints').select(COLS).eq('student_id', u.id).order('created_at', { ascending: false }).limit(1),
        db.from('announcements').select('id, title, created_at').order('created_at', { ascending: false }).limit(3),
      ]);
      if (latest.error) fail(latest.error);
      if (notices.error) fail(notices.error);
      const list: Notice[] = (notices.data || []).map((n) => ({ id: String(n.id), title: n.title, meta: 'Posted ' + new Date(n.created_at).toLocaleDateString(), unread: false }));
      return { mess, latest: latest.data && latest.data[0] ? toComplaint(latest.data[0] as Row) : null, notices: list };
    },
    async mess() { return messState((await me()).id); },
    async saveMess(meals) {
      const u = await me();
      const { error } = await db.rpc('save_mess_attendance', { p_breakfast: meals.breakfast, p_lunch: meals.lunch, p_dinner: meals.dinner });
      if (error) fail(error);
      return messState(u.id);
    },
    async myComplaints() {
      const u = await me();
      const { data, error } = await db.from('complaints').select(COLS).eq('student_id', u.id).order('created_at', { ascending: false });
      if (error) fail(error);
      return (data as Row[]).map(toComplaint);
    },
    async complaint(id) {
      const { data, error } = await db.from('complaints').select(COLS).eq('id', id).maybeSingle();
      if (error) fail(error);
      if (!data) throw new ApiError('NOT_FOUND', 'This complaint was not found.');
      return toComplaint(data as Row);
    },
    async submitComplaint(input) {
      const u = await me();
      if (!validDescription(input.description)) throw new ApiError('VALIDATION', MSG.description);
      const text = input.description.trim();
      const first = text.split(/[.!?\n]/)[0];
      const { data, error } = await db.from('complaints')
        .insert({ student_id: u.id, title: first.length > 40 ? first.slice(0, 38) + '…' : first, category: input.category, description: text, repair: input.repair })
        .select(COLS).single();
      if (error) fail(error);
      return toComplaint(data as Row);
    },
    async withdrawComplaint(id) {
      const { error } = await db.from('complaints').delete().eq('id', id).eq('status', 'Pending');
      if (error) fail(error);
    },
    async queue() {
      const { data, error } = await db.from('complaints').select(COLS).neq('status', 'Resolved').order('created_at', { ascending: true });
      if (error) fail(error);
      const items = (data as Row[]).map(toComplaint);
      return { pending: items.filter((c) => c.status === 'Pending').length, inProgress: items.filter((c) => c.status === 'In Progress').length, items };
    },
    async updateComplaint(id, status, note) {
      const { error } = await db.rpc('update_complaint_status', { p_id: id, p_status: status, p_note: note });
      if (error) fail(error);
      return this.complaint(id);
    },
  };
}
