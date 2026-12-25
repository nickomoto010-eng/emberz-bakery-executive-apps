# Emberz Bakery Executive Apps

Separate applicant forms for **Staffing** and **Public Relations**, feeding one shared executive review dashboard.

## Applicant rules
- Roblox group: [Emberz Bakery](https://www.roblox.com/communities/655061088/Emberz-Bakery#!/about) (group ID `655061088`).
- Applicants of **any rank** may apply.
- Applicants must be current members of the group. Membership is checked during verification and re-checked on submission.
- Applicant fields: Roblox username, Discord username, Discord ID, plus department-specific questions.

## Deploy to Vercel
1. Import this GitHub repository into Vercel.
2. Create a Supabase project and run `schema.sql` in its SQL Editor.
3. Add these Vercel environment variables:
   - `SUPABASE_URL`: Supabase project URL.
   - `SUPABASE_SERVICE_ROLE_KEY`: Supabase service-role key (server-side only; never add to browser code).
   - `EXECUTIVE_DASHBOARD_KEY`: a long, unique secret used to unlock `/dashboard.html`.
   - Optional: `STAFFING_AVATAR_URL` and `PUBLIC_RELATIONS_AVATAR_URL` for the two Roblox avatar showcase images.
4. Redeploy after adding environment variables.
5. Applicant portal: `/`. Executive review: `/dashboard.html`.

## Important security note
The review dashboard is protected by a shared secret key. Share it only with authorized reviewers. For individual Roblox-rank-based reviewer access, add a Roblox OAuth reviewer sign-in and configure the allowed reviewer user IDs before opening access to a wider team.
