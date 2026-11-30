# NL-Automate

Live site: **https://tcs-nl-automate.vercel.app**

## What this repository is

A static site deployed to Vercel with **zero build configuration**. There is no
`package.json`, no framework, no dependencies, and no environment variables.

| Vercel setting       | Value                |
| -------------------- | -------------------- |
| Framework preset     | Other (static)       |
| Build Command        | *(empty — none)*     |
| Output Directory     | *(empty — repo root)*|
| Install Command      | *(empty — default)*  |
| Root Directory       | *(empty — repo root)*|
| Production Branch    | `main`               |
| Environment Variables| none required        |

## Deploying

Any push to `main` triggers a production deployment automatically — the GitHub
repository is already connected to the Vercel project.

Pushes to any other branch create a **preview** deployment.

## Local preview

No tooling required. Open `index.html` directly in a browser, or serve the folder:

```bash
npx serve .
```

## Adding a real application

If you later add a framework (Next.js, Vite, etc.), update the Vercel project's
**Framework Preset**, **Build Command** and **Output Directory** to match. Do not
guess these values — set them from the framework's own documentation.
