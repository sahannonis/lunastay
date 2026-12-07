# Luna Stay website

| File | What it is |
|---|---|
| `index.html`, `styles.css`, `app.js` | The main website |
| `content.json` | All text, prices and photo lists, edited from the admin page |
| `admin.html`, `admin.js` | The admin page (open `/admin.html` on the live site) |
| `img/` | Photos (`name.webp` large, `name-s.webp` small) |

## Put it online (free) — Cloudflare Pages

1. Cloudflare dashboard → **Workers & Pages** → **Create application** → **Pages** → **Connect to Git**
   (if you only see Worker options, use the "Looking to deploy Pages?" link at the bottom).
2. Pick the `sahannonis/lunastay` repository → **Begin setup**.
3. Settings:
   - Production branch: `main`
   - Framework preset: **None**
   - Build command: leave empty
   - Build output directory: leave empty (or `/`)
4. **Save and Deploy**. The site goes live at `https://lunastay.pages.dev` (or a similar name).
5. Custom domain (later): the project → **Custom domains** → **Set up a custom domain**.

Every push to `main` — including **Publish changes** in the admin page — redeploys the site automatically.

## Set up the admin page (once)

1. On GitHub: **Settings (your profile) → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token**.
   - Repository access: **Only select repositories → lunastay**
   - Permissions: **Contents → Read and write**
2. Open `/admin.html` on your live site (for example `https://lunastay.pages.dev/admin.html`).
3. Fill in your GitHub name, the repository name, branch `main`, paste the token, and choose an admin password.
4. That's it. Next time, just open `/admin.html` and type the password.

The token is saved in `admin-key.json`, locked with the password, so use a strong one (10+ characters).
To change the password or token later, use **Set up again** on the sign-in screen.

## How editing works

- Change prices, text, room photos, gallery, services and house notes, then press **Publish changes**.
- Photos are shrunk in the browser before upload; there is no need to resize them first.
- The live site updates about a minute after publishing.
