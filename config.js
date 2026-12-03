// Public settings for the Dharma app. The publishable key is safe to ship in the browser;
// your data is protected by Supabase row-level security.
window.DHARMA = {
  SUPABASE_URL: 'https://shvsheilqvgezmkyrciv.supabase.co',
  SUPABASE_KEY: 'sb_publishable_sbcwjgvtclfs6_5cYt5YEA_B9BG0bq-',
  BRAND: 'Dharma',
};
window.sb = supabase.createClient(DHARMA.SUPABASE_URL, DHARMA.SUPABASE_KEY);
