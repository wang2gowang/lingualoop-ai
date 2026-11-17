Build the V1 of "LinguaLoop AI", an AI-native English learning web app (mobile-first), as specified in docs/PRD.txt (written in Chinese). Read the whole PRD carefully and implement the V1 scope it describes, especially its MVP / acceptance-criteria section: AI placement test with adaptive difficulty, six separately tracked skill dimensions with CEFR-style estimates, a personal report, personalized daily study plan, learning content, error correction, spaced-repetition review, profile updates after each session, new personalized tasks the next day, and all learning records persisted across refresh and re-login.

Constraints:
- Work only inside this folder (~/Documents/lingualoop-ai). Commit to git as you go.
- UI chrome in Chinese, learning content in English.
- Mobile-first, polished responsive design.
- AI provider configurable via env vars (e.g. OpenAI-compatible base URL + key + model); include a full fallback (seeded/mock content and rule-based grading) so the app is completely usable with no key. Document env vars in README.
- Real persistence (auth + local database such as SQLite) that survives refresh and re-login.
- Browser speech APIs are fine for TTS listening and speech-recognition speaking.
- Node 22 and npm are installed.

Done when: npm install && the dev command run cleanly, you've exercised the full acceptance flow yourself (build passes, key API routes tested), and README.md (in Chinese) explains how to run it. Finish by writing docs/REPORT.md (in Chinese) summarizing what was built, what is mock vs. real AI, deferred PRD items, and the exact commands to start it. Do not leave a dev server running when you finish.
