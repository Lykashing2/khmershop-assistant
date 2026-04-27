const { createClient } = require('@supabase/supabase-js');
const { detectIntentAndReply } = require('../services/aiReply');
const { notifyNewOrder } = require('../services/notifications');

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_KEY
);

const ORDER_REGEX = {
  quantity: /(\d+)\s*x?\s*/i,
  size: /\b(XS|S|M|L|XL|XXL|small|medium|large)\b/i,
  // Matches: "I want 2x Silk Scarf", "ទិញ អាវ", "order 1 krama"
  product: /(?:want|order|buy|need|get|ចង់|ទិញ|ស្នើ)\s+(?:\d+\s*x?\s*)?(.+?)(?:\s+size\b|\s+\d|\s*$)/i
};

function regexParseOrder(text) {
  const qtyMatch = text.match(ORDER_REGEX.quantity);
  const sizeMatch = text.match(ORDER_REGEX.size);
  const productMatch = text.match(ORDER_REGEX.product);

  if (productMatch) {
    const productName = productMatch[1].replace(ORDER_REGEX.size, '').trim();
    const qty = qtyMatch ? parseInt(qtyMatch[1]) : 1;
    const size = sizeMatch ? sizeMatch[1].toUpperCase() : null;

    return {
      product_name: productName,
      quantity: qty,
      size,
      description: `${qty}x ${productName}${size ? ` (Size: ${size})` : ''}`
    };
  }
  return null;
}

async function findMatchingProduct(sellerId, productName) {
  const { data } = await supabase
    .from('products')
    .select('id, name, price_usd, stock_count')
    .eq('seller_id', sellerId)
    .ilike('name', `%${productName}%`)
    .gt('stock_count', 0)
    .limit(1);
  return data?.[0] || null;
}

async function parseOrderMessage(text, sellerId) {
  // Layer 1: Fast regex parse
  const regexResult = regexParseOrder(text);
  if (regexResult) {
    const product = await findMatchingProduct(sellerId, regexResult.product_name);
    return {
      ...regexResult,
      amount: product ? product.price_usd * regexResult.quantity : null,
      matched_product: product || null
    };
  }

  // Layer 2: Return raw text as description (Claude intent is used for replies, not parsing)
  return {
    product_name: text.substring(0, 100),
    quantity: 1,
    size: null,
    description: text.substring(0, 200),
    amount: null,
    matched_product: null
  };
}

async function handleOrderMessage(bot, msg, seller) {
  const chatId = msg.chat.id;

  try {
    const parsed = await parseOrderMessage(msg.text, seller.id);

    const { data: order, error } = await supabase
      .from('orders')
      .insert({
        seller_id: seller.id,
        buyer_name: [msg.from.first_name, msg.from.last_name].filter(Boolean).join(' ') || 'Unknown',
        buyer_telegram_id: msg.from.id,
        product_description: parsed.description,
        amount_due: parsed.amount,
        status: parsed.amount ? 'pending_payment' : 'new',
        source: 'telegram'
      })
      .select()
      .single();

    if (error) throw error;

    let replyText;
    if (parsed.amount && parsed.matched_product) {
      replyText =
        `សូមអរគុណ! 🙏 យើងទទួលបានការបញ្ជាទិញរបស់អ្នក។\n` +
        `(Thank you! We received your order.)\n\n` +
        `📦 ${parsed.description}\n` +
        `💵 Total: $${parsed.amount.toFixed(2)}\n\n` +
        `សូមផ្ញើរូបភាពបង់ប្រាក់ Bakong/ABA មកកាន់យើង។\n` +
        `(Please send your Bakong/ABA payment screenshot.)`;
    } else {
      replyText =
        `សូមអរគុណ! 🙏 យើងទទួលបានការបញ្ជាទិញរបស់អ្នក។\n` +
        `(Thank you! We received your order.)\n\n` +
        `📦 ${parsed.description}\n\n` +
        `ក្រុមការងាររបស់យើងនឹងបញ្ជាក់តម្លៃនៅពេលឆាប់ៗ។\n` +
        `(Our team will confirm the price shortly.)`;
    }

    await bot.sendMessage(chatId, replyText);
    await notifyNewOrder(bot, seller.telegram_seller_chat_id, order);
  } catch (err) {
    console.error('[ORDER] Error:', err.message);
    try {
      await bot.sendMessage(
        chatId,
        'សុំទោស! មានបញ្ហាបច្ចេកទេស។ (Sorry, a technical error occurred. Please try again.) 🙏'
      );
    } catch (_) {}
  }
}

module.exports = { handleOrderMessage, parseOrderMessage };
