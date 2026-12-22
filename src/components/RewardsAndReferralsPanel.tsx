import { Check, Copy, Gift, Loader2, Share2, Users } from 'lucide-react';
import { useEffect, useState } from 'react';
import { formatPrice } from '../lib/format.ts';
import { buildChannelUrls, copyShareText, getShareOrigin } from '../lib/share.ts';
import type { CustomerReferralSummary, LoyaltyAccountSummary } from '../types.ts';

interface RewardsAndReferralsPanelProps {
  currencySymbol: string;
}

export function RewardsAndReferralsPanel({
  currencySymbol,
}: RewardsAndReferralsPanelProps) {
  const [loyalty, setLoyalty] = useState<LoyaltyAccountSummary | null>(null);
  const [referrals, setReferrals] = useState<CustomerReferralSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const [lRes, rRes] = await Promise.all([
          fetch('/api/customer/rewards', { credentials: 'include' }),
          fetch('/api/customer/referrals', { credentials: 'include' }),
        ]);
        if (alive && lRes.ok) {
          setLoyalty((await lRes.json()) as LoyaltyAccountSummary);
        }
        if (alive && rRes.ok) {
          setReferrals((await rRes.json()) as CustomerReferralSummary);
        }
      } finally {
        if (alive) setLoading(false);
      }
    };
    load();
    return () => {
      alive = false;
    };
  }, []);

  if (loading) {
    return (
      <div className="py-12 flex items-center justify-center gap-2 text-sm text-[#003B24]/70">
        <Loader2 className="w-5 h-5 animate-spin text-[#008A2E]" />
        <span>Loading GENIE REWARDS &amp; Referrals...</span>
      </div>
    );
  }

  const refUrl = referrals?.referral_code
    ? `${getShareOrigin()}/?ref=${encodeURIComponent(referrals.referral_code)}`
    : getShareOrigin();
  const shareText = referrals
    ? `GENIE BAZAR-এ অর্ডার করে বোনাস পয়েন্ট জিতুন! আমার রেফারেল কোড: ${referrals.referral_code}`
    : 'GENIE BAZAR';
  const channels = buildChannelUrls({
    title: 'GENIE BAZAR Referral Invite',
    text: shareText,
    url: refUrl,
  });

  const handleCopy = async () => {
    try {
      await copyShareText(refUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="space-y-6">
      {/* GENIE REWARDS Card */}
      {loyalty ? (
        <section className="bg-white border border-[#003B24]/12 rounded-2xl overflow-hidden">
          <div className="bg-gradient-to-r from-[#003B24] via-[#005828] to-[#008A2E] text-white p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#FFD43B] uppercase tracking-wider mb-1">
                <Gift className="w-4 h-4" aria-hidden="true" />
                <span>GENIE REWARDS</span>
              </div>
              <div className="font-mono-num text-3xl sm:text-4xl font-bold">
                {loyalty.balance_points.toLocaleString()} pts
              </div>
              <p className="text-xs text-white/85 mt-1">
                Redeemable discount value:{' '}
                <strong className="font-mono-num">
                  {formatPrice(loyalty.redeemable_value, currencySymbol)}
                </strong>
                {loyalty.expiring_soon_points > 0
                  ? ` · ${loyalty.expiring_soon_points} pts expiring within 30 days`
                  : ''}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 text-center">
              <div className="bg-white/12 rounded-xl px-4 py-2.5">
                <div className="font-mono-num font-bold text-lg">
                  {loyalty.lifetime_earned}
                </div>
                <div className="text-[11px] text-white/80">Total Earned</div>
              </div>
              <div className="bg-white/12 rounded-xl px-4 py-2.5">
                <div className="font-mono-num font-bold text-lg">
                  {loyalty.lifetime_redeemed}
                </div>
                <div className="text-[11px] text-white/80">Redeemed</div>
              </div>
            </div>
          </div>

          <div className="p-5 space-y-4">
            <div className="text-xs text-[#003B24]/75 bg-[#EAF7E8]/55 border border-[#003B24]/10 rounded-xl p-3">
              Earn <strong>{loyalty.config.earn_points} pt</strong> for every{' '}
              <strong>{formatPrice(loyalty.config.earn_per_amount, currencySymbol)}</strong> on{' '}
              <strong>delivered</strong> orders. Minimum{' '}
              <strong>{loyalty.config.min_redeem_points} pts</strong> to redeem (up to{' '}
              <strong>{loyalty.config.max_redeem_percent}%</strong> off subtotal at checkout).
            </div>

            <div>
              <h4 className="font-display font-semibold text-sm text-[#003B24] mb-2">
                Points Transaction Ledger
              </h4>
              {loyalty.transactions.length === 0 ? (
                <p className="text-xs text-[#003B24]/60 py-4 text-center border border-dashed border-[#003B24]/15 rounded-xl">
                  No points transactions yet. Complete a delivered order to start earning!
                </p>
              ) : (
                <div className="overflow-x-auto border border-[#003B24]/10 rounded-xl">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-[#EAF7E8]/50 text-[#003B24]">
                      <tr>
                        <th className="px-3 py-2">Date</th>
                        <th className="px-3 py-2">Type</th>
                        <th className="px-3 py-2">Note</th>
                        <th className="px-3 py-2 text-right">Points</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#003B24]/8">
                      {loyalty.transactions.map((tx) => (
                        <tr key={tx.id}>
                          <td className="px-3 py-2 whitespace-nowrap text-[#003B24]/65">
                            {new Date(tx.created_at).toLocaleDateString()}
                          </td>
                          <td className="px-3 py-2 capitalize font-medium text-[#003B24]">
                            {tx.tx_type}
                          </td>
                          <td className="px-3 py-2 text-[#003B24]/80">{tx.note}</td>
                          <td
                            className={`px-3 py-2 text-right font-mono-num font-bold whitespace-nowrap ${
                              tx.points >= 0 ? 'text-[#008A2E]' : 'text-red-600'
                            }`}
                          >
                            {tx.points >= 0 ? `+${tx.points}` : tx.points}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </section>
      ) : null}

      {/* Refer & Earn Card */}
      {referrals ? (
        <section className="bg-white border border-[#003B24]/12 rounded-2xl p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h3 className="font-display text-lg font-bold text-[#003B24] flex items-center gap-2">
                <Users className="w-5 h-5 text-[#008A2E]" aria-hidden="true" />
                <span>Refer &amp; Earn</span>
              </h3>
              <p className="text-xs text-[#003B24]/70 mt-1">
                You earn <strong>{referrals.config.referrer_reward_points} pts</strong> and your friend earns{' '}
                <strong>{referrals.config.referred_reward_points} pts</strong> when their qualifying order (
                {formatPrice(referrals.config.min_order_amount, currencySymbol)}+) is delivered.
              </p>
            </div>
            <div className="flex gap-3 text-center">
              <div className="bg-[#EAF7E8] rounded-xl px-3.5 py-2">
                <div className="font-mono-num font-bold text-[#003B24]">{referrals.rewarded_count}</div>
                <div className="text-[10px] text-[#003B24]/70">Rewarded</div>
              </div>
              <div className="bg-[#FFD43B]/25 rounded-xl px-3.5 py-2">
                <div className="font-mono-num font-bold text-[#003B24]">{referrals.pending_count}</div>
                <div className="text-[10px] text-[#003B24]/70">Pending</div>
              </div>
            </div>
          </div>

          <div className="p-4 rounded-xl bg-[#EAF7E8]/55 border border-[#003B24]/12 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="text-[11px] uppercase font-semibold text-[#003B24]/60">
                Your Unique Referral Code
              </div>
              <div className="font-mono-num text-xl font-bold text-[#003B24] tracking-wider">
                {referrals.referral_code}
              </div>
              <div className="text-[11px] text-[#003B24]/65 break-all mt-0.5">{refUrl}</div>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#008A2E] text-white text-xs font-semibold hover:bg-[#003B24] cursor-pointer"
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'Copied!' : 'Copy Link'}</span>
              </button>
              <a
                href={channels.whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#25D366] text-white text-xs font-semibold hover:opacity-90"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>WhatsApp</span>
              </a>
              <a
                href={channels.facebookHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#1877F2] text-white text-xs font-semibold hover:opacity-90"
              >
                <span>Facebook</span>
              </a>
            </div>
          </div>

          {referrals.history.length > 0 ? (
            <div className="overflow-x-auto border border-[#003B24]/10 rounded-xl">
              <table className="w-full text-xs text-left">
                <thead className="bg-[#EAF7E8]/50 text-[#003B24]">
                  <tr>
                    <th className="px-3 py-2">Friend</th>
                    <th className="px-3 py-2">Order</th>
                    <th className="px-3 py-2">Status</th>
                    <th className="px-3 py-2 text-right">Reward</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#003B24]/8">
                  {referrals.history.map((h) => (
                    <tr key={h.id}>
                      <td className="px-3 py-2 text-[#003B24] font-medium">
                        {h.referred_display_name}
                      </td>
                      <td className="px-3 py-2 font-mono-num text-[#003B24]/70">
                        {h.order_code}
                      </td>
                      <td className="px-3 py-2 capitalize">
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                            h.status === 'rewarded'
                              ? 'bg-[#EAF7E8] text-[#008A2E]'
                              : h.status === 'voided'
                              ? 'bg-red-50 text-red-700'
                              : 'bg-[#FFD43B]/30 text-[#003B24]'
                          }`}
                        >
                          {h.status}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-right font-mono-num font-bold text-[#008A2E]">
                        {h.status === 'rewarded' ? `+${h.reward_points} pts` : `${h.reward_points} pts`}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
