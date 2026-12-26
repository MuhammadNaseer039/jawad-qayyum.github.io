# Jawad Qayyum — Advocate Portfolio

A responsive, legal-professional portfolio hosted on GitHub Pages. The public site keeps its existing navy-and-gold design and loads content from `data/portfolio.json`. The separate `/admin/` panel uses the GitHub REST API to commit content and media to this repository; there is no backend or paid database.

## Repository layout

```text
index.html
style.css
script.js
data/
  portfolio.json
admin/
  index.html
  dashboard.html
  admin.css
  admin.js
  admin-ui.js
  dashboard.js
  config.js
  github-api.js
assets/
  profile/
  projects/
  certificates/
  slider/
  resume/
```

## Configure the admin

`admin/config.js` contains public repository settings (not credentials):

- Repository owner: `jawad-qayyum`
- Repository: `jawad-qayyum.github.io`
- Branch: `main`
- Authorized GitHub username: `jawad-qayyum`

Update these values if the repository or authorized account changes. Do not put a token in this file or anywhere in the repository.

Create a **fine-grained personal access token** in GitHub with:

1. Access limited to this repository.
2. **Contents: Read and write** permission.
3. An expiration date as short as practical.

The admin checks the GitHub account name, repository push access, branch access, and portfolio-file read access before opening the dashboard. GitHub does not provide a non-mutating API to verify a token's Contents write grant; an insufficient write grant is reported when a save is attempted.

## Sign in and manage content

1. Deploy the project to GitHub Pages and open `/admin/`.
2. Paste the fine-grained token into the login field. The token is stored only in `sessionStorage` for this browser tab/session and is cleared on logout or invalid-token response.
3. Edit profile, About, skills, experience, projects, education, certifications, social profiles, images, and resume. Use **Admin → Hero images** to upload or replace the image inside the profile card, and to add, edit, remove, or reorder the full-width homepage background slides. Each slide needs an image and an accessible description.
4. Select **Save changes** to fetch the latest portfolio file and SHA before creating a Git commit on the configured branch. If another portfolio update is detected, choose **Reload Latest** to discard pending edits and load the newer version, or **Cancel** to keep editing without saving. A branch update that happens during publishing is also rejected rather than overwritten.
5. Log out when finished.

Images selected in a profile, project, certificate, or resume editor are previewed and staged. Save commits the file and the portfolio JSON together. Supported images are JPG, PNG, WebP, and GIF up to 5 MB. Resume PDFs are limited to 10 MB. Existing-path replacement requires confirmation; stale file or portfolio SHA conflicts are rejected rather than overwritten. Remove an image reference before deleting a still-used asset.

The homepage hero starts with four optimized demo photos stored locally in `assets/slider/` (downloaded from Unsplash, whose standard license permits reuse); it makes no remote image requests. Manage the slide list from **Admin → Hero images**; new uploads are stored in `assets/slider/`. The separate profile-card picture is optional and stored in `assets/profile/`; when it is unset or unavailable, the existing scales illustration remains visible. The carousel pauses on hover and keyboard focus, supports manual controls, and respects reduced-motion preferences.

## Security limitations

GitHub Pages is static hosting and cannot keep a browser-used credential secret. An authorized token is necessarily available to the browser while the admin is being used. A username check or an obscured admin URL is not a security boundary; repository authorization enforced by GitHub is what limits writes. Browser extensions, malicious injected scripts, or a compromised device could access the active token.

Use only a repository-scoped, short-lived fine-grained token with the minimum required permission, never reuse a broad token, and revoke it immediately if exposed. For stronger credential isolation, use a trusted OAuth broker or a GitHub Actions workflow with a narrowly scoped secret so the write credential is never sent to the browser. Those alternatives require additional trusted server-side or workflow configuration and are not implemented as a static-only feature here.

## GitHub Pages deployment

1. Commit and push the project to the repository's `main` branch.
2. In GitHub, open **Settings → Pages**.
3. Select **Deploy from a branch**, choose `main` and `/(root)`, then save.
4. Open the Pages URL. On the custom `username.github.io` repository it is served from `/`; on a project repository the site and its `/admin/` path are relative to the project prefix.

The public site loads JSON relative to `script.js`, and the admin uses relative page/CSS/script links, so both root and project Pages URLs are supported.

## Local development and tests

Serve the repository over HTTP (for example with VS Code Live Server or Python's built-in HTTP server). Fetching JSON and using browser storage may not work correctly from a `file://` URL. Never test with a valuable PAT; use a short-lived token scoped to this repository and revoke it after testing.

Portfolio details are based on the existing website content. Projects and certifications start empty rather than containing invented information.
