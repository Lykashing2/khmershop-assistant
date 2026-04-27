import { useEffect, useState, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import OrderCard from '../components/OrderCard';
import PaymentModal from '../components/PaymentModal';

const FILTERS = [
  { key: 'All',              label: 'All' },
  { key: 'new',              label: 'New' },
  { key: 'pending_payment',  label: 'Pending Payment' },
  { key: 'payment_uploaded', label: 'Review Needed' },
  { key: 'payment_verified', label: 'Verified' },
  { key: 'shipped',          label: 'Shipped' }
];

function computeStats(orders) {
  const todayStr = new Date().toDateString();
  const todayOrders = orders.filter(o => new Date(o.created_at).toDateString() === todayStr);
  const revenue = todayOrders
    .filter(o => ['payment_verified', 'shipped', 'completed'].includes(o.status))
    .reduce((sum, o) => sum + (Number(o.amount_due) || 0), 0);
  const pending = orders.filter(o =>
    ['pending_payment', 'payment_uploaded'].includes(o.status)
  ).length;
  return { total: todayOrders.length, revenue, pending };
}

export default function Orders() {
  const [orders, setOrders] = useState([]);
  const [filter, setFilter] = useState('All');
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState({ total: 0, revenue: 0, pending: 0 });

  const fetchOrders = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('orders')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(200);

    if (!error && data) {
      setOrders(data);
      setStats(computeStats(data));
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    fetchOrders();

    // Realtime subscription for live updates
    const channel = supabase
      .channel('orders-realtime')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'orders' },
        (payload) => {
          setOrders(prev => {
            const next = [payload.new, ...prev];
            setStats(computeStats(next));
            return next;
          });
        }
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'orders' },
        (payload) => {
          setOrders(prev => {
            const next = prev.map(o => o.id === payload.new.id ? payload.new : o);
            setStats(computeStats(next));
            return next;
          });
        }
      )
      .subscribe();

    return () => supabase.removeChannel(channel);
  }, [fetchOrders]);

  function handleStatusUpdate(orderId, newStatus) {
    setOrders(prev => {
      const next = prev.map(o => o.id === orderId ? { ...o, status: newStatus } : o);
      setStats(computeStats(next));
      return next;
    });
  }

  const filtered = filter === 'All'
    ? orders
    : orders.filter(o => o.status === filter);

  const pendingCount = orders.filter(o => o.status === 'payment_uploaded').length;

  return (
    <div className="min-h-screen bg-gray-50 pb-20">
      {/* Stats Bar */}
      <div className="bg-white border-b border-gray-100 px-4 py-4 grid grid-cols-3 gap-2 text-center">
        <div className="py-1">
          <p className="text-2xl font-bold text-blue-600">{stats.total}</p>
          <p className="text-xs text-gray-500 mt-0.5">Today's Orders</p>
        </div>
        <div className="py-1 border-x border-gray-100">
          <p className="text-2xl font-bold text-green-600">${stats.revenue.toFixed(2)}</p>
          <p className="text-xs text-gray-500 mt-0.5">Revenue</p>
        </div>
        <div className="py-1">
          <p className="text-2xl font-bold text-orange-500">{stats.pending}</p>
          <p className="text-xs text-gray-500 mt-0.5">Pending</p>
        </div>
      </div>

      {/* Review needed banner */}
      {pendingCount > 0 && (
        <button
          onClick={() => setFilter('payment_uploaded')}
          className="w-full bg-orange-50 border-b border-orange-200 px-4 py-2.5 text-sm text-orange-700 font-medium text-left flex justify-between items-center"
        >
          <span>⚠️ {pendingCount} payment{pendingCount > 1 ? 's' : ''} need review</span>
          <span className="text-orange-500">View →</span>
        </button>
      )}

      {/* Filter Chips */}
      <div className="flex gap-2 px-4 py-3 overflow-x-auto scrollbar-hide">
        {FILTERS.map(f => (
          <button
            key={f.key}
            onClick={() => setFilter(f.key)}
            className={`flex-shrink-0 px-3 py-1.5 rounded-full text-sm font-medium transition-colors
              ${filter === f.key
                ? 'bg-blue-600 text-white shadow-sm'
                : 'bg-white text-gray-600 border border-gray-200 hover:border-blue-300'
              }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* Order List */}
      <div className="px-4">
        {loading ? (
          <div className="py-16 text-center">
            <div className="inline-block w-8 h-8 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" />
            <p className="text-gray-400 text-sm mt-3">Loading orders...</p>
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-16 text-center">
            <p className="text-4xl mb-3">📭</p>
            <p className="text-gray-500 font-medium">No orders found</p>
            <p className="text-gray-400 text-sm mt-1">
              {filter === 'All' ? 'Orders will appear here as buyers message your bot.' : `No ${filter.replace(/_/g, ' ')} orders.`}
            </p>
          </div>
        ) : (
          <>
            <p className="text-xs text-gray-400 mb-3 mt-1">{filtered.length} order{filtered.length !== 1 ? 's' : ''}</p>
            {filtered.map(order => (
              <OrderCard
                key={order.id}
                order={order}
                onViewPayment={setSelectedOrder}
              />
            ))}
          </>
        )}
      </div>

      {/* Payment Modal */}
      {selectedOrder && (
        <PaymentModal
          order={selectedOrder}
          onClose={() => setSelectedOrder(null)}
          onStatusUpdate={handleStatusUpdate}
        />
      )}
    </div>
  );
}
