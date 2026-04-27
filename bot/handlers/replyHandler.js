const { createClient } = require('@supabase/supabase-js');
const { detectIntentAndReply } = require('../services/aiReply');

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_KEY
);

const FALLBACK_REPLY =
  'សូមអរគុណសម្រាប់ការទំនាក់ទំនង! 🙏 យើងនឹងឆ្លើយតបនៅពេលឆាប់ៗ។\n' +
  '(Thank you for reaching out! We will reply shortly.)';

async function getTemplateFallback(sellerId, intent) {
  const { data } = await supabase
    .from('quick_replies')
    .select('reply_khmer, reply_english, is_active')
    .eq('seller_id', sellerId)
    .eq('intent', intent)
    .single();

  if (data && data.is_active && data.reply_khmer) {
    const english = data.reply_english ? ` (${data.reply_english})` : '';
    return `${data.reply_khmer}${english} 🙏`;
  }

  // Try GENERAL fallback
  if (intent !== 'GENERAL') {
    const { data: general } = await supabase
      .from('quick_replies')
      .select('reply_khmer, reply_english, is_active')
      .eq('seller_id', sellerId)
      .eq('intent', 'GENERAL')
      .single();

    if (general && general.is_active && general.reply_khmer) {
      const english = general.reply_english ? ` (${general.reply_english})` : '';
      return `${general.reply_khmer}${english} 🙏`;
    }
  }

  return FALLBACK_REPLY;
}

async function handleAutoReply(bot, msg, seller) {
  const chatId = msg.chat.id;

  try {
    const aiResult = await detectIntentAndReply(msg.text, seller);

    if (aiResult?.reply) {
      await bot.sendMessage(chatId, aiResult.reply);
    } else {
      // AI unavailable or rate-limited — fall back to template
      const intent = aiResult?.intent || 'GENERAL';
      const fallback = await getTemplateFallback(seller.id, intent);
      await bot.sendMessage(chatId, fallback);
    }
  } catch (err) {
    console.error('[REPLY] Error:', err.message);
    try {
      await bot.sendMessage(chatId, FALLBACK_REPLY);
    } catch (_) {}
  }
}

module.exports = { handleAutoReply };
