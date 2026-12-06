# HostelFlow demo video script (about 4 minutes)

Record the screen at phone width (browser DevTools, 360 x 800) for the student parts and at 720 wide for the warden part. Every member speaks for about one minute. Use the demo accounts from the README.

| Time | Speaker | On screen | What to say |
|---|---|---|---|
| 0:00 | Balaj | Title slide or Login screen | "This is HostelFlow, our hostel room, mess and complaint app for CS3014 Phase 4. I am Balaj, with Hamza and Zaryab. We will show our three core tasks, one error state and one empty state." |
| 0:15 | Zaryab | Login. Type `24F698` and a 3-letter password, then fix them | "Login uses the university roll number. The fields check the format, and the button stays disabled until both are valid." |
| 0:30 | Zaryab | Log in as `24F-0698`. Home | "Home shows what needs attention first: the mess cut-off countdown, my latest complaint with its status, and the three newest announcements." |
| 0:45 | Zaryab | **T1.** Open Mess Attendance, tick Breakfast and Dinner, Confirm | "Task one: submit tomorrow's meals. I tick breakfast and dinner and confirm. The banner and the snackbar tell me it was saved." |
| 1:05 | Zaryab | Untick everything, Confirm, show the dialog, Go back | "If I select nothing, the app asks before skipping all meals, so it cannot happen by mistake." |
| 1:20 | Hamza | **Error state.** Open `?fail=save#/mess`, change a meal, Confirm | "Here the save fails. The message says what went wrong, my choices are kept, and I can try again." |
| 1:35 | Hamza | Open `?cutoff=passed#/mess` | "After the cut-off the rows are locked, with a lock icon and words, not only a grey colour." |
| 1:45 | Hamza | **T2.** Requests tab, Submit Complaint, leave fields empty then fill them, Submit | "Task two: lodge a complaint. Category and description are checked before sending. After sending I get a tracking ID and the status Pending." |
| 2:15 | Hamza | Complaint Tracker: status chip, details, timeline, Withdraw dialog | "The tracker shows who is handling it and each step. Withdraw asks for confirmation first." |
| 2:30 | Hamza | **Empty state.** Log out, log in as `24F-0641`, open Requests | "A new student has no requests, so the screen explains that and offers Submit Complaint." |
| 2:45 | Balaj | **T3.** Log in as `W-001`. Queue, Open Pending Actions | "Task three is the warden's. Rana Sb lands on one queue of pending work, instead of three registers." |
| 3:00 | Balaj | Filter Leave (empty), Clear filter, open the leaking sink complaint | "A filter with no result offers Clear filter. Opening a complaint shows the student's details and the problem." |
| 3:15 | Balaj | Choose Resolved with no note, Save; then In Progress with a note, Save, Undo | "Resolved needs a note, and the message says so. I set In Progress with a note and save. The snackbar lets me undo." |
| 3:40 | Balaj | Choose Resolved with a note, Save, confirm the dialog | "Marking Resolved asks for confirmation because it closes the complaint." |
| 3:50 | Hamza | Switch back to the student, open the same complaint | "The student now sees the new status and the warden's note." |
| 4:00 | Balaj | Closing slide: Figma link, GitHub link, live URL | "The design is in Figma, the code is on GitHub, and the links are in Section 1 of our report. Thank you." |

Checklist before recording: each core task from start to finish, one error state (1:20), one empty state (2:30), and all three voices.
