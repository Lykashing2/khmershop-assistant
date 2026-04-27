# KhmerShop Assistant 🛒

A Telegram-first social commerce assistant for small sellers in Cambodia. Buyers message your bot to order, send payment screenshots, and get instant Khmer replies — all synced to a live web dashboard.

**Setup time: ~10 minutes**

---

## Prerequisites

- Node.js 18+ and npm 9+
- A [Supabase](https://supabase.com) account (free tier works)
- A Telegram bot token from [@BotFather](https://t.me/BotFather)
- A [Google Cloud Vision API key](https://console.cloud.google.com) (TEXT_DETECTION)
- An [Anthropic API key](https://console.anthropic.com)

---

## Step 1 — Clone and install dependencies

```bash
# In the project root
npm install

# Install dashboard dependencies
cd dashboard && npm install && cd ..
```

---

## Step 2 — Configure environment variables

```bash
# Copy the example file
cp .env.example .env
```

Open `.env` and fill in every value:

| Variable | Where to find it |
|---|---|
| `TELEGRAM_BOT_TOKEN` | Message [@BotFather](https://t.me/BotFather) → `/newbot` |
| `SELLER_CHAT_ID` | Message [@userinfobot](https://t.me/userinfobot) on Telegram |
| `SUPABASE_URL` | Supabase project → Settings → API |
| `SUPABASE_ANON_KEY` | Supabase project → Settings → API |
| `SUPABASE_SERVICE_KEY` | Supabase project → Settings → API |
| `DATABASE_URL` | Supabase → Settings → Database → Connection string (URI) |
| `GOOGLE_CLOUD_VISION_API_KEY` | [GCV Console](https://console.cloud.google.com) → APIs → Vision API |
| `ANTHROPIC_API_KEY` | [console.anthropic.com](https://console.anthropic.com) |
| `SHOP_NAME` | Your shop name, e.g. `Sok Heng Fashion` |

Then create the dashboard environment file:

```bash
cp .env.example dashboard/.env
```

Edit `dashboard/.env` and set only these two (with `VITE_` prefix):

```
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your_anon_key
```

---

## Step 3 — Set up the database

```bash
npm run setup-db
```

This will:
- Create all tables (`sellers`, `orders`, `products`, `quick_replies`, `ai_usage`)
- Set up Row Level Security policies
- Create the Supabase Storage bucket for payment screenshots
- Seed default quick reply templates
- Register your shop if `SELLER_CHAT_ID` is set

---

## Step 4 — Start everything

```bash
# Start both bot and dashboard together
npm run dev

# Or separately:
npm run bot          # Telegram bot on terminal
npm run dashboard    # Dashboard at http://localhost:5173
```

---

## Step 5 — Register your bot in Telegram

1. Open Telegram and find your bot (the one you created with BotFather)
2. Add it to your shop's group chat **as an admin**, or message it directly
3. Send `/start` — the bot will register the chat and confirm setup
4. Your `SELLER_CHAT_ID` will receive a notification when buyers order

---

## Step 6 — Test the full flow

```bash
node test/simulateOrder.js
```

This simulates: buyer message → order created → payment screenshot sent → OCR verification → seller notification.

---

## How It Works

### Buyer Flow
1. Buyer messages the bot with an order (e.g., *"I want 2x Silk Scarf size M"*)
2. Bot parses the order, creates a DB record, replies in Khmer with total amount
3. Buyer sends a Bakong/ABA payment screenshot
4. Bot runs OCR on the screenshot, verifies amount and "SUCCESS" keyword
5. If verified → buyer gets confirmation, seller gets notified
6. If unclear → seller gets notified to review manually

### Seller Dashboard
- **Orders page** — live order list with filter chips, stats bar, payment modal
- **Quick Replies** — edit Khmer templates per intent, toggle AI auto-replies on/off

### AI Auto-Reply
- Classifies buyer messages into 6 intents (price, stock, delivery, discount, payment, general)
- Replies in Khmer + English using Claude Haiku
- Rate limited to 100 AI calls/seller/day, falls back to templates

---

## Project Structure

```
khmershop-assistant/
├── bot/
│   ├── index.js                    # Bot entry, message routing
│   ├── handlers/
│   │   ├── orderHandler.js         # Parse orders, create DB records
│   │   ├── paymentHandler.js       # OCR + payment verification
│   │   └── replyHandler.js         # AI auto-reply routing
│   └── services/
│       ├── ocr.js                  # Google Cloud Vision
│       ├── aiReply.js              # Anthropic Claude Haiku
│       └── notifications.js       # Seller Telegram notifications
├── dashboard/
│   └── src/
│       ├── pages/
│       │   ├── Orders.jsx          # Live order management
│       │   └── QuickReplies.jsx    # Template editor + AI toggles
│       └── components/
│           ├── OrderCard.jsx
│           └── PaymentModal.jsx
├── supabase/
│   └── schema.sql                  # Full DB schema with RLS
├── scripts/
│   └── setupDatabase.js            # One-command DB setup
└── test/
    └── simulateOrder.js            # End-to-end test
```

---

## Deploying to Production

### Bot → Railway.app

1. Push to GitHub
2. Create a new Railway project → Deploy from GitHub
3. Add all root `.env` variables in Railway's environment settings
4. Railway auto-detects `npm run bot` as the start command

### Dashboard → Vercel

1. Import the repo into Vercel
2. Set **Root Directory** to `dashboard`
3. Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` as environment variables
4. Deploy

---

## Supabase Realtime (enable once)

In your Supabase project dashboard, run this in the SQL editor:

```sql
ALTER PUBLICATION supabase_realtime ADD TABLE orders;
```

This enables live order updates in the dashboard without page refresh.

---

## Supported Payment Formats (OCR)

| Format | Example |
|---|---|
| USD amount | `$25.00`, `$ 25.00` |
| KHR amount | `205,000 KHR`, `205000 Riel` |
| Success keyword | `SUCCESS`, `Successful`, `ជោគជ័យ`, `Approved` |
| Reference number | `REF#ABC12345`, `Transaction ID: TXN8A3B9C` |

Amount tolerance: ±$0.50 (configurable in `paymentHandler.js`)
