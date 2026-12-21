// True only for the static GitHub Pages build. In that build the site is a
// public, read-only snapshot backed by `api/content.json` + `uploads/` in the
// repository; editing happens locally and is synced into the repo.
export const STATIC_SITE = import.meta.env.VITE_STATIC_SITE === '1';
