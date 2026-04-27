const { createClient } = require('@supabase/supabase-js');
const { extractTextFromPhoto, downloadAndUploadPhoto } = require('../services/ocr');
const { notifyPaymentReceived, notifyOcrFailed, notifyPaymentVerified } = require('../services/notifications');

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_KEY
);

const PAYMENT_PATTERNS = {
  success: /\b(success|successful|ជោគជ័យ|approved|confirmed|complete)\b/i,
  amountUSD: /\$\s*(\d{1,4}(?:\.\d{1,2})?)/,
  amountKHR: /(\d{3,7}(?:,\d{3})*)\s*(?:riel|KHR|រៀល)/i,
  reference: /(?:ref(?:erence)?|transaction|trans\.?(?:\s*id)?|txn)[#:.\s]*([A-Z0-9]{6,20})/i
};

function verifyPayment(ocrText, amountDue) {
  if (!ocrText) {
    return {
      success: false,
      amount_detected: null,
      reference_number: null,
      raw_text: null,
      has_success_keyword: false,
      amount_matches: false
    };
  }

  const hasSuccess = PAYMENT_PATTERNS.success.test(ocrText);

  const usdMatch = ocrText.match(PAYMENT_PATTERNS.amountUSD);
  const khrMatch = ocrText.replace(/,/g, '').match(PAYMENT_PATTERNS.amountKHR);
  const refMatch = ocrText.match(PAYMENT_PATTERNS.reference);

  let amountDetected = null;
  if (usdMatch) {
    amountDetected = parseFloat(usdMatch[1]);
  } else if (khrMatch) {
    const khrRate = parseFloat(process.env.KHR_RATE) || 4100;
    amountDetected = parseFloat(khrMatch[1].replace(/,/g, '')) / khrRate;
    amountDetected = Math.round(amountDetected * 100) / 100;
  }

  const amountMatches =
    amountDue != null && amountDetected != null
      ? Math.abs(amountDetected - amountDue) <= 0.5
      : false;

  return {
    success: hasSuccess && amountMatches,
    amount_detected: amountDetected,
    reference_number: refMatch?.[1] || null,
    raw_text: ocrText.substring(0, 500),
    has_success_keyword: hasSuccess,
    amount_matches: amountMatches
  };
}

async function handlePaymentPhoto(bot, msg, seller) {
  const chatId = msg.chat.id;
  const buyerTelegramId = msg.from.id;
  const buyerName = [msg.from.first_name, msg.from.last_name].filter(Boolean).join(' ') || 'Unknown';

  try {
    // Find the most recent pending order for this buyer
    const { data: order } = await supabase
      .from('orders')
      .select('*')
      .eq('seller_id', seller.id)
      .eq('buyer_telegram_id', buyerTelegramId)
      .in('status', ['new', 'pending_payment'])
      .order('created_at', { ascending: false })
      .limit(1)
      .single();

    if (!order) {
      await bot.sendMessage(
        chatId,
        'មិនមានការបញ្ជាទិញសកម្ម។ (No active order found. Please place an order first.) 🙏'
      );
      return;
    }

    await bot.sendMessage(
      chatId,
      'យើងទទួលបានរូបភាព ហើយកំពុងដំណើរការ... ⏳\n(We received your image and are processing...)'
    );

    // Use largest photo (highest resolution)
    const photo = msg.photo[msg.photo.length - 1];

    // Run OCR and screenshot upload in parallel
    const [ocrText, screenshotUrl] = await Promise.all([
      extractTextFromPhoto(bot, photo.file_id),
      downloadAndUploadPhoto(bot, photo.file_id, supabase)
    ]);

    if (!ocrText) {
      await supabase
        .from('orders')
        .update({
          status: 'payment_uploaded',
          screenshot_url: screenshotUrl
        })
        .eq('id', order.id);

      await notifyOcrFailed(bot, seller.telegram_seller_chat_id, buyerName);

      await bot.sendMessage(
        chatId,
        'សូមអរគុណ! 🙏 យើងទទួលបានការទូទាត់របស់អ្នក។ ក្រុមការងាររបស់យើងនឹងពិនិត្យនៅពេលឆាប់ៗ។\n' +
        '(Thank you! We received your payment. Our team will review it shortly.)'
      );
      return;
    }

    const verification = verifyPayment(ocrText, order.amount_due);
    const newStatus = verification.success ? 'payment_verified' : 'payment_uploaded';

    await supabase
      .from('orders')
      .update({
        status: newStatus,
        screenshot_url: screenshotUrl,
        ocr_data: verification
      })
      .eq('id', order.id);

    if (verification.success) {
      await bot.sendMessage(
        chatId,
        `ការទូទាត់របស់អ្នកត្រូវបានផ្ទៀងផ្ទាត់ជោគជ័យ! ✅ 🙏\n` +
        `(Your payment has been verified successfully!)\n\n` +
        `Ref: ${verification.reference_number || 'N/A'}\n` +
        `Amount: $${verification.amount_detected?.toFixed(2) || 'N/A'}\n\n` +
        `យើងនឹងដឹកជញ្ជូនក្នុងពេលឆាប់ៗ។\n` +
        `(We will ship your order soon.)`
      );

      const updatedOrder = { ...order, status: 'payment_verified' };
      await notifyPaymentVerified(bot, seller.telegram_seller_chat_id, updatedOrder);
    } else {
      await bot.sendMessage(
        chatId,
        'យើងទទួលបានការទូទាត់របស់អ្នក ហើយកំពុងពិនិត្យ។ 🙏\n' +
        '(We received your payment and are reviewing it.)\n\n' +
        'ប្រសិនបើមានបញ្ហា យើងនឹងទំនាក់ទំនងអ្នក។\n' +
        '(If there is any issue, we will contact you.)'
      );

      await notifyPaymentReceived(bot, seller.telegram_seller_chat_id, order, verification);
    }
  } catch (err) {
    console.error('[PAYMENT] Error:', err.message);
    try {
      await bot.sendMessage(
        chatId,
        'សុំទោស! មានបញ្ហាបច្ចេកទេស។ (Sorry, a technical error occurred. Please try again.) 🙏'
      );
    } catch (_) {}
  }
}

module.exports = { handlePaymentPhoto, verifyPayment };
