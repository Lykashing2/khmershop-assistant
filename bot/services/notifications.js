async function notifySeller(bot, sellerChatId, message, options = {}) {
  try {
    await bot.sendMessage(sellerChatId, message, {
      parse_mode: 'Markdown',
      ...options
    });
  } catch (err) {
    // Seller may have blocked the bot or chat ID is wrong — log and continue
    console.error('[NOTIFY] Failed to notify seller:', err.message);
  }
}

async function notifyNewOrder(bot, sellerChatId, order) {
  const shortId = order.id.substring(0, 8);
  const amount = order.amount_due ? `$${Number(order.amount_due).toFixed(2)}` : 'TBD';

  const msg =
    `🛒 *New Order Received*\n\n` +
    `Order: \`#${shortId}\`\n` +
    `Buyer: ${order.buyer_name || 'Unknown'}\n` +
    `Product: ${order.product_description}\n` +
    `Amount: ${amount}\n` +
    `Status: ${order.status}`;

  await notifySeller(bot, sellerChatId, msg);
}

async function notifyPaymentReceived(bot, sellerChatId, order, ocrData) {
  const shortId = order.id.substring(0, 8);
  const statusIcon = ocrData.success ? '✅ Auto-verified' : '⚠️ Manual review needed';
  const amount = ocrData.amount_detected != null
    ? `$${Number(ocrData.amount_detected).toFixed(2)}`
    : 'Not detected';

  const msg =
    `💰 *Payment Screenshot Received*\n\n` +
    `Order: \`#${shortId}\`\n` +
    `Buyer: ${order.buyer_name || 'Unknown'}\n` +
    `OCR Amount: ${amount}\n` +
    `Reference: ${ocrData.reference_number || 'Not found'}\n` +
    `Result: ${statusIcon}`;

  await notifySeller(bot, sellerChatId, msg);
}

async function notifyOcrFailed(bot, sellerChatId, buyerName) {
  const msg =
    `⚠️ *OCR Failed*\n\n` +
    `Could not read payment screenshot from *${buyerName || 'a buyer'}*.\n` +
    `Please check the payment manually in your dashboard.`;

  await notifySeller(bot, sellerChatId, msg);
}

async function notifyPaymentVerified(bot, sellerChatId, order) {
  const shortId = order.id.substring(0, 8);
  const msg =
    `✅ *Payment Verified — Ready to Ship*\n\n` +
    `Order: \`#${shortId}\`\n` +
    `Buyer: ${order.buyer_name || 'Unknown'}\n` +
    `Amount: $${Number(order.amount_due).toFixed(2)}\n\n` +
    `Mark as shipped from your dashboard when dispatched.`;

  await notifySeller(bot, sellerChatId, msg);
}

module.exports = {
  notifySeller,
  notifyNewOrder,
  notifyPaymentReceived,
  notifyOcrFailed,
  notifyPaymentVerified
};
