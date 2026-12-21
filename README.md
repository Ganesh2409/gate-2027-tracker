# GATE 2027 tracker

Open gate2027.html in your usual browser. Keep the files together. The app stores personal records and settings in localStorage. Opening a clone from another path or profile may show an empty dashboard. Git stores code only and does not back up study data.

## Planning

- In Phases, expand Edit dates & title on a card. Past dates with unfinished topics show overdue. Complete every topic to mark a phase done.
- In Settings, choose the roadmap window, study days, priorities, phase dates, exam sessions in IST, subject weights, review intervals and focus durations. The last section edits daily tasks, syllabus additions, past papers and archived gaps.
- In Master tracker → Lectures enter exact totals and confirmed opening counts, excluding Daily entries. Blank targets use the calculated priority deadline. A manual deadline overrides the displayed date. Weekly targets use the common plan window and priority order.
- In Resources, save web links with subject, topic and notes. Use Retry and Reviewed to track specific practice questions. No external account data is imported.

## Checks

With Node.js and Google Chrome installed, run npm install --no-save --package-lock=false playwright-core followed by node smoke.cjs. Tests use a fresh browser context and block external HTTPS requests.
