# Sticker Gen 2.4

Create labels, populate them from a spreadsheet, and print measured sheets in a guest workspace. The Laravel Go server serves Inertia pages. React handles editing, storage, barcode generation and printing in the browser.

See [release notes for 2.1–2.4](CHANGELOG.md) for workflow changes and compatibility.

## Local startup

Use Go as specified in go.mod, a Node version supported by package.json, npm and OpenSSL.

```sh
npm ci
npm run build
npm start
```

Open [Sticker Gen](http://127.0.0.1:18780). The local startup scripts generate an ephemeral application key and use memory sessions and cache. No database, worker, email delivery or Redis service is needed. Use `npm run dev` for Air and Vite during development. For a hosted environment, configure a persistent application key and HTTPS.

The production build generates the install icons and a versioned service worker. Load the app once on localhost or HTTPS and allow caching to finish before disconnecting. Use the same browser profile and URL offline. Where supported, install from the browser menu. When an update is offered, finish edits in all tabs, check the save status and return to the gallery to activate it.

## Fast workflows

- Press **Ctrl/Command + K** outside a text field to search commands and shortcuts. Select layers and use **More → Save artwork** to create a reusable block. Each insertion is independent.
- In text properties, enable **Shrink to fit** and set a minimum size. Check the print review for rows that still overflow. Resolve blocking issues and check each warning before continuing.
- Open **Print configurations** to save stock, page selection, copies, skipped positions, column names and a printer profile reference. Import matching data again before applying a configuration. **Production guides** offers a safe area, bleed and crop marks. Use bleed only on rectangular plain-paper layouts with clearance for the extra artwork.
- Use **Organize** to select projects, apply tags, or move them to nested paths such as `Tea/Green`. Folders exist while projects use those paths. **Recent** shows the ten latest edits. For older projects without creation dates the earliest available modification time is used.
- **Backup** shows estimated storage and when the last archive was created. A reminder appears after seven days of changes without a new backup. Dismissing it postpones the next reminder for a week.

## Working with labels

The library includes 36 new templates and six starter designs. Search by category, preview designs, star favourites or save a personal template. Food and date labels are editable illustrations. Check the content for your own products before printing. The interface supports English, Czech and Vietnamese. Sample business copy stays in its original language.


- Start from a template or choose **New design** to create a blank label, use a sheet preset or import a project. The gallery lists designs available in this browser. The studio route reopens the most recently saved design.
- Double-click text to edit. Drag a selection, its lower corner or its top handle to move, resize or rotate. Shift-click to select several layers. Hold Alt to bypass snapping. Use the layer list for overlapping objects and drag rows to reorder them.
- Drag empty space to select several objects. Use Ctrl or Command with G to group. Hold Space to pan or pinch with two fingers to zoom. Right-click for arrangement and clipboard actions. The floating toolbar also works on touchscreens.
- Use Ctrl or Command with Z, Shift-Z, C, V, D, A or S to undo, redo, copy, paste, duplicate, select all or save. Arrow keys move 0.1 mm, or 1 mm with Shift.
- In **Sheet**, set the paper, margins, gaps and label size. **Fit maximum labels** calculates the grid. **Fit grid** calculates label size from rows and columns. Invalid changes leave the last valid layout in use.
- The A4 catalog has six product entries with manufacturer links and 33 generic grids. Check the [Avery Zweckform sheet](https://www.avery-zweckform.com/produkt/universal-etiketten-3478) and [HERMA products](https://www.herma.com/label/products/sheet-labels/) against your packaging. Generic layouts are calculated from label dimensions, pitch and margins. They carry no product match. Apply a copy to customize it. Use orientation optimization only for plain paper.
- **Batch data** accepts pasted tables or UTF-8 CSV with a header row. Separate columns with commas, tabs, pipes or semicolons. Use unique headers and insert placeholders such as `{sku}` into text or codes. `{row}` and `{col}` refer to positions on the physical page. `{index}` counts labels from one. `{number}` uses the chosen start and step.
- In **Print preview**, choose quantities, a quantity column or a page range. Copies repeat the chosen pages. Tap positions on the first sheet to skip used labels. Enable cut lines for plain paper.
- Review blocking problems and warnings before printing. Barcode readability and image quality checks are estimates. Scan a test label before printing a large batch.
- Browser print uses the system print dialog. Direct PDF generates the selected pages locally with text converted to vector outlines. Outlines cannot be searched as text. Use bundled fonts and check effects such as shadows in the final file. PNG exports one label or the current sheet at 150, 300 or 600 DPI. Transparency applies to individual labels.

## Physical calibration check

Repeat this check on each printer, paper path and driver combination. Automated PDF measurements cannot confirm physical feed or registration.

1. Select the intended stock and reset printer corrections. Print the calibration page on plain paper at actual size, with scaling, margins, headers and footers disabled.
2. Measure the 100 mm line. If it differs, enter 10000 divided by the measured length in millimetres as the scale percentage. Reprint and measure again.
3. Overlay the test print on the stock and compare the first and last rows and columns. Positive X and Y offsets move artwork right and down. If the result is 1 mm too far right, reduce X by 1 mm. Check paper orientation and feed if the error varies across the sheet.
4. Save the settings under a printer profile. Select that profile and print a single sheet to confirm registration and scan actual codes before running the batch.

## Storage and compatibility

Projects live in IndexedDB in the current browser profile and origin, including the port. A stale tab can save a separate copy. If saving fails, export the active design before leaving the editor.

- **History** retains the latest 20 automatic checkpoints, created on changes at most once every five minutes, and ten named checkpoints per design. Restore in place or as a copy. Trash retains deleted items for 30 days unless permanently deleted earlier.
- **Backup** downloads a versioned `.sticker.zip` with projects, personal templates, sheet presets, reusable artwork, deduplicated images, retained history, trash, printer profiles and preferences. Review the import summary before restoring. Restored projects receive independent IDs. Store downloads outside your browser to recover from device loss or cleared site storage.
- Versions 1 and 2 remain readable. Saving uses version 2 unless automatic fitting requires version 3. Library archives with new metadata use version 2. Version 1 archives can still be restored. Save and close older tabs before upgrading IndexedDB. If an upgrade fails, reopen the browser without clearing site data. Portable `.sticker.json` files use integer micrometres, point sizes and embedded PNG, JPEG or WebP data. Private PHP asset IDs require their original images.
- Spreadsheet records stay in memory and disappear when the editor closes. Projects, checkpoints and library archives keep placeholders. Printed pages, PDF and PNG exports contain the resolved data.

The editor supports 100 layers, 500 positions per sheet, images up to 2 MiB and 4,096 pixels per side, and up to 5,000 labels and 250 pages per print job.

## Verification

```sh
go test ./...
go vet ./...
npm run types:check
npm run check
npm test
npm run build
npx playwright install chromium firefox webkit
npm run e2e
```

The account starter routes are disconnected from the public app. Their isolated tests run when DATABASE_URL points to a disposable PostgreSQL test server. Guest tests run independently.

Playwright starts an isolated server on port 18781. Chromium, Firefox and WebKit exercise touch controls, revision conflicts, CSV privacy, project files and preview workflows. Chromium also tests offline use and PDF output. The PDF suite measures artwork on six paper sizes with a 0.25 mm tolerance and independently decodes five code formats. Visual references cover the gallery and editor at 390, 768, 1024 and 1440 pixels in light and dark themes on macOS. Touch emulation should be supplemented by a hands-on tablet check.

The design model, examples, barcode and batch utilities and reference tests are adapted from Sticker Gen. The workspace follows Planner's design conventions. The starter account layouts and copy are adapted from the [Thinkycz Laravel Inertia Stack](https://github.com/thinkycz/laravel-inertia-stack/tree/a9ac805c62d35b34131bc03be202b28cc8d4fee2).
