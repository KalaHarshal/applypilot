# ApplyPilot M8 · Repository review

**Decision.** Make the daily application queue easier to maintain. ApplyPilot already connects job discovery, project evidence, resume versions and interview practice. The biggest friction was getting an existing spreadsheet into this workflow, choosing which applications deserve attention and keeping several cards current.

## What informed the changes

| Reference | Relevant finding | ApplyPilot decision |
| --- | --- | --- |
| [Reactive Resume · CSV handling](https://github.com/reactive-resume/reactive-resume/blob/0d44d18061487c6138e8aa2365212b64f58ab83c/apps/web/src/features/applications/csv.ts) | Application data can move between a board and a spreadsheet. Header names vary between trackers. | Accept common headings including Role, Job Description and Application Date. Preview the import and choose valid rows. Unknown stage names require correction. |
| [mquadros/job-tracker · filters](https://github.com/mquadros/job-tracker/blob/174b5deb32148479359c4a52226601516a0642d3/public/filters.js) | Exporting the filtered set makes it possible to review just one source or stage. | Default to the current view. Make all cards and sensitive text opt-in. |
| [Tecnologer/jobtracker · filtering](https://github.com/Tecnologer/jobtracker/blob/761b1c9a653173bc8b0a2c7e6f18c282ba261dca/web/src/composables/useJobFilters.js) | Users can flag top matches and filter positions. | Store a personal star separately from the computed match. A dream role can stay on the shortlist even when the skill score is modest. |
| [JobForgeX · feature overview](https://github.com/KunalScriptz/jobforgex) | The README describes moving several applications together. | Add a reviewed group update. Preserve individual event history and reject the entire group if a version changed. |
| [Job Ops · filtering](https://github.com/DaKheera47/job-ops/blob/606062d54b736fbe4e7c4043143d7bf25201744b/orchestrator/src/client/pages/orchestrator/filters/SalaryFilterPill.tsx) | Ranking and structured filters help narrow a large job feed. | Keep evidence-based skill review. Prioritize city aliases now. Salary filtering needs dependable pay periods, currencies and missing-value handling. |
| [India internship tracker](https://github.com/Sarthzk/internship-tracker) | A focused India feed is useful. Its [license](https://github.com/Sarthzk/internship-tracker/blob/6bf49ae6b74d271a2d7515af1462b52f90bf0389/LICENSE) restricts reuse. | Use employer boards directly. No listings or code from that tracker are bundled. |

These are design references. The implementation uses ApplyPilot's existing React, FastAPI and PostgreSQL stack. The comparison covers selected source files and documentation. It does not measure competitors' performance or matching accuracy.

## Live discovery on a laptop

In Discover → Watchlist, select a preset, review the provider and token, then choose Follow and sync. The local API makes outbound requests. No public deployment is needed. The computer and services must be running to refresh.

| Employer | Public endpoint | Listings returned during the check |
| --- | --- | ---: |
| Razorpay | [Greenhouse](https://boards-api.greenhouse.io/v1/boards/razorpaysoftwareprivatelimited/jobs) | 24 |
| Groww | [Greenhouse](https://boards-api.greenhouse.io/v1/boards/groww/jobs) | 10 |
| Meesho | [Lever](https://api.lever.co/v0/postings/meesho?mode=json) | 64 |

Counts change and include every role and location. Check the original listing for eligibility. Use the advanced city filter for Bengaluru or Bangalore, and Gurugram or Gurgaon. Save a search for the role you want.

## Acceptance checks

1. On a disposable demo board choose Applications → CSV and load docs/sample-applications.csv. Expect two ready rows, one duplicate with a tracking parameter and one invalid title. Close the preview and confirm the board count is unchanged. Reopen, import both valid rows and try the file again. No additional cards should be eligible.
2. Filter source to CSV and toggle Shortlist. Cedar should remain. Turn off Shortlist, choose Select, select both applications, then move them to Applied. Check each timeline. Moving a card here records a tracking decision and sends nothing to an employer.
3. Export the filtered view. Expect two rows and no Notes or Description columns by default. Review URLs and source values before sharing.
4. In two tabs open the same application. Edit it in one tab and attempt a group move using the old version in the other. The stale batch should fail without changing the other cards.

## Next priorities

1. **Explain match gaps.** Show the exact sentence behind each required or preferred skill and let users correct extraction errors. Evaluate against hand-labelled descriptions, including alternatives such as React or Angular.
2. **Track source freshness.** Distinguish an unavailable board from a closed job. Test a failed sync followed by a successful sync before automatically hiding anything.
3. **Compare internship compensation.** Store currency, monthly stipend or annual salary, and range as distinct fields. Keep undisclosed amounts visible and never mix monthly and annual amounts in one sort without a clear conversion rule.
4. **Review duplicate candidates.** Offer manual merge with timeline and resume history retained when the same opening appears on multiple sites. Different URLs can represent the same opening, and the same title can represent separate openings.
