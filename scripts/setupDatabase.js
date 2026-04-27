require('dotenv').config();
const { Client } = require('pg');
const { createClient } = require('@supabase/supabase-js');
const fs = require('fs');
const path = require('path');

async function setupDatabase() {
  console.log('🚀 Setting up KhmerShop Assistant database...\n');

  // ── Step 1: Run schema DDL via direct Postgres connection ──────────────
  console.log('[1/3] Running schema migrations...');
  const pgClient = new Client({ connectionString: process.env.DATABASE_URL });

  try {
    await pgClient.connect();
    const sql = fs.readFileSync(
      path.join(__dirname, '../supabase/schema.sql'),
      'utf8'
    );
    await pgClient.query(sql);
    console.log('    ✅ Schema created successfully');
  } catch (err) {
    console.error('    ❌ Schema error:', err.message);
    console.error('    Make sure DATABASE_URL is set in your .env file');
    process.exit(1);
  } finally {
    await pgClient.end();
  }

  // ── Step 2: Create Supabase Storage bucket ────────────────────────────
  console.log('[2/3] Creating storage bucket...');
  const supabase = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SERVICE_KEY
  );

  const { error: bucketError } = await supabase.storage.createBucket(
    'payment-screenshots',
    { public: true, allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp'] }
  );

  if (bucketError && !bucketError.message.includes('already exists')) {
    console.warn('    ⚠️  Storage bucket warning:', bucketError.message);
  } else {
    console.log('    ✅ Storage bucket ready');
  }

  // ── Step 3: Seed a demo seller + default quick replies ────────────────
  console.log('[3/3] Seeding demo data...');

  const shopName = process.env.SHOP_NAME || 'Demo Shop';
  const sellerChatId = parseInt(process.env.SELLER_CHAT_ID) || 0;

  // Insert demo seller (skip if SELLER_CHAT_ID not configured)
  let sellerId = null;
  if (sellerChatId > 0) {
    const { data: seller, error: sellerErr } = await supabase
      .from('sellers')
      .upsert(
        {
          shop_name: shopName,
          telegram_chat_id: sellerChatId,
          telegram_seller_chat_id: sellerChatId,
          delivery_info: { standard: '2-3 days', express: 'same day +$2' }
        },
        { onConflict: 'telegram_chat_id' }
      )
      .select('id')
      .single();

    if (sellerErr) {
      console.warn('    ⚠️  Seller seed warning:', sellerErr.message);
    } else {
      sellerId = seller.id;
      console.log(`    ✅ Demo seller created: "${shopName}" (ID: ${sellerId.substring(0, 8)}...)`);
    }
  } else {
    console.log('    ℹ️  Skipping seller seed (SELLER_CHAT_ID not set)');
  }

  // Insert default quick reply templates
  if (sellerId) {
    const defaultReplies = [
      {
        intent: 'PRICE_INQUIRY',
        reply_khmer: 'តម្លៃផលិតផលរបស់យើងអាចរកបាននៅក្នុងបញ្ជី។ សូមប្រាប់ពីផលិតផលដែលអ្នកចង់ដឹងតម្លៃ។',
        reply_english: 'Our product prices are listed in our catalog. Please tell us which product you want to know the price for.'
      },
      {
        intent: 'STOCK_CHECK',
        reply_khmer: 'ផលិតផលភាគច្រើនមានស្តុក។ សូមប្រាប់ពីផលិតផលដែលអ្នកចង់ដឹង ហើយយើងនឹងបញ្ជាក់ភ្លាមៗ។',
        reply_english: 'Most products are in stock. Please specify which product you want and we will confirm immediately.'
      },
      {
        intent: 'DELIVERY_TIME',
        reply_khmer: 'ការដឹកជញ្ជូនស្តង់ដារចំណាយពេល ២-៣ ថ្ងៃ។ ការដឹកជញ្ជូនលឿនអាចធ្វើបាននៅថ្ងៃដដែលដោយបន្ថែម $២។',
        reply_english: 'Standard delivery takes 2-3 days. Express delivery is available same day for an extra $2.'
      },
      {
        intent: 'DISCOUNT_REQUEST',
        reply_khmer: 'យើងផ្តល់ជូននូវការបញ្ចុះតម្លៃពិសេសសម្រាប់ការទិញចំនួនច្រើន។ សូមទាក់ទងមកយើងដោយផ្ទាល់ដើម្បីពិភាក្សា។',
        reply_english: 'We offer special discounts for bulk purchases. Please contact us directly to discuss.'
      },
      {
        intent: 'PAYMENT_QUESTION',
        reply_khmer: 'យើងទទួលទូទាត់តាម Bakong KHQR និង ABA Pay។ ក្រោយពីបង់ប្រាក់ សូមផ្ញើរូបភាពបង្ហាញការទូទាត់មកកាន់យើង។',
        reply_english: 'We accept Bakong KHQR and ABA Pay. After payment, please send us a screenshot to confirm.'
      },
      {
        intent: 'GENERAL',
        reply_khmer: 'សូមអរគុណសម្រាប់ការទំនាក់ទំនង! យើងនឹងឆ្លើយតបនៅពេលឆាប់ៗ។',
        reply_english: 'Thank you for reaching out! We will reply shortly.'
      }
    ];

    const { error: replyErr } = await supabase
      .from('quick_replies')
      .upsert(
        defaultReplies.map(r => ({ ...r, seller_id: sellerId })),
        { onConflict: 'seller_id,intent', ignoreDuplicates: true }
      );

    if (replyErr) {
      console.warn('    ⚠️  Quick replies seed warning:', replyErr.message);
    } else {
      console.log('    ✅ Default quick replies seeded (6 intents)');
    }

    // Insert demo products
    const demoProducts = [
      { name: 'Silk Scarf', name_khmer: 'កន្សែងសូត្រ', price_usd: 25.00, stock_count: 50 },
      { name: 'Cotton T-Shirt', name_khmer: 'អាវយឺតកប្បាស', price_usd: 12.00, stock_count: 100 },
      { name: 'Khmer Krama', name_khmer: 'ក្រមាខ្មែរ', price_usd: 8.50, stock_count: 75 }
    ];

    const { error: productErr } = await supabase
      .from('products')
      .upsert(
        demoProducts.map(p => ({ ...p, seller_id: sellerId })),
        { onConflict: 'seller_id,name', ignoreDuplicates: true }
      );

    if (productErr) {
      console.warn('    ⚠️  Products seed warning:', productErr.message);
    } else {
      console.log('    ✅ Demo products seeded (3 items)');
    }
  }

  console.log('\n✅ Database setup complete!');
  console.log('\nNext steps:');
  console.log('  1. Copy .env.example to .env and fill in your values');
  console.log('  2. Run: npm run bot');
  console.log('  3. Run: npm run dashboard');
  console.log('  4. Or run both: npm run dev\n');
}

setupDatabase().catch(err => {
  console.error('Fatal error during setup:', err.message);
  process.exit(1);
});
