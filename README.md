# Content Creation Web App (Dharma)

Listing content creator + lead and viewing booker for Philippine real estate agents.

## Pages
- `index.html`: landing page
- `app.html`: agent workspace (Home, Listings, Create, Leads, Viewings, Me)
- `p.html?a=<agent-link>`: public buyer page (listings, inquiry form, viewing booking)

## How it works
1. Agent saves a listing once (details, features, photos).
2. **Create**: pick listing, then AI gives 3 selling angles (uses 1 AI session).
3. Agent picks an angle, then AI writes 3 hooks, a video script, FB/TikTok/IG/Marketplace captions and an AI video prompt.
4. Post images (9:16, 1:1, 4:5) are drawn in the browser from the listing photo + chosen hook.
5. Buyers use the agent's page to inquire and book a free viewing slot; double booking is blocked.
6. Leads and viewings show up in the workspace with Call/Text buttons and statuses.

## Backend (Supabase project "Dharma App", Singapore)
- Tables: profiles, listings, content_packs, inquiries, bookings (row-level security on all)
- Storage bucket: listing-photos
- Edge function: generate-content (needs `GEMINI_API_KEY` (free, from aistudio.google.com) or `ANTHROPIC_API_KEY`)
- New agents get 3 free AI sessions (`profiles.ai_credits`); top up in the Supabase table editor.

## Setup checklist
1. Supabase > Edge Functions > Secrets: add `GEMINI_API_KEY`.
2. Supabase > Authentication > URL Configuration: set Site URL to your live `app.html` address.
3. Push this folder to GitHub, connect the repo to Cloudflare Pages (no build command, output folder `/`).
