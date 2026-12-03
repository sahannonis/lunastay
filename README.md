# Luna Stay website

| File | What it is |
|---|---|
| `index.html`, `styles.css`, `app.js` | The main website |
| `content.json` | All text, prices and photo lists, edited from the admin page |
| `admin.html`, `admin.js` | The admin page (open `/admin.html` on the live site) |
| `tour.html`, `tour/` | The 3D walkthrough of the third floor |
| `img/` | Photos (`name.webp` large, `name-s.webp` small) |

## Put it online (free)

1. Make a new GitHub repository (for example `lunastay`) and upload everything in this folder.
2. In the repository: **Settings → Pages → Deploy from a branch → main / root → Save**.
3. After a minute the site is live at `https://YOUR-NAME.github.io/lunastay/`.
   A custom domain (like `lunastay.lk`) can be added on the same Pages screen later.

## Set up the admin page (once)

1. On GitHub: **Settings (your profile) → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token**.
   - Repository access: **Only select repositories → lunastay**
   - Permissions: **Contents → Read and write**
2. Open `https://YOUR-NAME.github.io/lunastay/admin.html`.
3. Fill in your GitHub name, the repository name, branch `main`, paste the token, and choose an admin password.
4. That's it. Next time, just open `/admin.html` and type the password.

The token is saved in `admin-key.json`, locked with the password, so use a strong one (10+ characters).
To change the password or token later, use **Set up again** on the sign-in screen.

## How editing works

- Change prices, text, room photos, gallery, services and house notes, then press **Publish changes**.
- Photos are shrunk in the browser before upload; there is no need to resize them first.
- The live site updates about a minute after publishing.
