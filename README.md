# RupeeWise — Spend Smarter & Save More

> **Track 3: Save More Money (RESOLUTION 03)**  
> *"Build a tool that helps people spend smarter and save more."*

RupeeWise is a zero-dependency Node.js personal finance copilot built around Indian Rupees (`₹`), the **50 / 30 / 20 budget rule**, behavioral cooling-off guardrails, and **Sarvam AI** multilingual financial coaching.

---

## Sarvam AI Deep Integration

| Sarvam Capability | Model / Endpoint | Role in RupeeWise |
| --- | --- | --- |
| **Quick AI Expense Parser** | `sarvam-105b-conversations` (`/v1/chat/completions`) | Parses natural-language INR entries like `"Paid ₹680 for Zomato dinner"` into `type`, `bucket`, `category`, `amount`, and `description` (`POST /api/transactions/parse`). |
| **Impulse Guard Decisioning** | `sarvam-prism` (`/v2/systemone`) | Evaluates cooling-off wishlist purchases (`POST /api/wishlist/:id/evaluate`) for impulse risk, 50/30/20 bucket, and 48-hour buyer regret (`1–5`). |
| **Smart Money Advisor** | `sarvam-105b-conversations` (`/v1/chat/completions`) | Audits leaks, wants ratio, and savings jars to deliver personalized `₹` savings actions (`POST /api/advice`). |
| **Regional Advice & Voice Brief** | `sarvam-translate:v1` & `bulbul:v4-flash` | Translates advisor guidance into Hindi, Tamil, Marathi, Gujarati, or Bengali and plays it aloud via **Listen**. |
| **Voice & Copilot Drawer** | `saaras:v4`, `sarvam-105b-conversations` | Embedded **Sarvam AI Studio** drawer (`public/sarvam-widget.js`) for voice expense questions (`/api/sarvam/*`). |

When `SARVAM_API_KEY` is unset or offline, RupeeWise runs cleanly on its built-in deterministic Indian finance analyzer and parser.

---

## Features

- **50 / 30 / 20 Visual Budget Meter**: Real-time tracking of **Needs (50%)**, **Wants (30%)**, and **Savings (20%)** against monthly income or target base.
- **Quick AI + Manual Expense Tracker**: Log expenses/income with automatic bucket mapping and category filtering.
- **Savings Jars**: Ring-fence money for goals with one-click `+₹500` / `+₹2,000` top-ups.
- **Impulse-Buy Cool-Down List**: Freeze discretionary purchases for 24h/48h/72h, see cost in **Hours of Work**, run **Prism Check**, and track money reclaimed by skipping.
- **Subscription Leak Tracker**: Flags idle subscriptions (`21+` days) and totals annualized leak savings.
- **Zero External Dependencies**: Pure Node.js v22 built-ins with atomic JSON persistence (`data/store.json`).

---

## Quick Start

```bash
npm start
```

Open **http://localhost:3003** in your browser.

### Environment Variables

| Variable | Default | Description |
| --- | --- | --- |
| `PORT` | `3003` | HTTP server port |
| `SARVAM_API_KEY` | *(unset)* | Enables Sarvam 105B, Prism, Translate & Bulbul v4 (also auto-loaded from `.env`). |

---

## 2-Minute Demo Walkthrough

1. **AI-Parse an Expense**: In **Income & Expense Tracker**, type `Paid ₹680 for Zomato dinner` in the **Quick AI Parse** box, click **AI Fill**, and submit **+ Log Entry** to watch the 50/30/20 meter update.
2. **Run a Prism Impulse Check**: In **Impulse-Buy Cool-Down List**, add a wishlist item (or pick an existing cooling item) and click **Prism Check** to see `sarvam-prism` regret score and verdict (`Skip & Redirect to Savings`).
3. **Cancel a Subscription Leak**: Click **Cancel Leak** on an idle subscription to watch **Smart Savings Reclaimed** jump.
4. **Multilingual Audio Money Advice**: In **RupeeWise Smart Advisor**, select `Hindi`, ask *"How can I save ₹5,000 more this month?"*, click **Ask**, and click **Listen** for Bulbul v4 audio.
5. **CLI Smoke Test**:
   ```bash
   curl -X POST http://localhost:3003/api/transactions/parse \
     -H "Content-Type: application/json" \
     -d '{"text":"Paid ₹1250 for Blinkit groceries"}'
   ```

---

## Running Tests

```bash
npm test
# Optional live Sarvam SDK check:
python sarvam_test.py
```

---

## Project Structure

```text
03-save-more-money/
├── package.json
├── README.md
├── server.js                 # HTTP server, 50/30/20 math, Sarvam AI + deterministic fallback
├── sarvam-suite.js           # Unified Sarvam AI client
├── sarvam_test.py            # Python SDK live sanity check
├── .env.example
├── data/store.json
├── public/
│   ├── index.html
│   ├── styles.css
│   ├── app.js
│   └── sarvam-widget.js
└── tests/app.test.js
```
