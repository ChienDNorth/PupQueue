# Changelog
## v5.12.1
- Safer: other websites can no longer keep the PupQueue server running after its pages are closed.
- Safer: "Open" refuses more kinds of files that can run code when opened, such as disk images (.iso, .img, .vhd) and Office files with macros (.docm, .xlsm, .pptm).
## v5.12.0
- Google Calendar: logged and planned work is titled exactly as in PupQueue (for example "Commission - Vgen - Title - 35.65USD - Paid", following the title order setting), and the Calendar page shows the same title. Renaming an item updates its events right away.
- The event note now also lists the price and payment state, the client's name, email and social media accounts.
## v5.11.1
- Queue: the Time filter sits right after Priority, and is called 排期与死线 in Chinese.
- When Time is set to the due date (截止), the quick picks (this month, next month, next 3 months), the month counts and the month filter all use the due date; the last quick pick reads "No due date" (无截止日期).
- Chinese hint: Ctrl+click also picks single months.
## v5.11.0
- Queue: the Timeline filter is now called Time (时间) and sits with the other filters instead of under Advanced filters.
- Time can sort by the timeline (排期) or by the due date (截止): pick one at the top of its menu, then soonest or latest first. Items without one go last. The month picks still filter by timeline.
## v5.10.3
- The big "FINISHED" (已完成) on finished cards sits a little higher, so less of it is covered.
- Edit window: add a reference board with the small + right after the "Reference board" heading.
- On the Board each reference board gets its own line; on the Queue boards sit a little further apart.
## v5.10.2
- The big "FINISHED" (已完成) on finished cards is smaller and back to its first look (soft green, no outline or glow), still on the line under the chips.
## v5.10.1
- The big "FINISHED" (已完成) on finished cards sits lower, on the line under the chips, so the title, priority and seal no longer cover it, and it has a brighter mint-to-teal colour with a crisp edge and a soft glow.
## v5.10.0
- Reference boards: reference images now sit on a Reference board. Add more with "+ Add a board" in the edit window (3 at most by default; change it in Settings > Data > Reference boards). Click a board's name to rename it ("Reference board 1, 2, 3..." until you do), and drag the handle (or press Alt+Up / Alt+Down in the name) to reorder. Cards and the details show each board's pictures under its name.
- Custom emoji: the picker offers colour squares, circles and hearts (🟥🟧🟨🟩🟦🟪...). The emoji still goes in front of the title of Google Calendar events.
- Finished cards show a big see-through "FINISHED" behind their top right corner, under the green seal, instead of "Finished!" where the due date was.
- Chinese: 项目, 任务 and 待办 are now called 主题, 单元 and 画布.
## v5.9.4
- Typing Chinese (or another language with an input method) in the search bar shows the results right after the word is picked, instead of only after pressing Backspace.
## v5.9.3
- The search bar works with any language: typing Chinese, Japanese, Korean and other languages that use an input method no longer loses the half-typed word, and the search runs once the word is picked.
## v5.9.2
- The black server window shows a big warning (in English and Chinese) not to close it, since closing it stops PupQueue.
- Chinese: clearer wording for several labels, hints and messages.
## v5.9.1
- Files that can run programs are never opened from a click: Python scripts (.py, .pyw...), help files (.chm), app installers (.msix, .appx...) and a few more joined the list.
- Google Calendar: the priority in an event's description is in your language, like the rest of it.
- Google Calendar: when the connection drops just as an event is made, the next sync updates that event instead of making a second copy.
- The "can it be finished in time?" check is quicker with many time records.
## v5.9.0
- New field: Timeline (排期), the month you plan to work on an item; pick a day too if you know it. Set it in the edit window or in the details (Time section). It shows on cards (Queue and Board) and in its own column on the Projects page.
- Queue > Advanced filters > Timeline: sort soonest first or latest first (items without a timeline go last), quick picks (This month, Next month, Next 3 months, No timeline), and a month grid with how many items each month has. Tick several months; Shift+click ticks every month in between. The Show button says how many items will be left.
- Pin to top: the pin button in the details puts an item first on the Queue, the Board and the Projects page, whatever the order or sorting. Pinned items are still sorted among themselves and still follow the filters. Click the pin on the card to unpin.
- Cards are laid out in blocks: title and chips on top, then the facts (timeline, price, estimate, time spent) in a shaded box with the client and notes under it and the countdown beside them, then files, todos and buttons. On the Board the countdown sits above the facts, and the facts take two to a row.
## v5.8.1
- On the Board, the priority shows just its bars icon; hover it to see the name.
- Priority names are translated everywhere (cards, menus, filters, Settings, the Projects page), and search finds tasks by the translated name too.
## v5.8.0
- Dragging a task or project to Completed on the Board pops the confetti too (a small puff for a todo, where it was dropped).
- Settings > Animations > Confetti has a Size: Small, Medium (as before) or Big. Bigger means more bits, larger ones, flying higher.
## v5.7.1
- Reference and WIP files that aren't pictures (pdf, txt, docx...) show a tile with their kind and file name. Clicking one in the details opens it in the computer's own app instead of downloading it. Files that can run programs (exe, bat...) are not opened this way.
## v5.7.0
- Cards show the days left in big on the right ("2 days" big, "left" small under it; "还剩" small, "15天" big), with "Due date:" and the date under it. Close due dates are bright yellow; past ones red, with the date in a lighter red. Finished cards show "Finished!" there instead, and a big green tick in the top right corner.
- Mark done turns into that green tick at once, while its 7-second countdown runs; click it again to undo.
- The stopwatch button sits right after the card's title (on the Board it stays beside Mark done, and the priority moves to the chips so the buttons fit beside the title; the chips sit next to the countdown instead of under it).
- The Log work window has a "Start the stopwatch" button: it times the chosen item from now instead of typing the times.
- The header (Create, Projects, Queue, Board…) stays at the top while scrolling.
- Confetti pops over the page when you mark a task or project done, and a small puff when you tick a todo. Turn it off in Settings > Animations, which now has its own section (the Animations switch moved there from Display).
## v5.6.1
- The "done in time" check no longer counts a parent's estimate on top of its children's: the larger one counts. 10 tasks of 10 hours in a 50-hour project count as 100 hours; in a 150-hour project, as 150. Time recorded on anything inside a project is taken off the project's own estimate.
## v5.6.0
- Due dates show how many days are left ("3 days left", "due today", "2 days overdue") on cards, in the details and on the Projects page.
- A due date that has passed is red. One that is close turns yellow: 7 days or fewer by default, changed or turned off in Settings > Due dates.
- New check (on by default): can everything be finished in time with your work hours? Work is done in order of due date, then priority (high to low); what's left of an item is its estimate minus the time already recorded on it, and items without a due date follow their parent's. Hours already recorded today and this week are taken off what's free. A due date that can't be met turns yellow with a ⚠ that says why.
- Settings > Due dates: the days you work, the most hours a day and a week (8 and 40 by default), and whether to warn only when something can't be finished in time, or also when fewer than 4 spare hours (changeable) are left.
## v5.5.3
- The Drawing type and Paid filters on the Queue and Projects pages are now buttons named just "Drawing type" and "Paid". Each opens a list of checkboxes, so you can tick several types or payment states at once; "All" is ticked by default and ticking it clears the others. The button shows how many are ticked.
## v5.5.2
- The Paid filter on the Queue and Projects pages has a "Partially paid" option; "Paid" now lists only fully paid items. The Projects list shows the same three-state chip.
## v5.5.1
- The paid chip on cards and in the details now has three states: Unpaid (with a ✕), Partially paid when the amount paid is above 0 but below the price, and Paid when it covers the price (or no amount is noted). The title part shows "Partially paid" too.
## v5.5.0
- New WIP images (过程图) for projects, tasks and todos: a section in the item's details where you click the tile or drop files to add progress pictures; they save at once. They are not offered when creating an item, and an item's edit window lists them too so you can remove one. Saved in the same photos folders, named after the item with `_WIP`.
- WIP images only show in the details; Settings > Display > "Show WIP images on cards" puts them on the cards too.
- "Reference photos" are now called "Reference images".
- Reference and WIP images can be dragged onto their tile instead of picking them in the file chooser. A file dropped elsewhere on the page no longer opens in the tab.
- Any file can be added as a reference or WIP image (pdf, gif, txt, ...); files that aren't pictures show as a tile with their extension. Settings > Data > "Allowed file formats" limits which ones (empty = any). The ⓘ next to both fields leads to that setting.
- Files that could run code in the browser (html, svg, ...) are downloaded instead of opened.
- The Create menu shows each kind's icon before its name.
## v5.4.6
- Photos uploaded in a task window that was never saved (the browser or PupQueue closed first) are deleted the next time PupQueue starts, so every kept photo belongs to a task and sits in in_progress_photos/ or finished_task_photos/.
- The task window's photo picker is now an "Add photos" tile next to the thumbnails instead of the browser's plain file button.
## v5.4.5
- Uploaded photos of unfinished tasks are now kept in task_records/photos/in_progress_photos/, next to finished_task_photos/. Finishing a task still moves its photos to finished_task_photos/ (and back if it is reopened); Settings > Data still clears the finished photos. Photos already in task_records/photos/ move into in_progress_photos/ the next time PupQueue starts.
## v5.4.4
- Logged work and planned blocks show the item's drawing type before its title, like "Commission - Test3" or "Drawing Swap - Test4", on the Calendar page and in the events copied to Google Calendar (already copied events are renamed at the next sync). Items without a type show just the title.
## v5.4.3
- PupQueue stops by itself when you close it in the browser: about 10 seconds after the last PupQueue tab or window is closed, the server (and its black window) ends, so nothing keeps running in the background. Moving between pages or reloading doesn't stop it.
- If the browser closes without saying goodbye (a crash, or a tab put to sleep), PupQueue stops after 3 minutes without hearing from any page. Open PupQueue again to continue.
## v5.4.2
- On first start (or if one was deleted), PupQueue creates all its folders and files next to itself: task_records/ with active.csv, completed.csv, time_records.csv and the photos folders, and settings.json. Everything is found relative to where PupQueue is, so the whole folder can be moved or copied to another computer.
## v5.4.1
- Windows app: PupQueue.exe runs without installing Python. Put it in any folder and double-click it; the browser opens, and your tasks and settings are saved in that folder next to the exe. Close its window to stop it.
- Opening PupQueue while it is already running now just opens it in the browser, instead of starting a second copy that could overwrite the first one's changes.
## v5.4.0
- New Insights page (/insights): totals and charts of your logged work for the last 7 days, 30 days, 12 months or a custom range, each compared with the period before.
- Tiles show the time worked, money earned (per currency), jobs worked on or finished, and the number of returning customers.
- Column charts of the time worked and money earned per day (per month for longer ranges, per year past three years); point at or Tab to a column to see its value.
- "Where the work comes from" ranks platforms (the client's first social media) or drawing types by time worked, jobs or money earned, with the share of each.
- Customers lists everyone with a job in the period, with their jobs, time and earnings. Jobs with the same client name, email or social media handle are one customer; one with two or more jobs in all is marked Returning.
- A job is any item with a price or client information; time and payments on the items inside it count toward it. Earned counts paid items by their paid time (the amount paid, or the price when that's empty). Planned time isn't counted.
- Calendar: a planned block is logged as time spent automatically once its end time has passed (its item moves to WIP, like logging it by hand).
- Earned shows the money in every currency. Settings > Payments > Currencies shown on Insights picks which are shown; the others fold into "+N". Pointing at the amounts (or Tab to them) unfolds all of them, also when they don't fit the tile.
- Board: a broom button at the top right of the Completed column clears the column after 7 seconds (the items stay saved; reopening one brings it back). Click it again within the countdown to undo; pointing at it again pauses the countdown.
- Settings > Board > Clean up Completed: keep only the latest N finished items in the Completed column and clear older ones automatically (0 = never), and a Clear Completed now button that asks first.
- Mark done: pointing at the button again during its countdown pauses it, like the Completed broom. Both countdown bars move more smoothly.
- The Completed column's info explains that only the newest 10 are shown by default and that this can be changed in Settings.
- Fixed: in the window for a new or edited item, fields other than the title couldn't be clicked.
## v5.3.0
- Calendar page: events from your linked Google Calendar now show next to your time records, timed ones as light-blue blocks in the day and all-day ones under the date. They are read-only here; click one to open it in Google Calendar. PupQueue's own copied events aren't shown twice.
- Calendar page: clicking a time record or planned block opens its item's details panel, like on the Queue. To change or delete the record itself, click it under Time records there (dragging it on the calendar still works too).
- Log work everywhere: a "+ Log work" button on every card (next to Mark done) and next to Time spent in the details panel opens the Log work window for that item, on any page.
- Details panel: Estimate and Due in the Time section can be changed by clicking them, like Basic information.
- Cards always show Time spent next to Estimate (0min when nothing is logged yet; planned blocks don't count). Price, Estimate and Time spent sit in one row with the due date on its own row below, so the card is less crowded.
- Events copied to Google Calendar now carry the item's basics under the note: its type (project, task or todo), status, priority, due date, drawing type, client name and other information.
## v5.2.2
- Linking Google Calendar is simpler: six short steps, each with a button that opens the exact Google page. Instead of copying the client ID and secret, upload the file Google offers to download (typing them by hand is still possible). The "Publish app" step is highlighted, because an app left in Testing is signed out by Google every 7 days; once published, the link lasts until you disconnect. When connected, the steps fold away.
- Settings opens on Calendars the first time.
## v5.2.1
- Stopwatch check: Enter in the time box only sets the time (1h becomes 01:00:00) and moves to the Log work button; pressing Enter again logs it. Enter on a checkbox no longer logs.
- Logging from the stopwatch keeps the time Stop was pressed as the end; a corrected time spent moves the start back (Stop at 3:00 PM with 1h logs 2:00–3:00 PM).
- New Calendars category at the top of Settings, where Google Calendar is linked. "Time & calendar" is now called "Time records". Coming back from Google's sign-in opens Calendars.
- Icons come in three sizes used everywhere: small next to text and in labelled buttons, medium for stand-alone icons (type circle, settings gear, arrows), large for the round ▶ / ■ / ✓ buttons. The priority bars match their label, and the buttons at the bottom of Board cards stay on one line.
## v5.2.0
- Stopping the stopwatch no longer saves the time straight away. The "Working on" card shows the time spent so you can correct it, written any way you like (1h, 1h30min, 1.5h, 90 for minutes, 1:30 or 01:30:00; it is shown back as 01:30:00), choose Log work and/or Mark done, then confirm. The 🗑 button throws the time away. Until you confirm, nothing is saved, the card stays when you go to another page, and another item can't be started.
- Safety: the server answers a request of the wrong shape with an error instead of dropping it, and a hand-edited settings.json with a wrong value no longer stops the app from loading. Photos over 50 MB are refused before they are read. Another website can no longer cancel a Google sign-in in progress, and the page can no longer choose the id of a new item.
## v5.1.1
- The ▶ stopwatch button is drawn like the Mark done button (the same ring and an outlined mark), so the two look like a pair. The stop button matches the size of a finished check.
- The "Working on" bar is now a card: the item's title large, its parents and start time under it, and a big clock (00:00:03) with a round stop button.
## v5.1.0
- Calendar: taller hours and larger text in the blocks; the hour labels and times are short (4am, 5:45pm).
- Dragging to add time shows a "(No title)" block with the start, end and length, e.g. "4 – 5:45am · 1h45min" (always in 15-minute steps). Moving a block or dragging its end shows the same, and every block shows its length.
- The time window is called Log work for time before now and Plan work for time after now.
- The Item list is now a Title box that searches your items as you type; the matches show in a list under it (with each item's type and parent) that stays open while you type. Arrow keys and Enter pick one. "+ New work" switches it to make a new task with the typed title; "Search existing" switches back.
- Planned work has a reminder for Google Calendar, 30 minutes before by default; change it (or turn it off) in the Plan work window. Google Calendar reminds you; PupQueue itself doesn't.
## v5.0.0
- Stopwatch: a round ▶ button on every card, Projects page row, details panel and each item in a project's or task's Children list starts timing that project, task or todo. While it runs, a bar under the header on every page shows what you are working on (with its parents), when it started and the running time; Stop ends it. Starting another item stops the current one, so only one runs at a time.
- Every stopwatch run is kept as a time record with its exact start and end. The details panel shows the time spent (an item's time includes the items inside it) and lists every record; each one links to its day on the Calendar. Cards show the time spent too.
- New Calendar page (/calendar), by week or by day: time records are solid blocks in the item's type colour, planned work is dashed. Drag on an empty part of a day (or click it) to add time, drag a block to move it (also to another day), drag its bottom edge to change its end, click it to change the item, times or note, or to delete it. "Add time" adds the last hour for the selected item. The header shows the time spent and planned in the days shown; a red line marks now.
- Blocks that start after now are planned work; the rest is time spent. A planned block stays planned until it is moved.
- Recorded time starts an item: starting the stopwatch, or adding time before now, moves a Waitlist or Ready item to WIP (with its parents, and ending a snooze). It can still be moved back by hand. Turn it off in Settings > Time & calendar.
- Google Calendar sync (Settings > Time & calendar): connect your own Google Cloud OAuth client (Desktop app) once, and finished time records and planned blocks are copied to the calendar you choose. Changing, moving or deleting a record, renaming an item or its parents, or switching to another calendar updates Google Calendar in the background; if Google can't be reached it tries again every 10 minutes. Events made in Google Calendar are not copied back.
- Deleting an item also deletes its time records.
- Data: time records are kept in task_records/time_records.csv; the Google sign-in in task_records/google.json (private, never sent to the page).
## v4.0.0
- Projects, Queue, Board and Settings are now separate pages with their own addresses (/projects, /queue, /board, /settings). The Back button, bookmarks and opening a page in a new tab work, and each page has its own tab title. "/" still opens the page used last.
- The search text, filters and the open details panel stay when you go to another page (for as long as the browser tab is open).
- An info link from another page opens Settings at that setting and highlights it.
- Leaving a page while a Mark done countdown runs finishes the item instead of losing the countdown.
- The page language is set for screen readers and translation tools.
- Under the hood: the single index.html is split into one HTML file per page, one stylesheet (static/css/style.css) and one shared script plus one script per page (static/js/). The code is laid out in a standard style (2-space indent, one statement per line, semicolons). The server only serves this fixed list of files.
## v3.4.2
- Mark done is also a round check button at the top right of every card, in the details panel header, on each task in a project's Children list and in a new column on the Projects page. The footer of cards and the details panel keep the button with its label.
- On the Projects page, the 7-second Mark done countdown runs along the bottom edge of the row.
- Clicking a button inside a Projects page row no longer opens the row's details as well.
- On a narrow card the buttons next to the title drop below it, so the title stays readable.
- New icon for tasks (a pencil).
## v3.4.1
- Clicking the dark area around the task window closes it, like Cancel. If something was changed, it asks first. Pressing inside the window and letting go outside (selecting text) doesn't close it.
- Changing the priority or removing a social media row in the task window now counts as a change, so leaving asks first.
- Clicking an empty part of the page closes the details panel. Clicking a card or row still switches to it, and buttons, fields, menus and info icons leave it open.
## v3.4.0
- Every shortcut can now be changed in Settings > Shortcuts, including moving a todo or row up and down, crossing out a todo, and adding a tag. Help texts show your own keys.
- Info icons across the app: each Board column, the Queue and Projects page filters, the Projects page, the details panel, and most fields in the task window. Click one to keep it open; most end with a link that jumps to the setting behind it. Escape closes it.
- The settings buttons next to "Add todo", on the Completed column and in the task window are now info icons with that link.
- Settings are regrouped by where they show: Display (theme, animations, type icon colours, custom emoji), Projects (agile names, Projects page order, todo order, deleting with children) and a new Board category (Completed column, todos on the board).
## v3.3.1
- Settings > Shortcuts is one list: every key on the left, what it does on the right, all in the same style. The keys you can change have a colored border; click one, then press the new keys.
- The list leaves out keys that work the way you'd expect anyway (Enter / Space to open, Enter to add or search, Escape to close or cancel). They still work.
## v3.3.0
- Info icons: most setting descriptions now sit behind an ⓘ that shows the text when you point at it (or Tab to it). Descriptions you need to use a field stay on the page. The two info buttons in the task window work the same way.
- Settings > Shortcuts lists the other keys too: Enter / Space to open, Alt+↑/↓ to move, X to cross out, Enter to add, Escape to close or cancel.
- Finished date: the details panel shows when an item was finished, finished cards show it, and the Projects page shows it under the Completed badge. Items finished before v2.3 use their created date.
## v3.2.1
- Settings > Projects: the two todo settings are now one Todos card, with the small headings "On the board" and "Order".
## v3.2.0
- Projects page: drag a row to move it. Drop it on a project (for a task) or a task (for a todo) to put it inside; drop it on the top or bottom half of a row to place it right before or after; drop a task or todo on "No parent" to take it out of its parent. A spot that breaks the rules slides the row back and a message says why. Alt+↑/↓ on a row moves it one place.
- Moving a Ready or WIP item into a Waitlist parent brings that parent to Ready or WIP too, the same as changing the item's status.
- New setting, Settings > Projects > Projects page order: by priority then due date (the default, as before), by priority then your dragged order, or fully by hand. Finished items always stay at the bottom.
- Projects page filters: search, status (including "Unfinished"), priority, drawing type and paid. Each match shows under its parents, which are faded when they don't match themselves.
- Details panel: Basic information shows plain values; click one (or press Enter on it) to change just that field, and it saves right away. Escape or clicking away leaves it unchanged. Parent, title, drawing type, price and currency, amount paid, paid time, payment method and status can all be changed here.
- Details panel: Paid is a green or red badge that switches between Paid and Unpaid with one click.
- A project's details list its tasks in the Projects page order. Drag a task (or press Alt+↑/↓ on it) to change the order, and each one has an Edit button, like the todos inside a task.
## v3.1.1
- Estimated time: a number after minutes, like 1min30, is read as 1 minute, because seconds aren't kept. A note under the field says the number was left out and shows how to write hours instead (e.g. 1h30min). In English and Chinese.
- A half minute rounds up the same way every time: 0.5 is 1 minute, 2.5 is 3 (it used to round 0.5 down to 0 and 2.5 down to 2).
- An estimate with hundreds of digits gets the normal "can't read that time" message instead of failing silently.
- A field sent empty (null) is cleared instead of being saved as the word "None".
- A broken request can no longer freeze saving for the whole app.
- Starting with port 0 (python pupqueue.py 0) opens the port that was actually picked.
## v3.1.0
- In a task's details, every todo under Children has a small three-line handle on the right to show it can be dragged up or down. It's only a sign: clicking it does nothing.
- Smoother todo dragging: the todo you pick up lifts out of the list (highlighted, with a shadow) and follows the mouse, a dashed slot shows where it will land, and the other todos slide out of the way. Letting go glides it into place; Escape puts it back. On touch screens, drag by the handle. Turning off Animations keeps dragging but without the sliding.
- Safety: only PupQueue's own page can use the app. Other websites open in your browser can no longer add or change tasks, change settings, delete finished photos, or read your task list.
- Saving no longer loses a task when task_records/active.csv or completed.csv is open in another program such as Excel. The save is refused before anything changes, and a message says to close the file and try again.
- A new todo (or task) that starts in Ready now moves its parent out of Waitlist too, the same as moving one by hand.
- A photo that another program has open no longer breaks saving: it keeps its old file name until a later save.
- Removed unused icon images and two unused texts.
## v3.0.4
- Custom emoji (renamed from "Emoji" in Settings > Projects): when on, every project, task and todo gets a small emoji button before its title, on cards, the Projects page and the details panel. Click it to pick an emoji, or type or paste your own and press Enter; "Remove emoji" clears it. Items without one show a faint dashed smiley button. The edit window uses the same picker.
- The emoji picker is bigger and tidier: 32 emojis in a grid, the current one highlighted.
- Settings > Projects > Type icon colours: the colour pickers are all the same short width.
## v3.0.3
- A crossed-out todo's mark is gray instead of red.
- Done and crossed-out todos move to the bottom of their list. To keep them where they are, turn off "Move done and crossed-out todos to the bottom" in Settings > Projects, or with the gear at the right of any todo list's add box.
- Drag a todo up or down its list to change the order (or press Alt+↑/↓ on it). The order is kept on the card and in the task's details.
## v3.0.2
- Wording: items are now called parents and children. The details panel shows "Parent" and "Children", the edit window says "Parent (Project)" or "Parent (Task)", and delete questions talk about children.
- The "Advanced filters" button has a + icon on its left.
- Every project, task and todo has a round coloured icon before its title (cards, todos on a card, the side list, the Projects page and the details panel) showing which kind it is. Pick the colours in Settings > Projects > Type icon colours.
- Emoji (Settings > Projects, off by default): when on, the edit window has an emoji button before the title. Pick one from the list, type any emoji, or choose "No emoji". Turning the setting off hides the emojis but keeps them.
- Todos are a plain checklist: click one to mark it done, hold it (or press X) to cross it out, click it again to undo either. Done and crossed-out todos leave the cards on the queue and board but stay under Children in their task's details.
- A task's details have a text box under Children: type a todo and press Enter to add it. Each todo there has an Edit button for the full window.
- "+ Create > Todo" opens a small window with only the title, its task, due date and priority. Editing a todo later shows every field.
## v3.0.1
- Projects page redone as a list: each project is a row you open (›) to see its tasks, and each task opens to show its todos. Every row shows a coloured type icon, status, priority, progress (finished items inside, as a bar and a count), due date (red when late), estimate and paid. Click a row to see its details on the right. Expand all / Collapse all buttons, and a count of projects, tasks and todos at the top.
## v3.0.0
- Projects, tasks and todos: a project holds tasks, and a task holds todos. Every item has its own card, status and details. Tasks from earlier versions stay tasks.
- "+ Add task" is now "+ Create": click it to pick Project, Task or Todo. In the window that opens, pick which project (or task) it belongs to; the info icon at the top right explains what the chosen kind is.
- Todos: tick them off on their task's card, or type in the box under the list and press Enter to add one. Ticking finishes the todo; unticking puts it back in Waitlist.
- Moving a todo to Ready or WIP moves its task there too, and the task's project with it. Items only move forward (Waitlist, then Ready, then WIP); finishing a todo or task never finishes the item above it.
- Board: projects and tasks are shown; todos are hidden unless you turn on "Show todos on the board" (Settings > Projects).
- New Projects page: every project with its tasks and their todos, like folders. Click an item to open it and show its details; items without a project are listed at the end.
- Queue: the ☰ button opens a side list of projects. Click a project to see its tasks, a task to see its todos, and the queue scrolls to that card.
- The details panel shows the item's parent and what is inside it, with a button to add a task (to a project) or a todo (to a task).
- Deleting a project or task that has items inside asks whether to delete them too or keep them (kept items lose their parent). Tick "Don't ask again" to remember the answer; change it in Settings > Projects.
- New setting "Agile project management" (Settings > Projects, off by default): projects, tasks and todos are called initiatives, epics and stories.
## v2.4.1
- Search box: clicking it makes the box wider, and long text wraps onto more lines instead of scrolling out of view.
## v2.4.0
- Task search moved to its own spot at the top right, above the filters, with a magnifier icon. It sits in the same place on the board.
- Advanced filters: the filter bar now shows only priority, drawing type and paid. Price range, estimate time, show snoozed and show finished are under the "Advanced filters" button; click it to show or hide them. The button stays highlighted while any of those filters is in use.
## v2.3.1
- Task search: a search box above the queue and the board finds tasks by what you type. Matching is loose, so each word only needs its letters in order inside one word of the task (title, type, priority, status, client, email, social handles, payment method, notes): "comm sket" finds "Commission - Sketch". Escape clears it, and in the queue it works together with the other filters. The search stays when you switch between queue and board.
## v2.3.0
- Queue filters: the priority filter drops the "and above" choices and adds "Priority: high to low" and "Priority: low to high" sorting.
- Price range: a small window with a two-handle slider, or type the lowest and highest price. It opens with the last range you used.
- Estimate time: pick a range of estimated time the same way, and sort shortest to longest or longest to shortest.
- Settings moved to a gear icon in the top right corner; hovering it shows "Settings" in your language.
- Board: the Completed column shows only the latest finished tasks (10 by default). Change the number in Settings > Display, or with the gear on the Completed column.
- Payment method: when a task is paid you can record how (Wechat, Alipay, Paypal, Stripe, Zelle, Venmo, Vgen by default). Edit the list and upload an icon for each method in Settings > Payments.
- New tasks start in Ready or Waitlist by priority: Critical, High and Medium are ready, Low and Lowest wait. Choose by hand in the task window (the info icon explains it) or change which priorities are ready in Settings > New tasks. This replaces the old rule (unpaid commissions waited).
- New setting "Paid tasks go to Ready" (Settings > New tasks, off by default): a paid task goes to Ready instead of Waitlist, including a Waitlist task when it gets marked paid.
- Settings are regrouped: Display (theme, animations, Completed column), New tasks (default priority, default due time, Waitlist or Ready), Task details (drawing types, social media, title format), Payments (currency, payment methods), Shortcuts, and Data (photos of finished tasks, settings file).
- Settings: clicking a category rolls open the list of its settings on the left; click one to jump to it.
- Settings search: type in the box above the categories to find a setting. Matching is loose, so "pay meth" or "pymt" finds Payment methods; Enter opens the first result, Escape clears the search.
- New setting "Animations" (Settings > Display, on by default): turn it off to stop all movement on the page. The Mark done countdown bar still runs so you can see the time left.

## v2.2.5
- Photo thumbnails are bigger on task cards and in the task window.

## v2.2.4
- Photo thumbnails in the task window are bigger, so they are easier to see.

## v2.2.1
- Board column colours are more vibrant, in both themes.

## v2.2.0
- Snoozing a task moves it to Waitlist instead of hiding it from the board. When the snooze ends (or is cancelled) it goes back to the column it came from (e.g. WIP or Ready). Moving a snoozed task to another column by hand ends the snooze.

## v2.1.0
- Board: each column has its own background colour (Waitlist lavender, Ready blue, WIP amber, Completed green), matched to the light and dark themes.

## v2.0.0
- Task window: Enter finishes the field you are in instead of creating the task; Shift+Enter creates (or saves) the task. In Other information, Enter still starts a new line.
- Settings > Shortcuts: change both keys (click a shortcut, press the new keys). Saved in `settings.json` and checked by the server; each shortcut needs its own keys.
- Each open task card has a Mark done button. Clicking it starts a 7-second countdown bar; the task then moves to Completed. Clicking it again during the countdown cancels.
- Queue filters: a Show finished checkbox adds completed tasks to the list.

## v1.3.0
- Settings reorganised: categories on the left (General, Tasks, Storage, Settings file), one group of settings on the right.
- Every setting saves as soon as you change it; no Save button.
- Drawing types, social media choices and the title format are tag lists: type a name and press Enter to add, click a tag to rename it, x to remove it, drag to reorder.
- The priority list is no longer editable (Critical, High, Medium, Low, Lowest); the default priority is still a setting.
- Settings are kept in `settings.json` in the project folder, created on first start. Settings > Settings file shows its location and contents, downloads it, and loads a settings file (partial files are fine; invalid ones change nothing).
- Settings are validated on the server, so a hand-edited or uploaded file can't store bad values.
- Fix: two changes saved at the same moment could overwrite each other, and a page load could catch a settings or task file mid-save (on Windows a save could even fail). Saves and loads are now serialised and the settings file is written atomically.
- A broken hand-edited `settings.json` no longer stops the app; it runs on the defaults until the next save.
- Fix: the task form keeps a task's type or social media name even after it was removed from the lists.

## v1.2.0
- Fix: the theme you pick is saved the moment you pick it. Before, it was only a preview until Save, so the next reload (e.g. saving a task) reverted it to the system theme.
- Photos are saved as `task_records/photos/<task title>.png` (`_2`, `_3` for more) and renamed when the title changes.
- Each task's row in the CSV holds the address of its photos (`task_records/photos/<title>.png`, several separated by `;`; empty if none).
- Finishing a task keeps it in `completed.csv` and moves its photos to `task_records/photos/finished_task_photos/`; moving it back out of Completed moves them back.
- Deleting a task (finished or not), or removing one of its photos, deletes the file; an upload you cancel is removed too.
- On start, existing photos are renamed after their task and old partial addresses (`photos/x.png`) are rewritten as full ones.
- Settings > Storage: delete all finished-task photos at once.
- Task cards reorganised (title, chips, price/estimate/due, client, notes, thumbnails, actions); smaller buttons and one type scale across the pages; task counts on the toolbar and board columns.
- Language selector moved to the top right of every page.
- Snooze is a menu: 1 hour, 2 hours, 1 day, 2 days, 7 days, or custom; snoozed tasks get a Cancel snooze button (also in the detail panel).

## v1.1.0
- Price currency choice: per task, with a default in Settings (USD for English, CNY for Chinese unless overridden).
- Estimated time is normalised when you finish typing (`90min` -> `1h30min`; no unit = minutes; also `1.5h`, `1d2h`, `1h30`, `1.5小时`).
- Due date uses a new calendar picker; time defaults to a full hour, set in Settings (default 12:00 AM).
- Add/Edit task window split into Title / Basic information / Time / Client information; priority moved to the top right as a signal-bar icon; click it (here or on any task card) to pick Critical / High / Medium / Low / Lowest.
- Client email is validated in the browser and on the server.
- Click a task to open a detail panel on the right (status can be changed there).
- Blue & white light theme and a dark blue theme, matched to the priority icon; pick in Settings (default: follow the system).
- Page scales with the window width so text stays readable on large monitors.
- Fix: reference photos now upload (Chinese file names broke the upload) and are stored in `task_records/photos/`.
- Data folder renamed `task records/` -> `task_records/` (existing data is moved automatically on start).
- Footer shows version and author.
- Fix: snooze times were stored in UTC but read as local time.

## v0.1.0 – V1 commission queue
Tasks (type, priority, price, paid details, estimate parsing, due, client contacts, notes, photos), snooze, filtered queue page, drag-and-drop board, CSV storage (active/completed), settings, en + zh locales.
Known limits: no CSV size rollover yet; no Google Calendar yet.
