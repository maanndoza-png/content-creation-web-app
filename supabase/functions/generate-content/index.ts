// Dharma: turns a saved listing into angles, then a full content package.
// Needs GEMINI_API_KEY (free) or ANTHROPIC_API_KEY in Supabase > Edge Functions > Secrets.
import { createClient } from 'npm:@supabase/supabase-js@2';

let cors: Record<string, string> = {};
const corsFor = (req: Request) => ({
  'Access-Control-Allow-Origin': '*',
  // allow whatever headers the browser's Supabase library sends
  'Access-Control-Allow-Headers': req.headers.get('Access-Control-Request-Headers') ?? 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Max-Age': '86400',
});
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, 'Content-Type': 'application/json' } });
const MODEL = Deno.env.get('AI_MODEL') ?? 'claude-haiku-5-5';

// Uses Gemini (free tier, no billing) if GEMINI_API_KEY is set, otherwise Claude.
async function askClaude(system: string, user: string) {
  const gKey = Deno.env.get('GEMINI_API_KEY');
  const aKey = Deno.env.get('ANTHROPIC_API_KEY');
  let text = '';
  if (gKey) {
    const models = [...new Set([Deno.env.get('GEMINI_MODEL'), 'gemini-3.5-flash-lite', 'gemini-flash-lite-latest', 'gemini-flash-latest', 'gemini-3.8-flash'].filter(Boolean))] as string[];
    let lastErr = '';
    for (const model of models) {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: 'POST',
        headers: { 'x-goog-api-key': gKey, 'content-type': 'application/json' },
        body: JSON.stringify({ systemInstruction: { parts: [{ text: system }] }, contents: [{ role: 'user', parts: [{ text: user }] }], generationConfig: { responseMimeType: 'application/json', maxOutputTokens: 8192 } }),
      });
      if ([400, 404, 500, 503].includes(r.status)) { lastErr = model + ' ' + r.status + ': ' + (await r.text()).slice(0, 200); console.error('gemini', lastErr); continue; }
      if (r.status === 429) throw new Error('The free AI limit is busy right now. Please try again in a minute.');
      if (!r.ok) { const t = (await r.text()).slice(0, 300); console.error('gemini', model, r.status, t); throw new Error('AI request failed (' + r.status + '): ' + t); }
      const d = await r.json();
      text = (d.candidates?.[0]?.content?.parts ?? []).filter((p: { thought?: boolean }) => !p.thought).map((p: { text?: string }) => p.text ?? '').join('');
      if (text) break;
      lastErr = model + ' gave an empty answer';
    }
    if (!text) throw new Error(lastErr.includes('503') ? 'The free AI is very busy right now. Please try again in a minute.' : 'AI could not answer: ' + lastErr);
  } else if (aKey) {
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': aKey, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({ model: MODEL, max_tokens: 3000, system, messages: [{ role: 'user', content: user }] }),
    });
    if (!r.ok) throw new Error('AI request failed (' + r.status + '): ' + (await r.text()).slice(0, 300));
    const d = await r.json();
    text = (d.content ?? []).map((c: { text?: string }) => c.text ?? '').join('');
  } else {
    throw new Error('AI is not set up yet: add the GEMINI_API_KEY secret in Supabase.');
  }
  const m = text.match(/\{[\s\S]*\}/);
  if (!m) throw new Error('AI returned an unexpected answer. Please try again.');
  return JSON.parse(m[0]);
}

const SYSTEM = `You are a Filipino real estate social media copywriter.
Rules: use ONLY facts given in the listing. Never invent prices, sizes, amenities, distances, promos, or guarantees. If a fact is missing, leave it out or write [ADD DETAIL].
No fake urgency, no guaranteed returns or appreciation claims.
Write in the requested language (Taglish = natural Filipino-English mix used on Facebook and TikTok).
Answer with ONE JSON object only, no markdown.`;

