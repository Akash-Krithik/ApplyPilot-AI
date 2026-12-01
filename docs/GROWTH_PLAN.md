# ApplyPilot AI — Assistant, Plans & Growth Plan

> Status: **built (Dec 2026)**. The in-app assistant, plans, VIP passes, owner page
> and WhatsApp channel are implemented. WhatsApp and payments need keys to go live.

## 1. Goal

Let people **get real results for free** (jobs found, tailored resumes, applications sent),
keep them engaged through an assistant they can message anytime, and convert them to paid
once they've seen it work. Keep running costs predictable and never pay surprise bills.

## 2. The user journey

```
Sign up ─► upload resume ─► assistant finds jobs ─► tailored resume ─► apply in 1 click
   │                                                                        │
   └──────────── free plan: 20 applications + 20 tailored resumes / month ──┘
                                     │ hits ~70% → gentle nudge on Plan page
                                     ▼ hits 100% → "upgrade or redeem a pass"
                           Pro (subscription)  ·  VIP pass (pay own usage)
```

**Why this converts:** the cap is generous enough that users get interviews before they hit it.
They upgrade because it worked, not because a feature was hidden.

## 3. Plans

| Plan | Who | What they get | What they pay |
|---|---|---|---|
| **Free** | everyone | 20 applications + 20 tailored resumes / month, assistant chat, AI up to $0.25/day | nothing |
| **Pro** | paying users | unlimited applications & tailoring, AI up to $1/day | monthly subscription (Stripe) |
| **VIP pass** | people you invite with a code | everything unlocked | **only their own AI usage**, at cost (or × `VIP_USAGE_MARKUP`), billed monthly |
| **VIP+** | you (`OWNER_EMAILS`) and anyone you choose | everything free | nothing — you cover it |

All numbers are settings in `.env` (see `.env.example`). Owner emails are always VIP+.

## 4. The assistant (agentic)

- One agent, two channels: **in-app chat** (`/dashboard/assistant`) and **WhatsApp**.
- Runs on the cheap "fast" model (Haiku) with low effort and up to 6 steps per message.
- Tools: overview, list ready jobs, job details, find new jobs, change search roles/locations,
  tailor resume, mark applied, list/update applications.
- Safety: every tool is bound to the signed-in user (or the verified WhatsApp number);
  it never submits applications; job/resume text is treated as data, not instructions.
- Cost: each step is metered and counted against the user's daily AI limit.
  A typical question costs well under $0.01.

## 5. WhatsApp: how it stays free

Meta's pricing (verified Dec 2026):
- Messages **from** users: always free.
- Our replies: allowed only within 24h of the user's last message, and **billed per message
  since 1 Oct 2026, except the first 1,000 per business number per month**, which are free.
- Template messages (messaging users first): always billed. **We never send them.**

What the code enforces:
| Guard | Default |
|---|---|
| Hard monthly cap on all replies (below the free 1,000) | `WHATSAPP_MONTHLY_REPLY_CAP=950` |
| Per-user replies per day | `WHATSAPP_USER_DAILY_REPLY_CAP=30` |
| One reply per user message (tools run silently) | always |
| Morning job alerts only if the user wrote in the last 24h | always |
| STOP / START opt-out | always |
| Unknown numbers get one pointer per day | always |
| Webhook signature check (Meta app secret) | always |

When the monthly cap is reached, WhatsApp goes quiet and the in-app assistant keeps working.
The Owner page shows the replies left this month. If you outgrow 950 replies, raise the cap
knowingly (each extra reply is a small per-message charge in INR) or add a second number.

### WhatsApp setup (free, ~30 minutes)
1. developers.facebook.com → create an app (type *Business*) → add **WhatsApp**.
2. Use Meta's free test number first (it can message up to 5 verified numbers), or add your own
   business number later.
3. Copy into `.env`: `WHATSAPP_TOKEN` (create a permanent System User token in Business
   Settings), `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_APP_SECRET` (App settings → Basic),
   `WHATSAPP_BUSINESS_NUMBER` (digits) and any random `WHATSAPP_VERIFY_TOKEN`.
4. Webhook: callback URL `https://<your-domain>/api/whatsapp/webhook`, verify token = yours,
   subscribe to **messages**. (Needs the app online with HTTPS; for local testing use a tunnel.)
5. Add a payment method in Meta Business Manager — Meta requires one for service messages,
   even within the free tier. You are not charged while under 1,000/month.

## 6. Owner operations

- **Owner page** (`/dashboard/admin`, owner emails only): create VIP / VIP+ pass codes
  (uses, expiry, note), see every user's plan, applications and AI cost this month, change
  any plan, see WhatsApp replies left.
- **VIP billing**: on the 1st of each month run `npm run billing:vip-invoices` (or schedule
  it). It creates one Stripe invoice per VIP user for last month's usage; re-running never
  double-charges. Amounts under $0.50 are skipped.

## 7. Conversion levers (tune with data)

| Lever | Setting | Start with |
|---|---|---|
| Free applications / month | `FREE_MONTHLY_APPLICATIONS` | 20 |
| Free tailored resumes / month | `FREE_MONTHLY_TAILORS` | 20 |
| VIP markup on usage | `VIP_USAGE_MARKUP` | 1 (at cost) |
| Pro price | Stripe price (`STRIPE_PRICE_ID_PRO`) | your call |

Watch on the Owner page: users hitting the free cap, interviews recorded (Applications page),
and AI cost per user. Raise the free cap if few users reach it; lower it if costs grow faster
than conversions.

## 8. Not done / needs you

- WhatsApp and Stripe keys (nothing is sent or charged until they're set).
- Hosting with HTTPS (required for the WhatsApp webhook).
- Scheduling `billing:vip-invoices` monthly once VIP users exist.
