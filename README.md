# GATE 2027 tracker

Open gate2027.html in your usual browser. Keep the files together. The app stores personal records and settings in localStorage. Opening a clone from another path or profile may show an empty dashboard. Git stores code only and does not back up study data.

## Planning

- In Phases, expand Edit dates & title on a card. Past dates with unfinished topics show overdue. Complete every topic to mark a phase done.
- In Settings, choose the roadmap window, study days, priorities, phase dates, exam sessions in IST, subject weights, review intervals and focus durations. The last section edits daily tasks, syllabus additions, past papers and archived gaps.
- In Master tracker → Lectures enter exact totals and confirmed opening counts, excluding Daily entries. Blank targets use the calculated priority deadline. A manual deadline overrides the displayed date. Weekly targets use the common plan window and priority order.
- In Resources, save a title and web link. Existing subject, topic and note metadata stays with each entry. Use Retry and Reviewed to track specific practice questions. No external account data is imported.

## Local backup and restore

In Settings, select **Download backup**. Keep the JSON private and outside the repository. It is unencrypted and includes all saved `g27_` keys for this browser and origin, including historical dates, running timers and unknown keys. Unsaved form edits are excluded. Export each device separately before any migration.

1. Finish timers, save edits and close other tracker tabs. Choose a trusted file under **Preview restore**. Version 1 stores raw key/value string pairs and a SHA-256 checksum for accidental corruption. The checksum does not authenticate the file. Known data shapes are checked during import, so an export containing damaged records may need repair before restore.
2. Review the counts and expand **Review storage keys**. Restore replaces the entire tracker snapshot. Local tracker keys missing from the file will be removed. Other applications' keys stay untouched.
3. Select **Save current backup** and check that the pre-restore file actually downloaded. Select **Restore snapshot** and confirm only if the preview is correct. To undo, restore the pre-restore file the same way.

Export rechecks the saved values after computing the checksum. Retry if another tab changed the data. The tracker checks for changes since preview and verifies writes before reloading. Local storage has no multi-key transactions. The tracker attempts rollback on write failure, but an interrupted browser or concurrent edits may require the pre-restore file. After reload, normal daily rollover and active timers resume. Use HTTPS, localhost or a trusted local Chrome file context for Web Crypto.

Run `node backup-smoke.cjs` with Node 22+ and installed Chrome (set `CHROME_BIN` for a custom executable). It uses a temporary Chrome profile, synthetic records and temporary downloads, with HTTP and HTTPS requests from the test page blocked.

## Checks

With Node.js, Google Chrome and playwright-core available, run `node smoke.cjs` and `node timer-smoke.cjs`. Tests use a fresh browser context and block external HTTPS requests.
