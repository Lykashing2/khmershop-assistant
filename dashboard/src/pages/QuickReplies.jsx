import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';

const INTENTS = [
  { key: 'PRICE_INQUIRY',    label: 'Price Inquiry',     icon: '💰' },
  { key: 'STOCK_CHECK',      label: 'Stock Check',       icon: '📦' },
  { key: 'DELIVERY_TIME',    label: 'Delivery Time',     icon: '🚚' },
  { key: 'DISCOUNT_REQUEST', label: 'Discount Request',  icon: '🏷️' },
  { key: 'PAYMENT_QUESTION', label: 'Payment Question',  icon: '💳' },
  { key: 'GENERAL',          label: 'General',           icon: '💬' }
];

function ToggleSwitch({ checked, onChange }) {
  return (
    <button
      role="switch"
      aria-checked={checked}
      onClick={onChange}
      className={`relative w-11 h-6 rounded-full transition-colors focus:outline-none
        ${checked ? 'bg-green-500' : 'bg-gray-300'}`}
    >
      <span
        className={`absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full shadow transition-transform
          ${checked ? 'translate-x-5' : 'translate-x-0'}`}
      />
    </button>
  );
}

function EditForm({ reply, onSave, onCancel }) {
  const [khmer, setKhmer] = useState(reply.reply_khmer || '');
  const [english, setEnglish] = useState(reply.reply_english || '');

  return (
    <div className="space-y-2 mt-2">
      <div>
        <label className="text-xs text-gray-500 mb-1 block">Khmer reply</label>
        <textarea
          value={khmer}
          onChange={e => setKhmer(e.target.value)}
          className="w-full border border-gray-200 rounded-lg p-2.5 text-sm resize-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          rows={3}
          placeholder="ភាសាខ្មែរ..."
        />
      </div>
      <div>
        <label className="text-xs text-gray-500 mb-1 block">English translation</label>
        <textarea
          value={english}
          onChange={e => setEnglish(e.target.value)}
          className="w-full border border-gray-200 rounded-lg p-2.5 text-sm resize-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          rows={2}
          placeholder="English translation..."
        />
      </div>
      <div className="flex gap-2 pt-1">
        <button
          onClick={() => onSave({ reply_khmer: khmer, reply_english: english })}
          className="flex-1 bg-blue-600 text-white py-2.5 rounded-lg text-sm font-medium hover:bg-blue-700"
        >
          Save
        </button>
        <button
          onClick={onCancel}
          className="flex-1 bg-gray-100 text-gray-600 py-2.5 rounded-lg text-sm font-medium hover:bg-gray-200"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}

export default function QuickReplies() {
  const [replies, setReplies] = useState([]);
  const [usage, setUsage] = useState(0);
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(null);

  const DAILY_LIMIT = 100;

  useEffect(() => {
    fetchReplies();
    fetchUsage();
  }, []);

  async function fetchReplies() {
    const { data } = await supabase
      .from('quick_replies')
      .select('*')
      .order('intent');
    if (data) setReplies(data);
  }

  async function fetchUsage() {
    const today = new Date().toISOString().split('T')[0];
    const { data } = await supabase
      .from('ai_usage')
      .select('call_count')
      .eq('used_date', today)
      .maybeSingle();
    if (data) setUsage(data.call_count);
  }

  async function toggleActive(reply) {
    setSaving(reply.id);
    const { error } = await supabase
      .from('quick_replies')
      .update({ is_active: !reply.is_active })
      .eq('id', reply.id);

    if (!error) {
      setReplies(prev =>
        prev.map(r => r.id === reply.id ? { ...r, is_active: !r.is_active } : r)
      );
    }
    setSaving(null);
  }

  async function saveEdit(id, updates) {
    setSaving(id);
    const { error } = await supabase
      .from('quick_replies')
      .update(updates)
      .eq('id', id);

    if (!error) {
      setReplies(prev => prev.map(r => r.id === id ? { ...r, ...updates } : r));
    }
    setSaving(null);
    setEditing(null);
  }

  const usagePercent = Math.min((usage / DAILY_LIMIT) * 100, 100);
  const usageColor = usage > 80 ? 'text-red-500' : usage > 60 ? 'text-orange-500' : 'text-blue-600';

  return (
    <div className="min-h-screen bg-gray-50 pb-20">
      {/* Header with usage counter */}
      <div className="bg-white border-b border-gray-100 px-4 py-4">
        <div className="flex justify-between items-start mb-3">
          <div>
            <h1 className="text-base font-bold text-gray-900">Quick Replies</h1>
            <p className="text-xs text-gray-400 mt-0.5">Toggle AI replies per intent type</p>
          </div>
          <div className="text-right">
            <p className={`text-lg font-bold ${usageColor}`}>{usage} <span className="text-sm font-normal text-gray-400">/ {DAILY_LIMIT}</span></p>
            <p className="text-xs text-gray-400">AI calls today</p>
          </div>
        </div>
        {/* Usage bar */}
        <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
          <div
            className={`h-full rounded-full transition-all ${
              usagePercent > 80 ? 'bg-red-500' : usagePercent > 60 ? 'bg-orange-400' : 'bg-blue-500'
            }`}
            style={{ width: `${usagePercent}%` }}
          />
        </div>
      </div>

      {/* Reply templates */}
      <div className="px-4 py-4 space-y-3">
        {INTENTS.map(intent => {
          const reply = replies.find(r => r.intent === intent.key);

          return (
            <div
              key={intent.key}
              className="bg-white rounded-xl shadow-sm border border-gray-100 p-4"
            >
              {/* Intent header */}
              <div className="flex justify-between items-center mb-3">
                <div className="flex items-center gap-2">
                  <span className="text-lg">{intent.icon}</span>
                  <span className="text-sm font-semibold text-gray-800">{intent.label}</span>
                </div>
                {reply && (
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-gray-400">{reply.is_active ? 'AI on' : 'AI off'}</span>
                    <ToggleSwitch
                      checked={reply.is_active}
                      onChange={() => saving !== reply.id && toggleActive(reply)}
                    />
                  </div>
                )}
              </div>

              {/* Template content */}
              {reply ? (
                editing === reply.id ? (
                  <EditForm
                    reply={reply}
                    onSave={(updates) => saveEdit(reply.id, updates)}
                    onCancel={() => setEditing(null)}
                  />
                ) : (
                  <>
                    <p className="text-sm text-gray-700 leading-relaxed">{reply.reply_khmer}</p>
                    {reply.reply_english && (
                      <p className="text-xs text-gray-400 mt-1">({reply.reply_english})</p>
                    )}
                    <button
                      onClick={() => setEditing(reply.id)}
                      className="mt-2 text-xs text-blue-600 hover:text-blue-700 font-medium"
                    >
                      Edit template →
                    </button>
                  </>
                )
              ) : (
                <p className="text-sm text-gray-400 italic">No template configured</p>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
