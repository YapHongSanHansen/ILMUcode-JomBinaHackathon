# Bila-Bila Makan frontend

The mobile web app (PWA) for Bila-Bila Makan. On a desktop it is shown inside an iPhone-sized frame; on a phone it runs full screen and can be added to the home screen.

Built with React, TypeScript, Vite and Tailwind CSS v4. Fonts (Geist, Geist Mono, Sorts Mill Goudy) are bundled locally.

## Run it

Start the backend first (see [../backend/README.md](../backend/README.md)), then:

```bash
cd frontend
npm install
npm run dev            # http://localhost:5173
```

The dev server proxies `/api` to the backend on `localhost:8787`, so no CORS setup is needed. To try it on a phone on the same Wi-Fi, run `npm run dev -- --host` and open the Network URL it prints. The camera and microphone need HTTPS on a phone, except on `localhost`.

To point a production build at a backend on another origin, set `VITE_API_BASE` (for example `https://api.example.com`) at build time and add that origin's frontend URL to the backend's `CORS_ORIGINS`.

| Command | What it does |
| --- | --- |
| `npm run dev` | Dev server with hot reload |
| `npm run build` | Type-check and build to `dist/` |
| `npm run typecheck` | Type-check only |

## Screens

| Screen | Backend endpoints |
| --- | --- |
| Onboarding: goals and name, body details, starting-point estimates, target weight | `POST /users`, `PATCH /users/:id` |
| Today: animated eat/fast dial, first-meal check, what to eat now, ILMU check-in on how you're eating, upcoming reminders | `GET /users/:id/plan`, `POST /users/:id/plan`, `GET /users/:id/meals` |
| What to eat: suggested Malaysian meals for where you are in your routine (breaking the fast, lunch, last meal), with ordering tips | `POST /users/:id/meals`, chat |
| Full routine: 12:12, 14:10 or 16:8, a 24-hour timeline for each day | `POST /users/:id/plan` |
| Meals to keep: weekly or one-off meals the routine is built around | `GET/PUT /users/:id/kept-meals` |
| Log: week calendar, meal logging, first-week progress, eating rhythm | `GET/POST/DELETE /users/:id/meals` |
| Snap: guided camera with a circular guide and tilt level, plate size or portion question, calorie range, plate balance check (protein, vegetables, carbs) with suggestions | `POST /users/:id/calories/estimate`, `.../portion`, `POST /users/:id/meals` |
| ILMU chat: streamed replies, voice input | `GET/POST/DELETE /users/:id/chat`, `POST /users/:id/transcribe` |
| Me: waist chart and readings, reminder settings, body estimates, goals, fasting hours, light/dark theme | `GET/POST /users/:id/waist`, `PATCH /users/:id` |

## Notes

- The user id is kept in `localStorage` (`bbm.userId`). "Start over on this device" in Me forgets it.
- The theme follows the colour set in `src/index.css`. It defaults to the system light/dark preference, and the toggle in Me overrides it.
- On iPhone, the tilt level needs motion permission: tap "Enable level" on the camera screen.

## Reminders, first-meal check and suggestions

These run on the device and use only the existing backend endpoints.

- **Reminders** (`src/lib/reminders.ts`) are worked out from the saved routine: window opens, snap your first meal, a mid-window check-in, 30 minutes left, fast starts, and 30 minutes before each kept meal. They appear as an in-app banner and, with permission, as a system notification through `public/sw.js`. They fire while the app is open or in the background. Reminders with the app fully closed would need the backend to send Web Push (store a push subscription per user, and send at each reminder time with VAPID keys).
- **First-meal check** (`src/lib/plate.ts`): when the window opens, ILMU asks for a photo of the first meal. The calorie estimate's items are sorted into protein, vegetables and carbs by name (English, Malay and Chinese keywords), weighted by calories, to give a balance score and suggestions. "Ask ILMU" sends the plate to the chat for a personal answer. The day's result is kept in `localStorage`.
- **ILMU check-in** (`src/lib/insights.ts`) compares logged meals with each day's eating window and reports meals inside and outside the window, late nights, and the logging streak.
- **Meal suggestions** (`src/lib/meals.ts`) come from a curated list of Malaysian meals with rough calorie ranges, ranked by the user's goals and the current fasting phase, and shuffled once a day.

## Puasa mode

Turn it on in Me or on the routine screen, and pick your area. The day then runs on the Ramadan timetable instead of the backend routine: puasa from imsak to maghrib, then berbuka and sahur.

- **Times** (`src/lib/puasa.ts`) are calculated on the device with JAKIM's method: Subuh at the sun 20° below the horizon, Maghrib at sunset, a 2-minute ihtiyati margin, and Imsak 10 minutes before Subuh. They can differ from JAKIM e-Solat by a few minutes, and the app says so.
- **Areas:** Kuala Lumpur, George Town, Ipoh, Johor Bahru, Kuantan, Kota Bharu, Kuching and Kota Kinabalu, one representative city per group of states.
- **The timetable is shaped like the backend's plan**, so the dial, timeline, check-in and suggestions work unchanged. Reminders switch to berbuka, sahur, imsak and a berbuka plate check. Suggestions switch to berbuka, sahur and moreh meals.

Food illustrations are in `src/components/FoodIcon.tsx`, one per menu item. The app icon is `public/icon.svg`.
