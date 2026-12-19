# CyberSleuth AI - Git Sync & Netlify Deployment Instructions

## Part 1: Sync Local Files to GitHub

### Prerequisites
1. Install Git for Windows: https://git-for-windows.github.io/
2. During installation, select "Use Git from the Windows Command Prompt"

### Step-by-Step Git Sync

#### Open Git Bash or Windows Terminal
```powershell
cd C:\Users\Nona\Desktop\cybersleuth-ai-local
```

#### Check current git status
```powershell
git status
```

#### If not already a git repo, initialize:
```powershell
git init
```

#### Add the GitHub remote (replace if already set):
```powershell
git remote add origin https://github.com/u20040519-glitch/cybersleuth-ai
# Or update existing remote:
# git remote set-url origin https://github.com/u20040519-glitch/cybersleuth-ai
```

#### Stage all files (from first to last):
```powershell
git add .
```

#### Check what will be committed:
```powershell
git status
```

#### Commit with a descriptive message:
```powershell
git commit -m "CyberSleuth AI - complete project update - all 7 phases implemented"
```

#### Push to GitHub (you may need to authenticate):
```powershell
git push -u origin main
# Or if the default branch is master:
# git push -u origin master
```

#### If you get a "non-fast-forward" error:
```powershell
git pull origin main --allow-unrelated-histories
git push -u origin main
```

#### Verify the sync:
```powershell
git log --oneline
```

---

## Part 2: Netlify Deployment

### Option A: Connect via GitHub (recommended)

1. **Go to Netlify**: https://app.netlify.com/drop
2. **Click "New site from Git"**
3. **Connect to GitHub**: Select the repository `u20040519-glitch/cybersleuth-ai`
4. **Build settings** (Netlify will auto-detect from netlify.toml):
   - Base directory: `frontend`
   - Build command: `npm run build`
   - Publish directory: `dist`
5. **Click "Site deploy"**

### Option B: Netlify CLI

```powershell
# Install Netlify CLI
npm install -g netlify-cli

# Login
netlify login

# Initialize Netlify in the project
cd C:\Users\Nona\Desktop\cybersleuth-ai-local\frontend
netlify init

# Set environment variables (important for the API connection)
netlify env:set VITE_API_BASE_URL "https://cybersleuth-api.onrender.com/api"

# Deploy
netlify deploy
netlify publish --prod
```

### Environment Variables for Netlify

In the Netlify dashboard, go to **Site settings → Environment variables** and add:

| Variable | Value | Description |
|---|---|---|
| `VITE_API_BASE_URL` | `https://cybersleuth-api.onrender.com/api` | Base URL of the deployed API |
| `VITE_DEMO_MODE` | `false` | Set to `true` for GitHub Pages demo mode |
| `VITE_ALLOWED_HOSTS` | `.trycloudflare.com,.loca.lt,.lhr.life,localhost` | For tunnel support |

### Important Notes

1. **API Proxy**: The `netlify.toml` already includes `/api/*` rewrite rules to proxy to the backend. Make sure `VITE_API_BASE_URL` is set to your deployed API URL.

2. **SPA Fallback**: The netlify.toml includes a catch-all rewrite (`/* -> /index.html`) for React Router client-side routes.

3. **Security Headers**: The netlify.toml already includes security headers (X-Frame-Options, X-Content-Type-Options, etc.).

4. **Demo Mode**: To run the static demo (no backend required), set `VITE_DEMO_MODE=true` in environment variables. This is useful for GitHub Pages deployment.

5. **Base Path**: The `vite.config.ts` supports `VITE_BASE_PATH` for GitHub Pages sub-path deployment. For Netlify root deployment, keep `VITE_BASE_PATH` unset (default `/`).

### Post-Deployment

After the first build, Netlify will give you a site URL like `https://<random>.netlify.app`. 

- Test the site thoroughly
- If using the live backend, set `VITE_API_BASE_URL` to your actual API endpoint
- If using demo mode, the embedded snapshot of "Operation Silent Whisper" case will work without a backend

### Troubleshooting

- **404 on refresh**: The SPA fallback rewrite should handle this. Check the `_redirects` file in `frontend/public/`.
- **API calls failing**: Verify `VITE_API_BASE_URL` is set correctly.
- **Console errors**: Check that CORS is configured on the backend.
- **Build failures**: Ensure Node.js 20 is available (the netlify.toml specifies NODE_VERSION = "20").

---

## Part 3: Demo Mode Configuration (Optional)

For a fully self-contained demo that works without any backend:

1. Set `VITE_DEMO_MODE=true` in Netlify environment variables
2. The app will use the embedded snapshot of the seeded case
3. Login with: `investigator@cybersleuth.ai / Investigator!2026`
4. All features work: dashboard, investigations, evidence, forensic modules, correlation, reports

To regenerate the demo snapshot after making new analyses:
```powershell
node scripts/collect_demo_data.mjs
node scripts/deploy_github_pages.mjs
```

---

## Quick Verification Checklist

- [ ] Git remote added and pushed successfully
- [ ] Netlify site created and connected to GitHub repo
- [ ] Build completes successfully (check the build logs)
- [ ] Environment variables set (VITE_API_BASE_URL at minimum)
- [ ] Site is accessible at the Netlify URL
- [ ] Login works with seeded credentials
- [ ] Dashboard loads with real data
- [ ] Forensic modules are functional