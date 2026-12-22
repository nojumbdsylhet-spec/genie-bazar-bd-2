import { Gift, Heart, Loader2, Save, Users } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { formatPrice } from '../../lib/format.ts';
import type {
  AdminLoyaltyOverviewPayload,
  LoyaltyConfig,
  ReferralConfig,
} from '../../types.ts';
import { ResilientImage } from '../ResilientImage.tsx';

interface LoyaltyReferralTabProps {
  token: string;
  currencySymbol: string;
}

export function LoyaltyReferralTab({ token, currencySymbol }: LoyaltyReferralTabProps) {
  const [data, setData] = useState<AdminLoyaltyOverviewPayload | null>(null);
  const [loyaltyCfg, setLoyaltyCfg] = useState<LoyaltyConfig | null>(null);
  const [refCfg, setRefCfg] = useState<ReferralConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/loyalty', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = (await res.json()) as AdminLoyaltyOverviewPayload;
      if (res.ok) {
        setData(json);
        setLoyaltyCfg(json.config);
        setRefCfg(json.referral_config);
      }
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    load();
  }, [load]);

  const saveLoyalty = async () => {
    if (!loyaltyCfg) return;
    setSaving(true);
    setNotice('');
    try {
      const res = await fetch('/api/admin/loyalty/config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(loyaltyCfg),
      });
      if (res.ok) {
        setNotice('GENIE REWARDS settings saved.');
        await load();
      }
    } finally {
      setSaving(false);
    }
  };

  const saveReferral = async () => {
    if (!refCfg) return;
    setSaving(true);
    setNotice('');
    try {
      const res = await fetch('/api/admin/referrals/config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(refCfg),
      });
      if (res.ok) {
        setNotice('Refer & Earn settings saved.');
        await load();
      }
    } finally {
      setSaving(false);
    }
  };

  if (loading || !data || !loyaltyCfg || !refCfg) {
    return (
      <div className="bg-white border border-[#003B24]/12 rounded-xl p-12 flex items-center justify-center gap-2 text-sm text-[#003B24]/70">
        <Loader2 className="w-5 h-5 animate-spin text-[#008A2E]" />
        <span>Loading Rewards &amp; Referrals...</span>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {notice ? (
        <div className="px-4 py-3 rounded-xl bg-[#EAF7E8] border border-[#008A2E]/25 text-sm font-medium text-[#003B24]">
          {notice}
        </div>
      ) : null}

      {/* Summary Totals */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Stat label="Reward Accounts" value={data.totals.total_accounts} />
        <Stat label="Outstanding Points" value={data.totals.outstanding_points} />
        <Stat label="Rewarded Referrals" value={data.totals.rewarded_referrals} />
        <Stat label="Pending Referrals" value={data.totals.pending_referrals} />
      </div>

      {/* Config Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white border border-[#003B24]/12 rounded-xl p-5 space-y-4">
          <h2 className="font-display font-bold text-base text-[#003B24] flex items-center gap-2">
            <Gift className="w-4.5 h-4.5 text-[#008A2E]" />
            <span>GENIE REWARDS Rules</span>
          </h2>
          <label className="inline-flex items-center gap-2 text-xs font-semibold">
            <input
              type="checkbox"
              checked={loyaltyCfg.enabled}
              onChange={(e) => setLoyaltyCfg({ ...loyaltyCfg, enabled: e.target.checked })}
              className="accent-[#008A2E]"
            />
            <span>Enable Loyalty Points Program</span>
          </label>
          <div className="grid grid-cols-2 gap-3 text-xs">
            <NumField label={`Spend Amount (${currencySymbol})`} value={loyaltyCfg.earn_per_amount} onChange={(v) => setLoyaltyCfg({ ...loyaltyCfg, earn_per_amount: v })} />
            <NumField label="Points Earned" value={loyaltyCfg.earn_points} onChange={(v) => setLoyaltyCfg({ ...loyaltyCfg, earn_points: v })} />
            <NumField label={`Value / Point (${currencySymbol})`} value={loyaltyCfg.point_value_amount} onChange={(v) => setLoyaltyCfg({ ...loyaltyCfg, point_value_amount: v })} />
            <NumField label="Min Redeem Points" value={loyaltyCfg.min_redeem_points} onChange={(v) => setLoyaltyCfg({ ...loyaltyCfg, min_redeem_points: v })} />
            <NumField label="Max Discount (%)" value={loyaltyCfg.max_redeem_percent} onChange={(v) => setLoyaltyCfg({ ...loyaltyCfg, max_redeem_percent: v })} />
            <NumField label="Expiry Days (0=Never)" value={loyaltyCfg.expiry_days} onChange={(v) => setLoyaltyCfg({ ...loyaltyCfg, expiry_days: v })} />
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={saveLoyalty}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#008A2E] text-white text-xs font-semibold hover:bg-[#003B24] cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            <span>Save Rewards Rules</span>
          </button>
        </section>

        <section className="bg-white border border-[#003B24]/12 rounded-xl p-5 space-y-4">
          <h2 className="font-display font-bold text-base text-[#003B24] flex items-center gap-2">
            <Users className="w-4.5 h-4.5 text-[#008A2E]" />
            <span>Refer &amp; Earn Rules</span>
          </h2>
          <label className="inline-flex items-center gap-2 text-xs font-semibold">
            <input
              type="checkbox"
              checked={refCfg.enabled}
              onChange={(e) => setRefCfg({ ...refCfg, enabled: e.target.checked })}
              className="accent-[#008A2E]"
            />
            <span>Enable Referral Program</span>
          </label>
          <div className="grid grid-cols-2 gap-3 text-xs">
            <NumField label="Referrer Reward (pts)" value={refCfg.referrer_reward_points} onChange={(v) => setRefCfg({ ...refCfg, referrer_reward_points: v })} />
            <NumField label="Friend Reward (pts)" value={refCfg.referred_reward_points} onChange={(v) => setRefCfg({ ...refCfg, referred_reward_points: v })} />
            <NumField label={`Min Order (${currencySymbol})`} value={refCfg.min_order_amount} onChange={(v) => setRefCfg({ ...refCfg, min_order_amount: v })} />
            <NumField label="Max Referrals / User" value={refCfg.max_referrals_per_customer} onChange={(v) => setRefCfg({ ...refCfg, max_referrals_per_customer: v })} />
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={saveReferral}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#008A2E] text-white text-xs font-semibold hover:bg-[#003B24] cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            <span>Save Referral Rules</span>
          </button>
        </section>
      </div>

      {/* Aggregate Wishlist Analytics (No Customer PII) */}
      <section className="bg-white border border-[#003B24]/12 rounded-xl p-5">
        <h2 className="font-display font-bold text-base text-[#003B24] mb-3 flex items-center gap-2">
          <Heart className="w-4 h-4 text-red-500" />
          <span>Aggregate Wishlist Analytics</span>
        </h2>
        {data.wishlist_analytics.length === 0 ? (
          <p className="text-xs text-[#003B24]/60 py-6 text-center border border-dashed border-[#003B24]/15 rounded-lg">
            No wishlist saves recorded yet.
          </p>
        ) : (
          <div className="divide-y divide-[#003B24]/8">
            {data.wishlist_analytics.slice(0, 12).map((w) => (
              <div key={w.product_id} className="py-2.5 flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg overflow-hidden bg-[#EAF7E8]/50 shrink-0">
                  <ResilientImage src={w.image_url} alt={w.product_name} className="w-full h-full object-cover" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-medium text-[#003B24] truncate">{w.product_name}</div>
                  <div className="text-[11px] text-[#003B24]/60">
                    {formatPrice(w.current_price, currencySymbol)} · Stock: {w.stock}
                  </div>
                </div>
                <span className="font-mono-num text-xs font-bold text-[#008A2E] bg-[#EAF7E8] px-2.5 py-1 rounded-full">
                  {w.wishlist_count} saves
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Recent Points Ledger */}
      <section className="bg-white border border-[#003B24]/12 rounded-xl p-5">
        <h2 className="font-display font-bold text-base text-[#003B24] mb-3">
          Loyalty Transaction Ledger ({data.recent_transactions.length})
        </h2>
        {data.recent_transactions.length === 0 ? (
          <p className="text-xs text-[#003B24]/60 py-6 text-center border border-dashed border-[#003B24]/15 rounded-lg">
            No transactions yet. Points are awarded automatically when orders are marked Delivered.
          </p>
        ) : (
          <div className="overflow-x-auto border border-[#003B24]/10 rounded-xl">
            <table className="w-full text-xs text-left">
              <thead className="bg-[#EAF7E8]/50 text-[#003B24]">
                <tr>
                  <th className="px-3 py-2">Date</th>
                  <th className="px-3 py-2">Customer</th>
                  <th className="px-3 py-2">Type</th>
                  <th className="px-3 py-2">Note</th>
                  <th className="px-3 py-2 text-right">Points</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#003B24]/8">
                {data.recent_transactions.map((t) => (
                  <tr key={t.id}>
                    <td className="px-3 py-2 whitespace-nowrap">{new Date(t.created_at).toLocaleDateString()}</td>
                    <td className="px-3 py-2 truncate max-w-[180px]">{t.customer_label}</td>
                    <td className="px-3 py-2 capitalize">{t.tx_type}</td>
                    <td className="px-3 py-2">{t.note}</td>
                    <td className={`px-3 py-2 text-right font-mono-num font-bold ${t.points >= 0 ? 'text-[#008A2E]' : 'text-red-600'}`}>
                      {t.points >= 0 ? `+${t.points}` : t.points}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="bg-white border border-[#003B24]/12 rounded-xl p-4">
      <div className="text-xs text-[#003B24]/65">{label}</div>
      <div className="font-mono-num text-2xl font-bold text-[#003B24] mt-1">
        {Number(value || 0).toLocaleString()}
      </div>
    </div>
  );
}

function NumField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
}) {
  return (
    <label className="block">
      <span className="block font-semibold text-[#003B24]/80 mb-1">{label}</span>
      <input
        type="number"
        min={0}
        step="any"
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full h-9 px-2.5 rounded-lg border border-[#003B24]/20 font-mono-num"
      />
    </label>
  );
}
