# Bila-Bila Makan backend

The API behind the Bila-Bila Makan PWA. It stores profiles, meals and waist readings, builds the fasting routine around the meals a user wants to keep, and talks to ILMU for chat, voice input and photo calorie estimates.

## Run it

Requires Node.js 24 or later.

```bash
cd backend
npm install
cp .env.example .env    # then add your ILMU key to .env
npm run dev             # http://localhost:8787, restarts on change
```

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the server and restart on file changes |
| `npm start` | Start the server once |
| `npm test` | Run the test suite (no network or ILMU key needed) |
| `npm run typecheck` | Type-check with TypeScript |

Data is kept in a SQLite file at `backend/data/app.db`, created on first run. Both that folder and `.env` are ignored by git.

## How ILMU is used

| Feature | ILMU model | Notes |
| --- | --- | --- |
| Conversation, coach note | `ilmu-glm-5.3` | Streamed. Each turn is given the user's profile, routine, logged meals and waist readings. |
| Calorie range | `ilmu-glm-5.3` | Sizes each item from the plate area or the portion answer. |
| Reading the photo | `ilmu-vision-v1.3` | Names the food and locates the plate. |
| Voice input | `ilmu-asr-v4.2` | Tested with WebM (Chrome), M4A (Safari), MP3 and WAV recordings. |

The fasting routine and the body estimates are calculated in code, not by the AI, so they are repeatable and keep working if ILMU is unavailable.

## API

All paths start with `/api`. Bodies are JSON unless marked multipart. Errors look like `{ "error": { "code", "message", "details" } }`, and `message` is written to be shown to the user.

There are no accounts yet: creating a user returns an `id`, and the app keeps it on the device and uses it in every path.

### Onboarding and profile

| Method and path | Purpose |
| --- | --- |
| `POST /users` | Create a user. Only `name` is required; the rest can be patched in step by step. |
| `GET /users/:id` | Profile with body estimates |
| `PATCH /users/:id` | Change any profile field |

Fields: `name`, `eatHealthy`, `malaysianFood`, `heightCm`, `weightKg`, `age`, `gender` (`male` or `female`), `targetWeightKg`, `fastingHours` (12, 14 or 16).

The response always has the same shape:

- `user`: the stored fields, plus `beingHealthy: true` and `profileComplete`.
- `estimates`: BMI and category (Asian cut-offs), body fat, estimated waist, waist-to-height ratio and risk, body shape. Null until height, weight, age and gender are all set.
- `target`: kilograms to lose, target BMI, and a warning if the target is below the healthy range.
- `fasting`: `{ eligible: true }`, or `{ eligible: false, reason }` for under-18s and underweight users.
- `foodSuggestion`: the nasi campur suggestion, when both `eatHealthy` and `malaysianFood` are ticked.

### Meal calendar

| Method and path | Purpose |
| --- | --- |
| `POST /users/:id/meals` | Log a meal: `eatenAt` (`2026-12-31T19:30`, local time), `name`, optional `note`, `kcalMin` and `kcalMax`, `source` |
| `GET /users/:id/meals?from=&to=` | Meals in a date range (default: last 7 days) plus a `habits` summary |
| `DELETE /users/:id/meals/:mealId` | Remove a meal |

### Meals to keep and the fasting routine

| Method and path | Purpose |
| --- | --- |
| `GET /users/:id/kept-meals` | List the meals the user wants to keep |
| `PUT /users/:id/kept-meals` | Replace the list. Each meal has `label`, `time` (`22:30`), optional `durationMin`, and either `dayOfWeek` (0 = Sunday, weekly) or `date` (one-off) |
| `POST /users/:id/plan` | Build and save a routine. Optional: `startDate`, `days` (1 to 14), `fastingHours`, `coachNote: false` to skip the ILMU introduction |
| `GET /users/:id/plan` | The latest routine, with `now` saying whether to eat or fast at this moment and until when |

How the routine is built:

- The usual eating window ends at 20:00, or near the user's own usual last meal once three or more days are logged.
- A kept meal always stays. The window slides to cover it, and the days on either side shift so the fasts around it stay on target where possible.
- When a fast has to be shorter, the day is marked `shortFast` and its `notes` say so.
- A routine is refused with `fasting_not_recommended` for under-18s and underweight users.

### Conversation

| Method and path | Purpose |
| --- | --- |
| `POST /users/:id/chat` | Send `{ "message" }`. The reply streams as server-sent events. |
| `GET /users/:id/chat` | Conversation history |
| `DELETE /users/:id/chat` | Clear the history |
| `POST /users/:id/transcribe` | Multipart, field `audio`. Returns `{ "text" }` to put in the message box. |

Chat events: `delta` with `{ text }` for each fragment, then `done` with `{ reply }`, or `error` with `{ code, message }`.

### Calorie camera

`POST /users/:id/calories/estimate` is multipart:

| Field | Meaning |
| --- | --- |
| `photo` | The photo from the guided camera (JPEG, PNG or WebP, up to 12 MB) |
| `plateDiameterCm` | Plate diameter, 10 to 50. Leave out when the user taps "I don't know". |
| `tiltDegrees` | Optional. How far the phone was from flat, from the device's motion sensor. |

It answers with one of three statuses:

1. `retake`: the photo cannot be used. `issues` lists what to fix, each with a `code` and a `message` to show as-is.

   | Code | When |
   | --- | --- |
   | `blurry` | The photo is out of focus |
   | `too_dark` | Not enough light |
   | `cut_off` | The plate runs off the photo. `edges` names which sides, and the message says which way to move the phone. |
   | `not_from_above` | `tiltDegrees` is over 15 |
   | `no_food`, `no_plate` | Nothing to estimate from |

2. `need_portion`: the plate size is unknown. Show `question` (for example "How many scoops of rice?"), then send the answer to `POST /users/:id/calories/estimates/:estimateId/portion` as `{ "answer" }`.

3. `estimated`: `totalKcal` is a `{ min, max }` range, with a range per item in `items`, the `assumptions` behind it, and any `warnings`.

Blur and darkness are measured on the server before any AI call, so those retakes come back instantly.

## Known limits

- **No authentication.** Anyone who knows a user id can read that user's data. Add sign-in before this is used by real people.
- **No rate limiting.** Every chat message, photo and recording spends ILMU quota.
- **Calorie ranges vary.** The same photo can give ranges that differ by a few hundred kcal between runs, and a full estimate takes about 10 seconds.
- **Photo checks were tuned on a handful of sample photos.** The blur threshold and the plate detection should be re-checked on real phone photos of Malaysian meals.
- **Angled shots are only blocked when the app sends `tiltDegrees`.** Without it, an oval-looking plate gets a warning, not a retake.
- **Waist and body fat are estimates** from published formulas (Deurenberg for body fat, Relative Fat Mass solved for waist), not measurements.
