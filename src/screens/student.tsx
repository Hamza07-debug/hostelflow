// Student screens for T1 (mess attendance) and T2 (lodge and track a complaint): S-01, S-02, S-03, S-05, S-07, S-08.
import { useCallback, useEffect, useState } from 'react';
import { api } from '../api';
import { ApiError, CATEGORIES, MSG, ago, mealWords, timeLeft, validDescription, validPassword, validRoll, type Complaint, type Meals, type User } from '../data';
import { AppBar, Banner, Button, Dialog, EmptyState, Field, Icon, ListCard, LoadProblem, OfflineBanner, Skeleton, Snackbar, StatusChip, TabBar, go, reportError, clearFlash, peekFlash, setFlash, useLoad, useOnline } from '../ui';

// ---------- S-01 Login ----------
export function Login({ onDone }: { onDone: (u: User) => void }) {
  const online = useOnline();
  const [roll, setRoll] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [touched, setTouched] = useState({ roll: false, password: false });
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState(false);
  const [problem, setProblem] = useState(false);
  const valid = validRoll(roll) && validPassword(password);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!valid || busy) return;
    setBusy(true); setWrong(false); setProblem(false);
    try { onDone(await api.login(roll, password)); }
    catch (err) { const code = reportError(err).code; if (code === 'AUTH') setWrong(true); else if (code !== 'OFFLINE') setProblem(true); }
    finally { setBusy(false); }
  }

  return (
    <div className="screen">
      <form className="content" onSubmit={submit} noValidate>
        <div className="brandblock"><span className="logo"><Icon name="bed" size={32} /></span><h1>HostelFlow</h1><p>Hostel room, mess and complaints in one place.</p></div>
        {!online && <Banner kind="offline" title="No internet connection">You need to be online to log in. Check Wi-Fi or mobile data.</Banner>}
        {wrong && <Banner kind="error" title={MSG.loginWrong}>{MSG.loginWrongBody}</Banner>}
        {problem && <Banner kind="error" title="Something went wrong on our side">Your information is safe. Try again in a minute.</Banner>}
        <Field id="roll" label="Roll number" value={roll} placeholder="e.g. 24F-0698" autoComplete="username" disabled={busy}
          onChange={setRoll} onBlur={() => setTouched((t) => ({ ...t, roll: true }))}
          error={touched.roll && !validRoll(roll) ? MSG.roll : undefined} helper={busy ? 'Checking your details.' : 'Use your university roll number.'} />
        <Field id="password" label="Password" type={show ? 'text' : 'password'} value={password} placeholder="Enter your password" autoComplete="current-password" disabled={busy}
          onChange={setPassword} onBlur={() => setTouched((t) => ({ ...t, password: true }))}
          error={touched.password && !validPassword(password) ? MSG.password : undefined} helper="At least 8 characters."
          trailing={<button type="button" className="icon-btn" aria-label={show ? 'Hide password' : 'Show password'} onClick={() => setShow(!show)}><Icon name={show ? 'visibility_off' : 'visibility'} /></button>} />
        <Button type="submit" loading={busy} disabled={!valid || !online}>{busy ? 'Signing in…' : 'Log in'}</Button>
        <p className="caption">{valid ? 'Forgot your password? Ask the hostel office to reset it.' : 'Fill in both fields to log in.'}</p>
      </form>
    </div>
  );
}

