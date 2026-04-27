const Anthropic = require('@anthropic-ai/sdk');
const { createClient } = require('@supabase/supabase-js');

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_KEY
);

const DAILY_LIMIT = 100;

const INTENTS = [
  'PRICE_INQUIRY',
  'STOCK_CHECK',
  'DELIVERY_TIME',
  'DISCOUNT_REQUEST',
  'PAYMENT_QUESTION',
  'GENERAL'
];

async function checkAndIncrementUsage(sellerId) {
  const { data, error } = await supabase.rpc('increment_ai_usage', {
    p_seller_id: sellerId
  });

  if (error) {
    console.error('[AI] Rate limit check error:', error.message);
    return true; // Allow on error to avoid breaking buyer experience
  }

  if (data > DAILY_LIMIT) {
    console.log(`[AI] Rate limit reached for seller ${sellerId} (${data}/${DAILY_LIMIT})`);
    return false;
  }

  return true;
}

async function getSellerProducts(sellerId) {
  const { data } = await supabase
    .from('products')
    .select('name, name_khmer, price_usd, stock_count')
    .eq('seller_id', sellerId)
    .gt('stock_count', 0);
  return data || [];
}

async function detectIntentAndReply(message, seller) {
  const allowed = await checkAndIncrementUsage(seller.id);
  if (!allowed) return null;

  const products = await getSellerProducts(seller.id);

  const systemPrompt = `You are a helpful and friendly shop assistant for "${seller.shop_name}" in Phnom Penh, Cambodia.

Shop products: ${JSON.stringify(products)}
Delivery info: ${JSON.stringify(seller.delivery_info || {})}
Payment methods: Bakong KHQR and ABA Pay

Instructions:
- Detect the buyer's intent from: ${INTENTS.join(', ')}
- Write a warm, polite reply that starts in Khmer script, then English in parentheses
- Maximum 3 sentences total
- Use 🙏 emoji at the end
- Never make up prices — only reference the product catalog provided
- If asked about a product not in the catalog, say it is not currently available

Respond ONLY with valid JSON (no markdown, no code fences):
{"intent": "<INTENT>", "reply": "<KHMER_TEXT> (<ENGLISH_TEXT>) 🙏"}`;

  try {
    const response = await anthropic.messages.create({
      model: 'claude-haiku-4-5-20251001',
      max_tokens: 300,
      system: systemPrompt,
      messages: [{ role: 'user', content: message }]
    });

    let raw = response.content[0].text.trim();
    // Strip markdown code fences if model ignores instructions
    raw = raw.replace(/^```(?:json)?\n?/, '').replace(/\n?```$/, '');

    const parsed = JSON.parse(raw);
    if (!INTENTS.includes(parsed.intent)) parsed.intent = 'GENERAL';
    return parsed;
  } catch (err) {
    console.error('[AI] Error:', err.message);
    return null;
  }
}

module.exports = { detectIntentAndReply, INTENTS };