const listingText = (l: Record<string, string>) =>
  `Title: ${l.title}\nCategory: ${l.category}\nLocation: ${l.location ?? ''}\nPrice: ${l.price ?? ''}\nDetails: ${l.details ?? ''}\nFeatures: ${l.features ?? ''}\nTarget buyer: ${l.target_buyer ?? ''}`;

Deno.serve(async (req) => {
  cors = corsFor(req);
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const url = Deno.env.get('SUPABASE_URL')!;
    const sb = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } } });
    const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const { data: u } = await sb.auth.getUser();
    if (!u?.user) return json({ error: 'Please sign in again.' }, 401);
    const uid = u.user.id;
    const body = await req.json();

    if (body.action === 'angles') {
      const { data: l } = await sb.from('listings').select('*').eq('id', body.listing_id).eq('owner', uid).single();
      if (!l) return json({ error: 'Listing not found' }, 404);
      const { data: prof } = await sb.from('profiles').select('language').eq('id', uid).single();
      const lang = ['Taglish', 'English', 'Filipino'].includes(body.language) ? body.language : (prof?.language ?? 'Taglish');
      const { error: ce } = await sb.rpc('use_ai_credit');
      if (ce) return json({ error: 'You have no AI sessions left.' }, 402);
      try {
        const out = await askClaude(SYSTEM, `Language: ${lang}\n\nLISTING\n${listingText(l)}\n\nGive 3 different selling angles for a social post about this listing (e.g. investment, family home, commute, lifestyle, first-time buyer), each aimed at a different buyer. JSON: {"angles":[{"name":"short name","buyer":"who it speaks to","why":"one sentence why it works for THIS listing"}]}`);
        const { data: pack, error } = await admin.from('content_packs').insert({ owner: uid, listing_id: l.id, language: lang, angles: (out.angles ?? []).slice(0, 3) }).select().single();
        if (error) throw error;
        return json({ pack });
      } catch (e) {
        const { data: p } = await admin.from('profiles').select('ai_credits').eq('id', uid).single();
        await admin.from('profiles').update({ ai_credits: (p?.ai_credits ?? 0) + 1 }).eq('id', uid);
        throw e;
      }
    }

    if (body.action === 'package') {
      const { data: pack } = await sb.from('content_packs').select('*, listings(*)').eq('id', body.pack_id).eq('owner', uid).single();
      if (!pack) return json({ error: 'Session not found' }, 404);
      if (pack.script) return json({ pack });
      const idx = Number.isInteger(body.angle_index) ? body.angle_index : 0;
      const angle = pack.angles[idx];
      if (!angle) return json({ error: 'Pick an angle first' }, 400);
      const out = await askClaude(SYSTEM, `Language: ${pack.language}\n\nLISTING\n${listingText(pack.listings)}\n\nCHOSEN ANGLE: ${angle.name} (for ${angle.buyer}). ${angle.why}\n\nWrite a content package. JSON:\n{"hooks":["3 scroll-stopping first lines, max 12 words each"],\n"script":"30-45 second walkthrough video script with [SCENE] cues the agent films themselves",\n"captions":{"facebook":"FB post caption with line breaks and a call to message or book a viewing","tiktok":"short TikTok caption + 5 hashtags","instagram":"IG caption + hashtags","marketplace":"plain Facebook Marketplace listing description"},\n"video_prompt":"an English prompt for an AI video tool to make b-roll for this angle, no faces, no text overlays"}`);
      const { data: saved, error } = await admin.from('content_packs').update({ chosen_angle: idx, hooks: (out.hooks ?? []).slice(0, 5), script: out.script ?? '', captions: out.captions ?? {}, video_prompt: out.video_prompt ?? '' }).eq('id', pack.id).eq('owner', uid).select().single();
      if (error) throw error;
      return json({ pack: saved });
    }
    return json({ error: 'Unknown action' }, 400);
  } catch (e) {
    console.error('generate-content error', (e as Error).message);
    return json({ error: (e as Error).message }, 500);
  }
});