// ---------- S-02 Home ----------
export function Home({ user }: { user: User }) {
  const { data, loading, error, stale, reload } = useLoad('home', () => api.home());
  const hour = new Date().getHours();
  const greeting = (hour < 12 ? 'Good morning, ' : hour < 17 ? 'Good afternoon, ' : 'Good evening, ') + user.name;
  const unread = data ? data.notices.filter((n) => n.unread).length : 0;

  return (
    <div className="screen">
      <AppBar title="Home" />
      <main className="content">
        {stale && <OfflineBanner />}
        <h2>{greeting}</h2>
        {loading && !data && <Skeleton n={3} />}
        {error && !data && (error.code === 'OFFLINE'
          ? <LoadProblem error={error} what="your summary" onRetry={reload} home="/home" />
          : <EmptyState problem icon="cloud_off" title="Couldn't load your summary" body="Check your internet connection and try again." action="Try again" onAction={reload} />)}
        {data && (
          <>
            <div className={'mess-card' + (data.mess.locked ? ' is-locked' : data.mess.submitted ? ' is-done' : '')}>
              <span className="inline"><Icon name="restaurant" size={20} />Mess attendance for tomorrow</span>
              {data.mess.locked
                ? <><span className="big">Closed for tomorrow</span><span className="inline"><Icon name="lock" size={16} />{data.mess.submitted ? 'Saved: ' + mealWords(data.mess.meals).toLowerCase() : 'Nothing was submitted'}</span></>
                : data.mess.submitted
                  ? <><span className="big">Submitted</span><span className="inline"><Icon name="check_circle" size={16} />{mealWords(data.mess.meals)} · closes in {timeLeft(data.mess.cutoffAt)}</span><Button kind="secondary" disabled={stale} onClick={() => go('/mess')}>Edit meals</Button></>
                  : <><span className="big">Closes in {timeLeft(data.mess.cutoffAt)}</span><span className="inline"><Icon name="warning" size={16} />Not submitted yet</span><Button disabled={stale} onClick={() => go('/mess')}>Open Mess Attendance</Button></>}
            </div>
            <div className="home-grid">
              <div className="home-col">
                <div className="row-between"><h3>My requests</h3><Button kind="text" full={false} onClick={() => go('/leave')}>Apply for leave</Button></div>
                {data.latest
                  ? <ListCard title={data.latest.title} meta={data.latest.id + ' · ' + data.latest.room} status={data.latest.status} onClick={() => go('/requests/' + data.latest!.id)} />
                  : <EmptyState icon="inbox" title="No requests yet" body="Complaints and leave requests you send will appear here." action="Submit Complaint" onAction={() => go('/requests/new')} />}
              </div>
              <div className="home-col">
                <h3>Announcements</h3>
                {data.notices.length === 0 && <p className="caption">No announcements yet.</p>}
                <div>{data.notices.map((n) => (
                  <div key={n.id} className={'notice' + (n.unread ? ' is-unread' : '')}><span className={'dot' + (n.unread ? ' is-unread' : '')} /><div><p className="notice-title">{n.title}</p><p className="caption">{n.meta}</p></div></div>
                ))}</div>
              </div>
            </div>
          </>
        )}
      </main>
      <TabBar active="Home" unread={unread} />
    </div>
  );
}

