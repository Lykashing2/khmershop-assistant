const axios = require('axios');

const MAX_FILE_SIZE_BYTES = 8 * 1024 * 1024; // 8 MB

async function downloadTelegramPhoto(bot, fileId) {
  const file = await bot.getFile(fileId);

  if (file.file_size && file.file_size > MAX_FILE_SIZE_BYTES) {
    throw new Error(`Photo too large (${(file.file_size / 1024 / 1024).toFixed(1)} MB). Max 8 MB.`);
  }

  const fileUrl = `https://api.telegram.org/file/bot${process.env.TELEGRAM_BOT_TOKEN}/${file.file_path}`;
  const response = await axios.get(fileUrl, { responseType: 'arraybuffer' });
  return {
    buffer: Buffer.from(response.data),
    base64: Buffer.from(response.data).toString('base64'),
    mimeType: 'image/jpeg'
  };
}

async function extractTextFromPhoto(bot, fileId) {
  try {
    const { base64 } = await downloadTelegramPhoto(bot, fileId);

    const body = {
      requests: [
        {
          image: { content: base64 },
          features: [{ type: 'TEXT_DETECTION', maxResults: 1 }]
        }
      ]
    };

    const response = await axios.post(
      `https://vision.googleapis.com/v1/images:annotate?key=${process.env.GOOGLE_CLOUD_VISION_API_KEY}`,
      body,
      { headers: { 'Content-Type': 'application/json' }, timeout: 15000 }
    );

    const annotations = response.data.responses?.[0]?.textAnnotations;
    if (!annotations || annotations.length === 0) {
      console.log('[OCR] No text detected in image');
      return null;
    }

    return annotations[0].description;
  } catch (err) {
    console.error('[OCR] Error:', err.message);
    return null;
  }
}

async function downloadAndUploadPhoto(bot, fileId, supabase) {
  try {
    const { buffer, mimeType } = await downloadTelegramPhoto(bot, fileId);

    const fileName = `${Date.now()}-${fileId.substring(0, 8)}.jpg`;
    const { data, error } = await supabase.storage
      .from('payment-screenshots')
      .upload(fileName, buffer, { contentType: mimeType, upsert: false });

    if (error) {
      console.error('[OCR] Storage upload error:', error.message);
      return null;
    }

    const { data: urlData } = supabase.storage
      .from('payment-screenshots')
      .getPublicUrl(data.path);

    return urlData.publicUrl;
  } catch (err) {
    console.error('[OCR] Upload error:', err.message);
    return null;
  }
}

module.exports = { extractTextFromPhoto, downloadAndUploadPhoto };
