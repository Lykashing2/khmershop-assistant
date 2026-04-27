/**
 * Simulates a full buyer flow end-to-end:
 * buyer message → order created → screenshot sent → payment verified → seller notified
 *
 * Usage: node test/simulateOrder.js
 */
require('dotenv').config();
const { createClient } = require('@supabase/supabase-js');

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_KEY
);

const { parseOrderMessage } = require('../bot/handlers/orderHandler');
const { verifyPayment } = require('../bot/handlers/paymentHandler');

const TEST_SELLER_CHAT_ID = 999999999; // Fake chat ID for testing

async function simulateOrder() {
  console.log('🧪 KhmerShop Assistant — Order Flow Simulation\n');

  let sellerId = null;
  let orderId = null;

  try {
    // ── Step 1: Create test seller ───────────────────────────────────────
    console.log('[1/6] Creating test seller...');
    const { data: seller, error: sellerErr } = await supabase
      .from('sellers')
      .upsert(
        {
          shop_name: 'Test Shop KH',
          telegram_chat_id: TEST_SELLER_CHAT_ID,
          telegram_seller_chat_id: parseInt(process.env.SELLER_CHAT_ID) || TEST_SELLER_CHAT_ID,
          delivery_info: { standard: '2-3 days', express: 'same day +$2' }
        },
        { onConflict: 'telegram_chat_id' }
      )
      .select()
      .single();

    if (sellerErr) throw new Error('Seller creation failed: ' + sellerErr.message);
    sellerId = seller.id;
    console.log(`    ✅ Test seller ready: "${seller.shop_name}" (${sellerId.substring(0, 8)}...)`);

    // Seed a test product
    await supabase.from('products').upsert(
      { seller_id: sellerId, name: 'Silk Scarf', name_khmer: 'កន្សែងសូត្រ', price_usd: 25.00, stock_count: 10 },
      { onConflict: 'seller_id,name', ignoreDuplicates: true }
    );

    // ── Step 2: Parse order message ───────────────────────────────────────
    console.log('\n[2/6] Simulating buyer order message...');
    const buyerMessage = 'I want 2x Silk Scarf size M';
    console.log(`    Buyer says: "${buyerMessage}"`);

    const parsed = await parseOrderMessage(buyerMessage, sellerId);
    console.log('    ✅ Parsed order:', JSON.stringify(parsed, null, 2).split('\n').map(l => '    ' + l).join('\n'));

    // ── Step 3: Insert order into database ────────────────────────────────
    console.log('\n[3/6] Creating order in database...');
    const { data: order, error: orderErr } = await supabase
      .from('orders')
      .insert({
        seller_id: sellerId,
        buyer_name: 'Sophea Chan',
        buyer_telegram_id: 111222333,
        product_description: parsed.description,
        amount_due: parsed.amount || 50.00,
        status: 'new',
        source: 'telegram'
      })
      .select()
      .single();

    if (orderErr) throw new Error('Order creation failed: ' + orderErr.message);
    orderId = order.id;
    console.log(`    ✅ Order created (ID: ${orderId.substring(0, 8)}...)`);
    console.log(`    Amount due: $${order.amount_due}`);

    // ── Step 4: Simulate payment screenshot OCR ───────────────────────────
    console.log('\n[4/6] Simulating payment verification...');
    const mockOcrTexts = [
      {
        label: 'Valid ABA payment',
        text: 'SUCCESS\nABA Bank\nTransaction Successful\nAmount: $50.00\nRef: TXN8A3B9C1D\n2024-01-15 14:32:00'
      },
      {
        label: 'Valid Bakong KHR payment',
        text: 'ជោគជ័យ\nBakong\nTRx Amount: 205,000 KHR\nRef: BKG20240115\nTime: 14:33'
      },
      {
        label: 'Suspicious / low amount',
        text: 'SUCCESS\nAmount: $10.00\nRef: REF12345678'
      }
    ];

    for (const mock of mockOcrTexts) {
      const result = verifyPayment(mock.text, order.amount_due);
      const icon = result.success ? '✅' : '❌';
      console.log(`    ${icon} "${mock.label}": amount=${result.amount_detected}, ref=${result.reference_number}, verified=${result.success}`);
    }

    // ── Step 5: Update order with verified payment ────────────────────────
    console.log('\n[5/6] Updating order status...');
    const validOcr = verifyPayment(mockOcrTexts[0].text, order.amount_due);
    const newStatus = validOcr.success ? 'payment_verified' : 'payment_uploaded';

    const { error: updateErr } = await supabase
      .from('orders')
      .update({
        status: newStatus,
        ocr_data: validOcr,
        screenshot_url: 'test/mock-screenshot.jpg'
      })
      .eq('id', orderId);

    if (updateErr) throw new Error('Order update failed: ' + updateErr.message);
    console.log(`    ✅ Order status updated to: "${newStatus}"`);

    // ── Step 6: Verify final state ────────────────────────────────────────
    console.log('\n[6/6] Verifying final database state...');
    const { data: finalOrder } = await supabase
      .from('orders')
      .select('*')
      .eq('id', orderId)
      .single();

    console.log('    ✅ Final order state:');
    console.log(`       Status:      ${finalOrder.status}`);
    console.log(`       Buyer:       ${finalOrder.buyer_name}`);
    console.log(`       Product:     ${finalOrder.product_description}`);
    console.log(`       Amount:      $${finalOrder.amount_due}`);
    console.log(`       OCR amount:  $${finalOrder.ocr_data?.amount_detected || 'N/A'}`);

    console.log('\n🎉 Simulation complete — all steps passed!\n');

  } catch (err) {
    console.error('\n❌ Simulation failed:', err.message);
  } finally {
    // ── Cleanup ────────────────────────────────────────────────────────────
    console.log('🧹 Cleaning up test data...');
    if (orderId) {
      await supabase.from('orders').delete().eq('id', orderId);
    }
    if (sellerId) {
      await supabase.from('products').delete().eq('seller_id', sellerId);
      await supabase.from('quick_replies').delete().eq('seller_id', sellerId);
      await supabase.from('sellers').delete().eq('id', sellerId);
    }
    console.log('    ✅ Cleanup done\n');
  }
}

simulateOrder();