// ---------- S-03 Mess Attendance ----------
const MEAL_KEYS = [['breakfast', 'Breakfast'], ['lunch', 'Lunch'], ['dinner', 'Dinner']] as const;
export function Mess() {
  const online = useOnline();
  const { data, loading, error, stale, reload } = useLoad('mess', () => api.mess());
  const [meals, setMeals] = useState<Meals>({ breakfast: false, lunch: false, dinner: false });
  const [saved, setSaved] = useState<Meals | null>(null);      // what the server has
  const [previous, setPrevious] = useState<Meals | null>(null); // for Undo
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [askSkip, setAskSkip] = useState(false);
  const [snack, setSnack] = useState<string | null>(null);
  const [locked, setLocked] = useState(false);

  useEffect(() => { if (data) { setMeals(data.meals); setSaved(data.submitted ? data.meals : null); setLocked(data.locked); } }, [data]);

  const count = MEAL_KEYS.filter(([k]) => meals[k]).length;
  const changed = !saved || MEAL_KEYS.some(([k]) => meals[k] !== saved[k]);

  async function save(next: Meals, isUndo = false) {
    setBusy(true); setFailed(false); setAskSkip(false);
    try {
      const before = saved;
      const r = await api.saveMess(next);
      setMeals(r.meals); setSaved(r.meals);
      setPrevious(isUndo ? null : before);
      setSnack(isUndo ? 'Earlier choices restored.' : 'Attendance saved for tomorrow.');
    } catch (err) {
      const e = reportError(err);
      if (e.code === 'CUTOFF') setLocked(true); else setFailed(true);
    } finally { setBusy(false); }
  }
  const confirm = () => (count === 0 ? setAskSkip(true) : save(meals));
  const closeSnack = useCallback(() => setSnack(null), []);

  return (
    <div className="screen">
      <AppBar title="Mess Attendance" />
      <main className="content">
        {(!online || stale) && <OfflineBanner />}
        {loading && !data && <Skeleton n={3} />}
        {error && !data && <LoadProblem error={error} what="mess attendance" onRetry={reload} home="/home" />}
        {data && (
          <>
            {locked
              ? <Banner kind="info" title="Closed for tomorrow">The cut-off has passed. Your saved meals are shown below. You can choose again after midnight.</Banner>
              : saved && !changed && !failed
                ? <Banner kind="success" title="Attendance saved for tomorrow">{mealWords(saved)}. You can change this until the cut-off.</Banner>
                : <Banner kind="warn" title={'Closes in ' + timeLeft(data.cutoffAt)}>After the cut-off you cannot change tomorrow's meals.</Banner>}
            {failed && <Banner kind="error" title="Couldn't save your meals">Your choices are still here. Check your internet and try again.</Banner>}
            <h3>Tomorrow's meals</h3>
            <div className="stack" role="group" aria-label="Tomorrow's meals">
              {MEAL_KEYS.map(([k, label]) => (
                <button key={k} type="button" role="checkbox" aria-checked={meals[k]} className="meal" disabled={locked || busy}
                  onClick={() => setMeals({ ...meals, [k]: !meals[k] })}>
                  <span className="box">{meals[k] && <Icon name="check" size={20} />}</span>
                  <span className="meal-text"><b>{label}</b><span>{locked ? (meals[k] ? 'Saved: eating' : 'Saved: not eating') : meals[k] ? 'Selected' : 'Not selected'}</span></span>
                  {locked && <Icon name="lock" size={20} />}
                </button>
              ))}
            </div>
            {!locked && <p className="caption">{busy ? 'Saving your choices…' : !online ? 'You can choose meals now and confirm when you are back online.' : count === 0 ? 'No meals selected.' : `${count} of 3 meals selected. Nothing is saved until you confirm.`}</p>}
            <div className="spacer" />
            {snack && <Snackbar message={snack} action={previous ? 'Undo' : undefined} onAction={() => previous && save(previous, true)} onClose={closeSnack} />}
            <Button loading={busy} disabled={locked || !online || (!changed && !failed)} onClick={confirm}>{busy ? 'Saving…' : failed ? 'Try again' : 'Confirm Attendance'}</Button>
          </>
        )}
      </main>
      <TabBar active="Mess" />
      {askSkip && <Dialog title="Skip all meals tomorrow?" body="You have not selected any meal. The mess will not prepare food for you tomorrow." cancel="Go back" confirm="Skip all" onCancel={() => setAskSkip(false)} onConfirm={() => save(meals)} />}
    </div>
  );
}

// ---------- S-05 My Requests ----------
export function Requests() {
  const { data, loading, error, stale, reload } = useLoad('requests', () => api.myComplaints());
  const [snack, setSnack] = useState<string | null>(() => { const m = peekFlash(); return m && !m.startsWith('sent:') ? m : null; });
  useEffect(clearFlash, []);
  const closeSnack = useCallback(() => setSnack(null), []);
  return (
    <div className="screen">
      <AppBar title="My Requests" />
      <main className="content">
        {stale && <OfflineBanner />}
        {!(data && data.length === 0) && <Button disabled={stale} onClick={() => go('/requests/new')}>Submit Complaint</Button>}
        {data && data.length === 0 && <EmptyState icon="inbox" title="No requests yet" body="When you report a problem or ask for leave, it will appear here with its status." action="Submit Complaint" onAction={() => go('/requests/new')} />}
        <Button kind="secondary" onClick={() => go('/leave')}>Leave Request</Button>
        {loading && !data && <><h3>Sent requests</h3><Skeleton n={3} /></>}
        {error && !data && <LoadProblem error={error} what="your requests" onRetry={reload} home="/home" />}
        {data && data.length > 0 && (
          <>
            <h3>Sent requests</h3>
            <div className="stack">{data.map((c) => <ListCard key={c.id} title={c.title} meta={c.id + ' · ' + ago(c.createdAt)} status={c.status} onClick={() => go('/requests/' + c.id)} />)}</div>
          </>
        )}
        <div className="spacer" />
        {snack && <Snackbar message={snack} onClose={closeSnack} />}
      </main>
      <TabBar active="Requests" />
    </div>
  );
}

// ---------- S-07 Submit Complaint ----------
export function SubmitComplaint() {
  const online = useOnline();
  const [category, setCategory] = useState('');
  const [description, setDescription] = useState('');
  const [repair, setRepair] = useState(false);
  const [touched, setTouched] = useState({ category: false, description: false });
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [askDiscard, setAskDiscard] = useState(false);
  const [photoNote, setPhotoNote] = useState(false);
  const valid = category !== '' && validDescription(description);
  const dirty = category !== '' || description.trim() !== '' || repair;

  async function submit() {
    setTouched({ category: true, description: true });
    if (!valid || busy) return;
    setBusy(true); setFailed(false);
    try {
      const c = await api.submitComplaint({ category, description, repair });
      setFlash('sent:' + c.id);
      go('/requests/' + c.id);
    } catch (err) { reportError(err); setFailed(true); }
    finally { setBusy(false); }
  }
  const back = () => (dirty ? setAskDiscard(true) : go('/requests'));
  const catError = touched.category && category === '' ? MSG.category : undefined;
  const descError = touched.description && !validDescription(description) ? MSG.description : undefined;

  return (
    <div className="screen">
      <AppBar title="Submit Complaint" back={back} />
      <main className="content">
        {!online && <OfflineBanner />}
        {failed && <Banner kind="error" title="Couldn't send your complaint">Nothing was lost. Check your internet and try again.</Banner>}
        <div className="field">
          <label htmlFor="category">Category</label>
          <div className={'field-box' + (catError ? ' has-error' : '')}>
            <select id="category" value={category} disabled={busy} aria-invalid={!!catError} onChange={(e) => setCategory(e.target.value)} onBlur={() => setTouched((t) => ({ ...t, category: true }))}>
              <option value="">Choose a category</option>
              {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <p className={catError ? 'field-msg is-error' : 'field-msg'} role={catError ? 'alert' : undefined}>{catError && <Icon name="error" size={16} />}{catError}</p>
        </div>
        <div className="field">
          <label htmlFor="description">Describe the problem</label>
          <div className={'field-box area' + (descError ? ' has-error' : '')}>
            <textarea id="description" value={description} maxLength={500} disabled={busy} aria-invalid={!!descError} aria-describedby="description-msg"
              onChange={(e) => setDescription(e.target.value)} onBlur={() => setTouched((t) => ({ ...t, description: true }))} />
          </div>
          <div className="row-between">
            <p id="description-msg" className={descError ? 'field-msg is-error' : 'field-msg'} role={descError ? 'alert' : undefined}>{descError && <Icon name="error" size={16} />}{descError || 'Say where it is and what is wrong.'}</p>
            <p className="caption">{description.trim().length} / 500</p>
          </div>
        </div>
        <Button kind="secondary" disabled={busy} onClick={() => setPhotoNote(true)}>Add a photo (optional)</Button>
        {photoNote && <Banner kind="info" title="Photos are not built yet">Adding a photo is designed in Figma. You can send the complaint without one.</Banner>}
        <label className="check"><input type="checkbox" checked={repair} disabled={busy} onChange={(e) => setRepair(e.target.checked)} />This needs a repair (send it to the supervisor)</label>
        {!online && <p className="caption">Your text is kept. Send it when you are back online.</p>}
        <div className="spacer" />
        <Button loading={busy} disabled={!valid || !online} onClick={submit}>{busy ? 'Sending…' : failed ? 'Try again' : 'Submit Complaint'}</Button>
      </main>
      <TabBar active="Requests" />
      {askDiscard && <Dialog title="Discard this complaint?" body="What you have typed will be lost." cancel="Keep editing" confirm="Discard" onCancel={() => setAskDiscard(false)} onConfirm={() => go('/requests')} />}
    </div>
  );
}

// ---------- S-08 Complaint Tracker ----------
export function Tracker({ id }: { id: string }) {
  const { data, loading, error, stale, reload } = useLoad('complaint:' + id, () => api.complaint(id));
  const [justSent] = useState(() => peekFlash() === 'sent:' + id);
  useEffect(clearFlash, []);
  const [ask, setAsk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function withdraw() {
    setAsk(false); setBusy(true); setFailed(false);
    try { await api.withdrawComplaint(id); setFlash('Complaint withdrawn.'); go('/requests'); }
    catch (err) { reportError(err); setFailed(true); }
    finally { setBusy(false); }
  }
  const missing = error instanceof ApiError && error.code === 'NOT_FOUND';

  return (
    <div className="screen">
      <AppBar title="Complaint Tracker" back={() => go('/requests')} />
      <main className="content">
        {stale && <OfflineBanner />}
        {loading && !data && <Skeleton n={3} />}
        {missing && <EmptyState icon="inbox" title="No complaints yet" body="When you report a problem, it will appear here with its status." action="Submit Complaint" onAction={() => go('/requests/new')} />}
        {error && !data && !missing && <LoadProblem error={error} what="this complaint" onRetry={reload} home="/home" />}
        {data && <TrackerBody c={data} justSent={justSent} failed={failed} />}
        {data && <div className="spacer" />}
        {data && (data.status === 'Pending'
          ? <Button kind="text" loading={busy} disabled={stale} onClick={() => setAsk(true)}>{busy ? 'Withdrawing…' : 'Withdraw complaint'}</Button>
          : data.status === 'In Progress' && <><p className="caption">This complaint is being worked on, so it can no longer be withdrawn.</p><Button kind="text" disabled>Withdraw complaint</Button></>)}
      </main>
      <TabBar active="Requests" />
      {ask && data && <Dialog title="Withdraw this complaint?" body={`Staff will stop working on ${data.id}. You can send a new complaint at any time.`} cancel="Keep complaint" confirm="Withdraw" onCancel={() => setAsk(false)} onConfirm={withdraw} />}
    </div>
  );
}

function TrackerBody({ c, justSent, failed }: { c: Complaint; justSent: boolean; failed: boolean }) {
  const when = (ts: number) => new Date(ts).toLocaleString([], { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
  const inProgress = c.status !== 'Pending', resolved = c.status === 'Resolved';
  const steps: Array<[string, string, boolean]> = [
    ['Submitted', when(c.createdAt), true],
    ['In progress', inProgress ? when(c.updatedAt) : 'Waiting for staff', inProgress],
    ['Resolved', resolved ? when(c.updatedAt) : 'Not yet', resolved],
  ];
  return (
    <>
      {justSent && <Banner kind="success" title="Complaint sent">Your tracking ID is {c.id}. The warden has been told.</Banner>}
      {failed && <Banner kind="error" title="Couldn't withdraw the complaint">It is still Pending. Check your internet and try again.</Banner>}
      <h3>{c.title}</h3>
      <StatusChip status={c.status} />
      <dl className="card kv">
        <div><dt>Complaint</dt><dd>{c.id}</dd></div>
        <div><dt>Category</dt><dd>{c.category}{c.repair ? ' (repair)' : ''}</dd></div>
        <div><dt>Handled by</dt><dd>{c.handledBy || 'Not assigned yet'}</dd></div>
        <div><dt>Last change</dt><dd>{ago(c.updatedAt)}</dd></div>
        {c.note && <div><dt>{resolved ? 'Resolution note' : 'Staff note'}</dt><dd>{c.note}</dd></div>}
        <div><dt>Problem</dt><dd>{c.description}</dd></div>
      </dl>
      <ol className="card timeline">
        {steps.map(([title, meta, done]) => (
          <li key={title} className={done ? '' : 'is-todo'}>{done ? <Icon name="check_circle" className="done" /> : <span className="todo" />}<span><b>{title}</b><span className="caption">{meta}</span></span></li>
        ))}
      </ol>
    </>
  );
}
