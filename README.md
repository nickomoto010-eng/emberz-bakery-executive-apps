# Emberz Bakery Executive Applications

Separate applicant forms for **Staffing** and **Public Relations**, feeding one shared executive review dashboard.

## Applicant rules
- Roblox group: [Emberz Bakery](https://www.roblox.com/communities/655061088/Emberz-Bakery#!/about) (group ID `655061088`).
- Applicants of **any rank** may apply.
- Applicants must be current group members. Membership is checked during verification and again on submission.
- Applicants may have one active application per department.

## Supabase
Run the database setup in Supabase SQL Editor. The app uses the `executive_applications` and `application_settings` tables.

## Vercel environment variables
Set these in the Vercel project (Production, Preview, and Development as appropriate):
- `SUPABASE_URL`: Supabase project URL.
- `SUPABASE_SERVICE_ROLE_KEY`: Supabase service-role key. Server-side only; never expose it in browser code.
- `REVIEWER_ACCESS_CODES`: JSON array mapping private reviewer codes to Roblox user IDs, for example:
  `[{"code":"REPLACE_WITH_A_LONG_RANDOM_PRIVATE_CODE","userId":"123456789","username":"Reviewer"}]`
  Give each authorized reviewer a different, private code. Do not share a common code.
- No Roblox OAuth is used.

## Reviewer permissions
- The API checks each code against its mapped Roblox user ID, verifies that account is still in group `655061088`, and reads its current group rank from Roblox on every dashboard API request.
- **Executive Manager (EM) and above** can open and use the review dashboard.
- **Managing Junior (MJ) and above** can close/reopen applications.
- Rank thresholds are discovered from the group's role list by matching the role names `Executive Manager` and `Managing Junior`. Keep those role names present in the group.
- Acceptance remains disabled until the multi-review approval workflow is implemented. Reviewers can mark applications under review or rejected.

## Routes
- Applicant portal: `/`
- Executive review: `/dashboard.html`
- Review API: `/api/review`
