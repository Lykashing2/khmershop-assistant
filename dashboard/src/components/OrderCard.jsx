const STATUS_CONFIG = {
  new:               { label: 'New',             classes: 'bg-blue-100 text-blue-800' },
  pending_payment:   { label: 'Pending Payment',  classes: 'bg-yellow-100 text-yellow-800' },
  payment_uploaded:  { label: 'Review Needed',    classes: 'bg-orange-100 text-orange-800' },
  payment_verified:  { label: 'Verified',         classes: 'bg-green-100 text-green-800' },
  shipped:           { label: 'Shipped',           classes: 'bg-purple-100 text-purple-800' },
  completed:         { label: 'Completed',         classes: 'bg-gray-100 text-gray-700' },
  cancelled:         { label: 'Cancelled',         classes: 'bg-red-100 text-red-700' }
};

const SOURCE_BADGE = {
  telegram: { label: 'Telegram', classes: 'bg-sky-100 text-sky-700' },
  manual:   { label: 'Manual',   classes: 'bg-gray-100 text-gray-600' }
};

export default function OrderCard({ order, onViewPayment }) {
  const status = STATUS_CONFIG[order.status] || { label: order.status, classes: 'bg-gray-100 text-gray-600' };
  const source = SOURCE_BADGE[order.source] || SOURCE_BADGE.manual;

  const timeStr = new Date(order.created_at).toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  });

  const dateStr = new Date(order.created_at).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric'
  });

  const isToday = new Date(order.created_at).toDateString() === new Date().toDateString();
  const displayTime = isToday ? timeStr : dateStr;

  return (
    <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-4 mb-3 active:scale-[0.99] transition-transform">
      {/* Header row */}
      <div className="flex justify-between items-start mb-2">
        <div className="flex-1 min-w-0 mr-2">
          <div className="flex items-center gap-2 mb-0.5">
            <p className="font-semibold text-gray-900 truncate">
              {order.buyer_name || 'Unknown Buyer'}
            </p>
            <span className={`flex-shrink-0 text-xs font-medium px-1.5 py-0.5 rounded ${source.classes}`}>
              {source.label}
            </span>
          </div>
          <p className="text-xs text-gray-400">
            #{order.id.substring(0, 8)} · {displayTime}
          </p>
        </div>
        <span className={`flex-shrink-0 text-xs font-medium px-2 py-1 rounded-full ${status.classes}`}>
          {status.label}
        </span>
      </div>

      {/* Product description */}
      <p className="text-sm text-gray-700 mb-3 line-clamp-2">
        {order.product_description}
      </p>

      {/* Footer row */}
      <div className="flex justify-between items-center">
        <span className="text-base font-bold text-gray-900">
          {order.amount_due
            ? `$${Number(order.amount_due).toFixed(2)}`
            : <span className="text-sm font-normal text-gray-400">Price TBD</span>
          }
        </span>

        <div className="flex gap-2">
          {order.screenshot_url && (
            <button
              onClick={() => onViewPayment(order)}
              className="text-sm bg-blue-600 text-white px-3 py-1.5 rounded-lg hover:bg-blue-700 active:bg-blue-800 transition-colors"
            >
              View Payment
            </button>
          )}
          {(order.status === 'new' || order.status === 'pending_payment') && !order.screenshot_url && (
            <span className="text-xs text-yellow-600 bg-yellow-50 px-2 py-1.5 rounded-lg">
              Awaiting payment
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
