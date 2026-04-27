import { useState } from 'react';
import { supabase } from '../lib/supabase';

export default function PaymentModal({ order, onClose, onStatusUpdate }) {
  const [loading, setLoading] = useState(false);

  const ocr = order.ocr_data || {};
  const screenshotUrl = order.screenshot_url;

  async function updateStatus(newStatus) {
    setLoading(true);
    const { error } = await supabase
      .from('orders')
      .update({ status: newStatus })
      .eq('id', order.id);

    if (!error) {
      onStatusUpdate(order.id, newStatus);
      onClose();
    } else {
      console.error('Status update failed:', error.message);
    }
    setLoading(false);
  }

  const amountColor =
    ocr.amount_matches === true
      ? 'text-green-600'
      : ocr.amount_matches === false
      ? 'text-red-500'
      : 'text-gray-700';

  return (
    <div
      className="fixed inset-0 bg-black/60 flex items-end sm:items-center justify-center z-50"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="bg-white rounded-t-3xl sm:rounded-2xl w-full sm:max-w-md max-h-[90vh] overflow-y-auto">
        {/* Drag handle (mobile) */}
        <div className="flex justify-center pt-3 pb-1 sm:hidden">
          <div className="w-10 h-1 bg-gray-300 rounded-full" />
        </div>

        <div className="p-5">
          {/* Header */}
          <div className="flex justify-between items-center mb-4">
            <div>
              <h2 className="text-lg font-bold text-gray-900">Payment Review</h2>
              <p className="text-xs text-gray-400">Order #{order.id.substring(0, 8)}</p>
            </div>
            <button
              onClick={onClose}
              className="w-8 h-8 flex items-center justify-center rounded-full bg-gray-100 text-gray-500 hover:bg-gray-200"
            >
              ✕
            </button>
          </div>

          {/* Screenshot */}
          {screenshotUrl ? (
            <div className="mb-4 rounded-xl overflow-hidden border border-gray-200 bg-gray-50">
              <img
                src={screenshotUrl}
                alt="Payment screenshot"
                className="w-full object-contain max-h-64"
                onError={(e) => {
                  e.target.style.display = 'none';
                  e.target.nextSibling.style.display = 'flex';
                }}
              />
              <div className="hidden items-center justify-center h-32 text-gray-400 text-sm">
                Screenshot unavailable
              </div>
            </div>
          ) : (
            <div className="mb-4 h-24 flex items-center justify-center rounded-xl border border-dashed border-gray-300 text-gray-400 text-sm">
              No screenshot uploaded
            </div>
          )}

          {/* OCR Results */}
          <div className="bg-gray-50 rounded-xl p-4 mb-4 space-y-2">
            <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3">OCR Results</p>

            <div className="flex justify-between text-sm">
              <span className="text-gray-500">Amount detected</span>
              <span className={`font-mono font-medium ${amountColor}`}>
                {ocr.amount_detected != null
                  ? `$${Number(ocr.amount_detected).toFixed(2)}`
                  : '—'}
                {ocr.amount_matches === true && ' ✓'}
                {ocr.amount_matches === false && ' ✗'}
              </span>
            </div>

            <div className="flex justify-between text-sm">
              <span className="text-gray-500">Order amount</span>
              <span className="font-mono font-medium">
                {order.amount_due ? `$${Number(order.amount_due).toFixed(2)}` : '—'}
              </span>
            </div>

            <div className="flex justify-between text-sm">
              <span className="text-gray-500">Reference</span>
              <span className="font-mono text-gray-700">
                {ocr.reference_number || '—'}
              </span>
            </div>

            <div className="flex justify-between text-sm">
              <span className="text-gray-500">Success keyword</span>
              <span>{ocr.has_success_keyword ? '✅ Found' : '❌ Not found'}</span>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="space-y-2">
            <button
              onClick={() => updateStatus('payment_verified')}
              disabled={loading}
              className="w-full bg-green-600 text-white py-3.5 rounded-xl font-semibold hover:bg-green-700 active:bg-green-800 disabled:opacity-50 transition-colors"
            >
              ✅ Approve Payment
            </button>
            <button
              onClick={() => updateStatus('shipped')}
              disabled={loading}
              className="w-full bg-purple-600 text-white py-3.5 rounded-xl font-semibold hover:bg-purple-700 disabled:opacity-50 transition-colors"
            >
              🚚 Mark as Shipped
            </button>
            <button
              onClick={() => updateStatus('cancelled')}
              disabled={loading}
              className="w-full bg-red-50 text-red-600 border border-red-200 py-3.5 rounded-xl font-semibold hover:bg-red-100 disabled:opacity-50 transition-colors"
            >
              ✕ Reject Payment
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
