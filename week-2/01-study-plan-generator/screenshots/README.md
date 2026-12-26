# Submission Screenshots Checklist

Save your sanitized screenshots here (no API keys, `.env` contents, MongoDB credentials, or personal student data).

## Recommended Screenshots

1. `01-starter-goal.png` — **Goals page** showing the seeded synthetic React goal (`React Fundamentals`, topics `Hooks, Routing, Redux`, `Beginner`, `1.5 h/day`, deadline `+4` UTC days).
2. `02-preview-generated.png` — **Plans page** after clicking **Preview Plan** (`5 inclusive UTC days`, `7.5 total available hrs`, `Preview Only (Not Saved)` badge, and readable day-wise Gemini output).
3. `03-db-before-confirm.png` — **MongoDB view** (`studyplans` collection count = `0`) right after previewing and/or regenerating to prove neither saves documents.
4. `04-edit-and-confirm.png` — **Plans page** showing edited text in the textarea + success message + saved plan card with the **AI** badge after clicking **Confirm and Save Plan**.
5. `05-db-after-confirm.png` — **MongoDB view** showing exactly `1` saved `StudyPlan` document with matching `goalId`, `source: "ai"`, `previewId`, and the exact student-edited `generatedPlan`.
6. `06-stale-preview-409.png` — **Plans page** (or Postman) showing the `HTTP 409` stale-preview warning after editing the goal mid-preview and attempting to confirm.
7. `07-validation-400.png` — **Postman / terminal** showing `HTTP 400` rejections (e.g., past deadline, `> 30` inclusive days, invalid `goalId`, or blank/`> 50,000`-char `generatedPlan`).
8. `08-error-404-and-502.png` — **Postman / terminal** showing `HTTP 404` (unknown `goalId`) and `HTTP 502` (empty/failed Gemini response) with no leaked secrets or stack traces.
9. `09-duplicate-confirm-409.png` *(bonus)* — **Postman / terminal** showing a repeated `POST /api/plans/confirm` with the same `previewId` returning `HTTP 409` (`DUPLICATE_CONFIRMATION`) and MongoDB still showing `1` document.
10. `10-automated-tests.png` — **Terminal** output showing `node --test tests/studySchedule.test.js` (`11/11` passed) and `tests/plans.api.test.js` (`18/18` passed).
