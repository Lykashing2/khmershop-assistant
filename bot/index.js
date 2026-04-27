require('dotenv').config();
const TelegramBot = require('node-telegram-bot-api');
const { createClient } = require('@supabase/supabase-js');
const { handleOrderMessage } = require('./handlers/orderHandler');
const { handlePaymentPhoto } = require('./handlers/paymentHandler');
const { handleAutoReply } = require('./handlers/replyHandler');

const bot = new TelegramBot(process.env.TELEGRAM_BOT_TOKEN, { polling: true });
const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_KEY
);

// In-memory seller cache with 5-minute TTL to reduce DB roundtrips
const sellerCache = new Map();
const CACHE_TTL_MS = 5 * 60 * 1000;

async function getSellerByChatId(chatId) {
  const cacheKey = String(chatId);
  const cached = sellerCache.get(cacheKey);

  if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
    return cached.seller;
  }

  const { data: seller } = await supabase
    .from('sellers')
    .select('*')
    .eq('telegram_chat_id', chatId)
    .single();

  sellerCache.set(cacheKey, { seller: seller || null, ts: Date.now() });
  return seller || null;
}

// Keywords that indicate a purchase intent
const ORDER_KEYWORDS = /\b(want|order|buy|need|get|ចង់|ទិញ|ស្នើ)\b/i;

// Handle text messages
bot.on('message', async (msg) => {
  if (!msg.text || msg.text.startsWith('/')) return;

  try {
    const seller = await getSellerByChatId(msg.chat.id);
    if (!seller) return; // Bot is not registered in this chat

    if (ORDER_KEYWORDS.test(msg.text)) {
      await handleOrderMessage(bot, msg, seller);
    } else {
      await handleAutoReply(bot, msg, seller);
    }
  } catch (err) {
    console.error('[BOT] Message handler error:', err.message);
  }
});

// Handle photo messages (payment screenshots)
bot.on('photo', async (msg) => {
  try {
    const seller = await getSellerByChatId(msg.chat.id);
    if (!seller) return;

    await handlePaymentPhoto(bot, msg, seller);
  } catch (err) {
    console.error('[BOT] Photo handler error:', err.message);
  }
});

// Handle /start command — register the chat as a seller shop if not already registered
bot.onText(/\/start/, async (msg) => {
  const chatId = msg.chat.id;

  const { data: existing } = await supabase
    .from('sellers')
    .select('id, shop_name')
    .eq('telegram_chat_id', chatId)
    .single();

  if (existing) {
    await bot.sendMessage(
      chatId,
      `👋 Welcome back to *${existing.shop_name}*!\nYour shop assistant is active.`,
      { parse_mode: 'Markdown' }
    );
    return;
  }

  // Auto-register using env config (single-seller mode)
  const shopName = process.env.SHOP_NAME || 'My Shop';
  const sellerChatId = parseInt(process.env.SELLER_CHAT_ID) || chatId;

  const { error } = await supabase.from('sellers').insert({
    shop_name: shopName,
    telegram_chat_id: chatId,
    telegram_seller_chat_id: sellerChatId
  });

  if (!error) {
    sellerCache.delete(String(chatId)); // Invalidate cache after registration
    await bot.sendMessage(
      chatId,
      `✅ *${shopName}* is now set up!\n\nBuyers can send orders here. You'll receive notifications at your personal chat.\n\nVisit your dashboard to manage orders.`,
      { parse_mode: 'Markdown' }
    );
  }
});

bot.on('polling_error', (err) => {
  console.error('[BOT] Polling error:', err.code, err.message);
});

bot.on('error', (err) => {
  console.error('[BOT] Error:', err.message);
});

console.log('🤖 KhmerShop Assistant bot started...');
console.log(`   Shop: ${process.env.SHOP_NAME || 'Not configured'}`);
console.log(`   Seller chat ID: ${process.env.SELLER_CHAT_ID || 'Not configured'}`);
