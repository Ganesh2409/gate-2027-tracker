# GATE 2027 tracker

Open gate2027.html in your usual browser. Keep the files together. The app stores notes in IndexedDB and other records in localStorage. Opening a clone from another path or profile may show an empty dashboard. Git stores code only and does not back up study data.

## Optional private cloud sync

The tracker stays local until the owner signs in and approves sync on that device. [Supabase setup](supabase/SETUP.md) covers the single-owner migration, device approval, automatic sync and synthetic PostgreSQL test.

## Notes

The first save, drag or delete moves existing note cards to individual IndexedDB records. Refresh all devices first. Existing plain text stays readable. Formatted content uses Tiptap JSON. Search derives text in memory. A deletion leaves a small null marker for offline devices. Initial comparisons and manual backups include every note. Routine edits sync by individual note.

The browser loads g27-editor.js locally. Rebuild from editor/index.js using npm ci and npm run build in editor/. Run node rich-smoke.cjs from the tracker directory with playwright-core and Chrome available.

## Planning

- In Phases, expand Edit dates & title on a card. Past dates with unfinished topics show overdue. Complete every topic to mark a phase done.
- In Settings, choose the roadmap window, study days, priorities, phase dates, exam sessions in IST, subject weights, review intervals and focus durations. The last section edits daily tasks, syllabus additions, past papers and archived gaps.
- In Master tracker → Lectures enter exact totals and confirmed opening counts, excluding Daily entries. Blank targets use the calculated priority deadline. A manual deadline overrides the displayed date. Weekly targets use the common plan window and priority order.
- In Resources, save a title and web link. Existing subject, topic and note metadata stays with each entry. Use Retry and Reviewed to track specific practice questions. No external account data is imported.

## Emergency recovery

Append `#recovery` to the tracker URL and reload in the same browser profile to open the emergency panel. Select **Download backup** to keep a private copy outside Git. The unencrypted JSON includes saved `g27_` keys for this browser and origin, including historical dates, running timers and unknown keys.

1. Finish timers, save edits and close other tracker tabs. Choose a trusted file under **Preview restore**. Version 1 stores raw key/value string pairs and a SHA-256 checksum for accidental corruption. The checksum does not authenticate the file. Restore checks the file envelope, unique tracker keys and string values. Warnings about unfamiliar record shapes are advisory. Both downloads preserve the original strings, including unknown fields and values that are not JSON.
2. Review the counts and expand **Review storage keys**. Restore replaces the entire tracker snapshot. Local tracker keys missing from the file will be removed. Other applications' keys stay untouched.
3. Select **Save current backup** and check that the pre-restore file actually downloaded. Select **Restore snapshot** and confirm only if the preview is correct. To undo, restore the pre-restore file the same way.

Export rechecks the saved values after computing the checksum. Retry if another tab changed the data. The tracker checks for changes since preview and verifies writes before reloading. Local storage has no multi-key transactions. The tracker attempts rollback on write failure, but an interrupted browser or concurrent edits may require the pre-restore file. After restore, the page reloads in recovery mode. Select **Open tracker** to resume normal daily rollover and active timers. Use HTTPS, localhost or a trusted local Chrome file context for Web Crypto.

If older records break the UI, append #recovery to the same tracker URL and reload in the same browser profile. Recovery loads only the backup panel. Download a copy before attempting repair. You can restore a verified earlier snapshot here, including the pre-restore download. Keep both files. Never clear storage to recover it. If validation fails, no replacement is attempted. If storage is full or blocked, retain the files and retry in an isolated profile with adequate space. A successful restore verifies stored strings, not whether every tracker screen can use every value. Resource links outside HTTP(S) or containing user information remain inert.

Run `node backup-smoke.cjs` with Node 22+ and installed Chrome (set `CHROME_BIN` for a custom executable). It uses a temporary Chrome profile, synthetic records and temporary downloads, with HTTP and HTTPS requests from the test page blocked.

## Checks

With Node.js, Google Chrome and playwright-core available, run `node smoke.cjs`, `node timer-smoke.cjs`, `node timer-storage-smoke.cjs` and `node legacy-smoke.cjs`. Tests use a fresh browser context and block external HTTPS requests.
