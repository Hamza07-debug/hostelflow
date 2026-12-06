"""End-to-end check of the three core tasks, error, empty, locked, offline and session-expired states.
Run:  npm run build && npx vite preview --port 4173 &   then   python3 tools/e2e.py [screenshot-folder]
"""
import re
import sys
from playwright.sync_api import sync_playwright, expect

BASE = 'http://localhost:4173/'
OUT = sys.argv[1] if len(sys.argv) > 1 else None
results = []

def check(name, fn):
    try:
        fn(); results.append((name, True, ''))
    except Exception as e:  # noqa: BLE001
        results.append((name, False, str(e).split('\n')[0][:160]))

def shot(page, name):
    if OUT: page.screenshot(path=f'{OUT}/{name}.png', full_page=True)

def see(page, text):
    expect(page.get_by_text(text, exact=False).first).to_be_visible(timeout=6000)

def login(page, roll, pw, query=''):
    page.goto(BASE + query + '#/login'); page.evaluate('localStorage.removeItem("hostelflow.session")'); page.reload()
    page.get_by_label('Roll number').fill(roll); page.get_by_label('Password', exact=True).fill(pw)
    page.get_by_role('button', name='Log in').click()

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    def new(width=360, height=800):
        ctx = browser.new_context(viewport={'width': width, 'height': height}, device_scale_factor=2)
        ctx.route('**/fonts.g*/**', lambda r: r.abort())
        return ctx, ctx.new_page()

    # ---- S-01 Login ----
    ctx, page = new()
    page.goto(BASE + '#/login')
    def t():
        expect(page.get_by_role('button', name='Log in')).to_be_disabled(); see(page, 'Fill in both fields to log in.'); shot(page, 'app-S-01-disabled')
    check('S-01 Log in is disabled until both fields are valid', t)
    def t():
        page.get_by_label('Roll number').fill('24F698'); page.get_by_label('Password', exact=True).fill('abc'); page.get_by_label('Roll number').focus()
        see(page, 'Enter at least 8 characters.'); page.get_by_label('Password', exact=True).focus(); see(page, 'Enter your roll number like this: 24F-0698.')
    check('S-01 field validation messages', t)
    def t():
        page.get_by_label('Roll number').fill('24F-0698'); page.get_by_label('Password', exact=True).fill('wrongpass1'); page.get_by_role('button', name='Log in').click()
        see(page, 'Roll number or password is wrong'); shot(page, 'app-S-01-error')
    check('S-01 wrong password error', t)
    def t():
        page.get_by_label('Password', exact=True).fill('hostel123'); shot(page, 'app-S-01-default'); page.get_by_role('button', name='Log in').click(); see(page, 'Mess attendance for tomorrow')
    check('S-01 login routes a student to Home', t)

    # ---- T1 ----
    def t():
        login(page, '24F-0698', 'hostel123', '?cutoff=open'); see(page, 'Not submitted yet'); see(page, 'Leaking sink in washroom'); see(page, 'Water off Sunday'); shot(page, 'app-S-02-default')
        page.get_by_role('button', name='Open Mess Attendance').click(); see(page, "Tomorrow's meals")
        page.get_by_role('checkbox', name='Breakfast').click(); page.get_by_role('checkbox', name='Dinner').click(); see(page, '2 of 3 meals selected'); shot(page, 'app-S-03-default')
        page.get_by_role('button', name='Confirm Attendance').click(); see(page, 'Attendance saved for tomorrow'); see(page, 'Breakfast and dinner'); shot(page, 'app-S-03-success')
    check('T1 submit mess attendance from Login to saved confirmation', t)
    def t():
        page.goto(BASE + '?cutoff=open#/home'); see(page, 'Submitted'); shot(page, 'app-S-02-submitted')
    check('T1 Home shows Submitted afterwards', t)
    def t():
        page.goto(BASE + '?cutoff=open#/mess'); see(page, "Tomorrow's meals")
        page.get_by_role('checkbox', name='Breakfast').click(); page.get_by_role('checkbox', name='Dinner').click(); see(page, 'No meals selected.')
        page.get_by_role('button', name='Confirm Attendance').click(); see(page, 'Skip all meals tomorrow?'); shot(page, 'app-S-03-skip-dialog')
        page.get_by_role('button', name='Go back').click(); expect(page.get_by_text('Skip all meals tomorrow?')).to_have_count(0)
    check('T1 empty path: zero meals asks for confirmation', t)
    def t():
        page.goto(BASE + '?cutoff=open&fail=save#/mess'); see(page, "Tomorrow's meals"); page.get_by_role('checkbox', name='Lunch').click()
        page.get_by_role('button', name='Confirm Attendance').click(); see(page, "Couldn't save your meals"); expect(page.get_by_role('checkbox', name='Lunch')).to_have_attribute('aria-checked', 'true'); shot(page, 'app-S-03-error')
    check('T1 error path: failed save keeps the choices', t)
    def t():
        page.goto(BASE + '?cutoff=passed#/mess'); see(page, 'Closed for tomorrow'); expect(page.get_by_role('checkbox', name='Lunch')).to_be_disabled(); expect(page.get_by_role('button', name='Confirm Attendance')).to_be_disabled(); shot(page, 'app-S-03-locked')
    check('T1 locked after the cut-off (FR-10)', t)

    # ---- T2 ----
    def t():
        page.goto(BASE + '#/requests'); see(page, 'Sent requests'); shot(page, 'app-S-05-default')
        page.get_by_role('button', name='Submit Complaint').click(); expect(page.get_by_role('button', name='Submit Complaint')).to_be_disabled()
        page.get_by_label('Category').focus(); page.get_by_label('Describe the problem').fill('Sink'); page.get_by_label('Category').focus(); page.get_by_label('Describe the problem').focus(); page.get_by_label('Category').focus()
        see(page, 'Write at least 10 characters so staff can understand the problem.'); page.get_by_label('Describe the problem').focus(); see(page, 'Choose a category.'); shot(page, 'app-S-07-error')
    check('T2 error path: validation messages on Submit Complaint', t)
    def t():
        page.get_by_label('Category').select_option('Maintenance'); page.get_by_label('Describe the problem').fill('The shower in the Block B second-floor washroom has no hot water since Monday.')
        page.get_by_label('This needs a repair').check(); shot(page, 'app-S-07-default'); page.get_by_role('button', name='Submit Complaint').click()
        see(page, 'Complaint sent'); see(page, 'HF-C-0143'); see(page, 'Pending'); see(page, 'Waiting for staff'); shot(page, 'app-S-08-default')
    check('T2 lodge a complaint and see its tracking ID and Pending status', t)
    def t():
        page.get_by_role('button', name='Withdraw complaint').click(); see(page, 'Withdraw this complaint?'); page.get_by_role('button', name='Keep complaint').click()
        page.get_by_role('button', name='Back').click(); see(page, 'Sent requests'); see(page, 'The shower in the Block B second-floor'); 
    check('T2 withdraw asks first; Back returns to My Requests with the new complaint listed', t)
    def t():
        page.goto(BASE + '#/requests/new'); page.get_by_label('Describe the problem').fill('Some text typed'); page.get_by_role('button', name='Back').click(); see(page, 'Discard this complaint?'); page.get_by_role('button', name='Keep editing').click()
    check('T2 Back with typed text asks before discarding', t)
    def t():
        login(page, '24F-0641', 'hostel123'); see(page, 'No requests yet'); page.goto(BASE + '#/requests'); see(page, 'When you report a problem or ask for leave'); shot(page, 'app-S-05-empty')
    check('T2 empty path: a student with no requests sees the empty state', t)
    def t():
        page.goto(BASE + '?fail=load#/requests'); see(page, "Couldn't load your requests"); see(page, 'Try again'); shot(page, 'app-S-24-error')
    check('S-24 load error offers Try again', t)
    def t():
        page.goto(BASE + '#/home'); see(page, 'Mess attendance for tomorrow'); ctx.set_offline(True); page.evaluate("location.hash='#/requests'")
        see(page, 'No internet connection'); shot(page, 'app-S-25-offline'); ctx.set_offline(False)
    check('S-25 offline state', t)
    def t():
        page.goto(BASE + '#/home'); see(page, 'Mess attendance for tomorrow')
        page.evaluate("(() => { const s = JSON.parse(localStorage.getItem('hostelflow.session')); s.lastUsed = Date.now() - 31 * 60000; localStorage.setItem('hostelflow.session', JSON.stringify(s)); location.hash = '#/requests'; })()")
        see(page, 'You have been logged out'); shot(page, 'app-session-expired'); page.get_by_role('button', name='Log in again').click(); see(page, 'Roll number')
    check('App-wide: session expired dialog returns to Login', t)
    def t():
        page.goto(BASE + '#/staff'); expect(page).to_have_url(re.compile(r'#/login$'), timeout=4000)
    check('FR-02 signed-out user cannot open a staff page', t)
    ctx.close()

    # ---- T3 ----
    ctx, page = new(720, 800)
    def t():
        login(page, 'W-001', 'warden123'); see(page, 'Needs action first'); see(page, 'Pending complaints'); shot(page, 'app-S-12-default')
        page.get_by_role('button', name='Open Pending Actions').click(); see(page, 'Pending Actions'); shot(page, 'app-S-13-default')
    check('T3 warden lands on the pending-work queue and opens Pending Actions', t)
    def t():
        page.get_by_role('button', name='Leave', exact=True).click(); see(page, 'No leave requests are waiting'); shot(page, 'app-S-13-empty'); page.get_by_role('button', name='Clear filter').click(); see(page, 'Leaking sink in washroom')
    check('T3 empty path: filter with no result offers Clear filter', t)
    def t():
        page.get_by_role('button', name='Leaking sink in washroom').click(); see(page, 'Resolution note'); shot(page, 'app-S-16-default')
        page.get_by_role('radio', name='Resolved').click(); page.get_by_role('button', name='Save Update').click(); see(page, 'Add a short note saying what was done before you mark this Resolved.'); shot(page, 'app-S-16-error')
    check('T3 error path: Resolved needs a note', t)
    def t():
        page.get_by_role('radio', name='In Progress').click(); page.get_by_label('Resolution note').fill('Plumber called. He will come tomorrow morning.'); page.get_by_role('button', name='Save Update').click()
        see(page, 'Status saved'); see(page, 'Status changed to In Progress.'); shot(page, 'app-S-16-success')
        page.get_by_role('button', name='Undo').click(); see(page, 'Change undone. Status is Pending again.')
    check('T3 update a complaint status with a note, then Undo', t)
    def t():
        page.get_by_role('radio', name='Resolved').click(); page.get_by_label('Resolution note').fill('Washer replaced by the plumber. Leak stopped.'); page.get_by_role('button', name='Save Update').click()
        see(page, 'Mark this complaint as Resolved?'); shot(page, 'app-S-16-confirm'); page.get_by_role('button', name='Mark as Resolved').click(); see(page, 'Status changed to Resolved.')
    check('T3 Resolved asks for confirmation, then saves', t)
    def t():
        page.goto(BASE + '#/home'); expect(page).to_have_url(re.compile(r'#/staff$'), timeout=4000)
    check('FR-02 warden cannot open student pages', t)
    ctx.close(); browser.close()

ok = sum(1 for r in results if r[1])
for name, passed, why in results: print(('PASS  ' if passed else 'FAIL  ') + name + ('' if passed else '\n      ' + why))
print(f'\n{ok} of {len(results)} checks passed')
sys.exit(0 if ok == len(results) else 1)
