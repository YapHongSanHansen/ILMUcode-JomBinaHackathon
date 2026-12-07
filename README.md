# Bila-Bila Makan

> **Keep the Malaysian food you love.** ILMU helps you find a fasting routine that fits your life and track how your waist changes over time.

Bila-Bila Makan is a progressive web app built for the [ILMU hackathon](https://hackathon.ilmu.ai/competitions/2).

## The problem

Malaysia consistently ranks among the highest in the region for overweight, obesity and abdominal obesity. Abdominal obesity shows up as a high waist circumference, which is one of the clearest warning signs for long-term health.

Most healthy-eating advice asks Malaysians to give up the food they grew up with. That advice rarely survives a family dinner, a mamak session with friends, or an open house. People end up choosing between being healthy and being present.

## The solution

Instead of changing **what** you eat, ILMU helps you plan **when** you eat.

You tell ILMU which meals you want to keep, such as Sunday dim sum with your parents or Friday night nasi lemak with friends. ILMU then finds a fasting routine that fits around them, so you can work towards a healthier waistline without giving up family or social time.

## How it works

### 1. Choose your goals

Three tick boxes:

| Option | Behaviour |
| --- | --- |
| Being healthy | Always ticked |
| Eat healthy | Optional |
| Malaysian food | Optional |

If you tick both **Eat healthy** and **Malaysian food**, ILMU suggests nasi campur (mixed rice, 杂饭), where you can pick your own balance of vegetables, protein and rice.

You also enter the name you would like ILMU to call you.

### 2. Tell ILMU about yourself

Enter your height, weight, age and gender. ILMU uses these to estimate your body shape, waist circumference and related measures as a starting point.

### 3. Set your target weight

Enter the weight you want to reach. ILMU uses it to shape your fasting routine.

### 4. Talk to ILMU

A conversation page where you can chat with the AI in two ways:

- **Voice:** speak and have it transcribed (speech to text)
- **Text:** type as usual

### 5. Record your first week

A calendar where you log your eating habits for the first week. Based on what you record, ILMU tells you when to eat and when to fast.

### 6. Snap your plate for a calorie estimate

A guided camera helps you take a photo that ILMU can estimate from reliably.

- **Framing guide:** the camera shows a circular outline with the instruction "Take the photo from directly above and keep the entire plate inside the circle."
- **Photo check:** ILMU only estimates from a clear photo with the full plate visible. If an edge of the plate is cut off or the photo is blurry, ILMU tells you exactly what to fix before you retake it.
- **Plate size:** enter the plate diameter in centimetres, or tap "I don't know".
  - If you give the diameter, ILMU uses it as a scale reference for portion size.
  - If you don't know it, ILMU asks one quick portion question instead, such as "How many scoops of rice?"
- **Result:** shown as an estimated calorie range, not a single number.

### 7. Plan around the meals that matter

Plan ahead by telling ILMU which meals you want to keep. ILMU builds the fasting routine around them, not the other way round.

### 8. Track your waist

Record your waist measurement over time to see how it changes.

## Built with ILMU

The app uses ILMU models through ILMU's Anthropic-compatible API.

| Feature | ILMU model |
| --- | --- |
| Conversation and calorie ranges | `ilmu-glm-5.3` |
| Reading the plate photo | `ilmu-vision-v1.3` |
| Voice input (speech to text) | `ilmu-asr-v4.2` |

The fasting routine and the body estimates are calculated in code, so they are repeatable and do not depend on the AI.

## Status

| Part | State |
| --- | --- |
| Backend API | Working and tested. See [backend/README.md](backend/README.md) for setup and the API reference. |
| PWA front end | Working. See [frontend/README.md](frontend/README.md) to run it. |

## Health disclaimer

ILMU is a lifestyle planning tool, not a medical device, and does not give medical advice. Body shape and waist figures are estimates based on the details you enter, not measurements. Calorie ranges are estimates from a photo, not a nutritional analysis.

Fasting is not suitable for everyone. Speak to a doctor before starting if you are pregnant or breastfeeding, under 18, have diabetes or another medical condition, take regular medication, or have a history of disordered eating.
