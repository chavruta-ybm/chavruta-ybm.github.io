# Sharing one tree with the whole yeshiva

This needs accounts only you can create. Test with two people before inviting everyone. How far the
real project has got is under Status in `AGENTS.md`.

1. **Supabase.** Create a project at supabase.com. In the SQL Editor, run every file in
   `supabase/migrations/`, one at a time, in order.
2. **Invite link.** In the SQL Editor, run this with your site's address. It makes a random code and
   shows the link to send to everyone:

       insert into settings (join_code) values (replace(gen_random_uuid()::text, '-', ''))
       on conflict (only_row) do update set join_code = excluded.join_code
       returning 'https://your-site/#/join/' || join_code as invite_link;

   Whoever opens it signs in with Google and is in; nobody types a code. Anyone who has the link can
   join, so send it only to the yeshiva's own groups. Running this again makes a new link and stops
   the old one. People who already joined stay in. To see the current link without changing it:

       select 'https://your-site/#/join/' || join_code as invite_link from settings;
3. **Google sign-in.** In Google Cloud, create an OAuth client of type "Web application". Its redirect
   address is shown in Supabase under Authentication → Providers → Google. Paste the client ID and
   secret there.
   In Google's Audience screen choose External and publish the app. While it is in testing, only
   people you list there by hand can sign in. Google's sign-in screen shows the Supabase address
   instead of the app's name until the brand is verified. On the Branding screen give the site's
   address as home page and `<site>/privacy.html` as privacy policy, so publish the site first (step 5).
   Do not upload a logo there: that makes Google require verification.
4. **Keys.** Copy `.env.example` to `.env.local`. Fill in the project URL and the public key (called
   "anon" or "publishable"). Never use the `service_role` or secret key: it bypasses every rule.
5. **Publish.** `npm run build`, then upload `dist/` to any static host, for example by dragging the
   folder to Netlify. Without the two variables the build stops. Check that the site opens on the Google
   sign-in screen. The values are in the Supabase dashboard under Connect.
   They are public by design and reach every visitor's browser, but are kept out of this repository.
   Never commit the invite link: whoever has it can join.
6. **Allowed address.** In Supabase, Authentication → URL Configuration, set the site's address as the
   Site URL and add it to the redirect list.
7. **Make yourself admin.** Open the invite link, sign in, then run:

       update members set role = 'admin' where email = 'you@example.com';

8. **Bring your data.** If you started on one device: menu → save a backup there, then load it here.

## Who can do what

| | See | Add and correct | Delete |
|---|---|---|---|
| Not joined | nothing | no | no |
| Member | everything | yes | only rows they added |
| Admin | everything, and the history | yes | anything |

Admins also get, in the app: the history with undo, merging of double entries, and loading a backup.

To remove someone, delete their row in `members` and make a new invite link.
Every change is kept in `history` with who made it and what was there before.

Check Supabase's current free-plan terms before relying on it. Free projects have been paused after
a period without use, and automatic backups may not be included. Save a backup file now and then.
