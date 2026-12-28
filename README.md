# RupeeWise — Spend Smarter & Save More

> **Track 3: Save More Money (RESOLUTION 03)**  
> *"Build a tool that helps people spend smarter and save more."*

RupeeWise is a zero-dependency Node.js personal finance copilot built around Indian Rupees (`₹`) and practical behavioral nudges that turn everyday spending awareness into measurable savings.

## Features

- **50 / 30 / 20 Visual Budget Meter**: Real-time breakdown of **Needs (50%)**, **Wants (30%)**, and **Savings (20%)** against your logged income or monthly income target, with over-budget alerts.
- **Income & Expense Tracker**: Fast logging with automatic Needs/Wants/Savings bucket mapping, category filters, and persistent local storage (`data/store.json`).
- **Savings Jars**: Dedicated goal jars (Emergency Fund, Travel, Gadgets, Investments) with progress bars and one-click top-up actions (`+₹500`, `+₹2,000`, or custom amount) that optionally log directly to your Savings bucket.
- **Impulse-Buy "Cool-Down" Wish List**: Pause non-essential purchases for 24h, 48h, or 72h. Automatically computes **Hours of Work** (`price ÷ hourlyRate`) and tracks total money saved whenever you skip an impulse purchase.
- **Subscription Leak Tracker**: Tracks monthly and yearly recurring subscriptions, normalizes annual spend, flags unused subscriptions (`21+` days idle) as **Leak Alerts**, and calculates annual savings from cancelled leaks.
- **Smart Money Advisor**: Built-in deterministic financial analyzer that audits your 50/30/20 split, leaks, impulse list, and jars—and optionally connects to **Sarvam AI** (`sarvam-m`) when `SARVAM_API_KEY` is configured.

## Tech Stack

- **Runtime**: Node.js v22+ (built-in `http`, `fs`, `path`, `crypto`, `node:test`, `node:assert`, `fetch`)
- **Dependencies**: Zero external npm packages
- **Storage**: Local JSON persistence at `data/store.json`

## Quick Start

```bash
# Start RupeeWise on http://localhost:3003
npm start
```

Open [http://localhost:3003](http://localhost:3003) in your browser.

### Environment Variables (Optional)

| Variable | Default | Description |
| --- | --- | --- |
| `PORT` | `3003` | HTTP server port |
| `SARVAM_API_KEY` | *(unset)* | Optional Sarvam AI API key for AI-generated personalized advice; falls back cleanly to the deterministic analyzer when unset or unreachable |

```powershell
# PowerShell example with optional Sarvam API key
$env:SARVAM_API_KEY="your-key-here"
npm start
```

## Running Tests

```bash
npm test
```

Runs the `node:test` suite in `tests/app.test.js` on an isolated temporary data file and ephemeral port (`0`).
