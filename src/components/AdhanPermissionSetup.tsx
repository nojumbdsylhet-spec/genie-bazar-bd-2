import {
  AlertTriangle,
  BatteryCharging,
  Bell,
  CheckCircle2,
  Clock,
  ExternalLink,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  X,
} from 'lucide-react';
import {
  countGrantedAdhanPermissions,
  type AdhanPermissions,
} from '../lib/adhanBridge.ts';

interface AdhanPermissionSetupProps {
  isAndroidNative: boolean;
  pluginAvailable: boolean;
  permissions: AdhanPermissions;
  checking: boolean;
  nextSummary?: string;
  onRefresh: () => void;
  onRequestNotifications: () => void;
  onOpenExactAlarmSettings: () => void;
  onOpenBatterySettings: () => void;
  onOpenAppDetailsSettings: () => void;
  onClose?: () => void;
  mode?: 'panel' | 'modal';
}

interface PermissionStepItem {
  id: 'notifications' | 'exactAlarms' | 'battery';
  number: number;
  titleEn: string;
  titleBn: string;
  targetLabel: string;
  granted: boolean;
  androidPath: string;
  descriptionBn: string;
  actionLabel: string;
  onAction: () => void;
  Icon: typeof Bell;
}

export function AdhanPermissionSetup({
  isAndroidNative,
  pluginAvailable,
  permissions,
  checking,
  nextSummary,
  onRefresh,
  onRequestNotifications,
  onOpenExactAlarmSettings,
  onOpenBatterySettings,
  onOpenAppDetailsSettings,
  onClose,
  mode = 'panel',
}: AdhanPermissionSetupProps) {
  const readyCount = countGrantedAdhanPermissions(permissions);
  const allReady = readyCount === 3;
  const isNativePluginReady = isAndroidNative && pluginAvailable;

  const steps: PermissionStepItem[] = [
    {
      id: 'notifications',
      number: 1,
      titleEn: 'Notifications',
      titleBn: 'নোটিফিকেশন',
      targetLabel: 'Allow',
      granted: permissions.notifications,
      androidPath: 'Settings → Apps → GENIE BAZAR → Notifications → Allow',
      descriptionBn:
        'নামাজের ওয়াক্ত হলে আজান চলাকালীন লক-স্ক্রিন নোটিফিকেশন ও “আজান বন্ধ করুন” বাটন দেখাতে এটি প্রয়োজন।',
      actionLabel: permissions.notifications ? 'Manage Settings' : 'Allow Notifications',
      onAction: onRequestNotifications,
      Icon: Bell,
    },
    {
      id: 'exactAlarms',
      number: 2,
      titleEn: 'Alarms & Reminders',
      titleBn: 'অ্যালার্ম ও রিমাইন্ডার',
      targetLabel: 'Exact Alarm Allowed',
      granted: permissions.exactAlarms,
      androidPath: 'Settings → Apps → GENIE BAZAR → Alarms & reminders → Allow',
      descriptionBn:
        'ফোন লক বা ব্যাকগ্রাউন্ডে থাকলেও ঠিক নির্ধারিত মিনিটে স্বয়ংক্রিয়ভাবে আজান বাজাতে Exact Alarm অনুমতি প্রয়োজন।',
      actionLabel: permissions.exactAlarms ? 'Manage Settings' : 'Open Exact Alarm Settings',
      onAction: onOpenExactAlarmSettings,
      Icon: Clock,
    },
    {
      id: 'battery',
      number: 3,
      titleEn: 'Battery Usage',
      titleBn: 'ব্যাটারি ব্যবহার',
      targetLabel: 'Unrestricted',
      granted: permissions.batteryOptimizationIgnored,
      androidPath: 'Settings → Apps → GENIE BAZAR → Battery → Unrestricted',
      descriptionBn:
        'ব্যাটারি সেভার বা Doze মোড যাতে আজানের অ্যালার্ম বন্ধ না করে দেয়, সেজন্য Unrestricted নির্বাচন করুন।',
      actionLabel: permissions.batteryOptimizationIgnored
        ? 'Manage Settings'
        : 'Open Battery Settings',
      onAction: onOpenBatterySettings,
      Icon: BatteryCharging,
    },
  ];

  const firstMissing = steps.find((s) => !s.granted) || null;

  const content = (
    <div
      className={
        mode === 'modal'
          ? 'bg-white border border-[#003B24]/20 rounded-2xl max-w-2xl w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden'
          : 'rounded-2xl bg-[#F4FAF4] border border-[#003B24]/15 overflow-hidden'
      }
      onClick={(e) => e.stopPropagation()}
    >
      {/* Header */}
      <div
        className={`px-4 sm:px-5 py-4 flex items-start justify-between gap-3 border-b border-[#003B24]/12 ${
          mode === 'modal' ? 'bg-gradient-to-r from-[#003B24] to-[#007036] text-white' : 'bg-[#EAF7E8] text-[#003B24]'
        }`}
      >
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            {isAndroidNative ? (
              <Smartphone
                className={`w-4 h-4 shrink-0 ${mode === 'modal' ? 'text-[#FFD43B]' : 'text-[#008A2E]'}`}
                aria-hidden="true"
              />
            ) : (
              <ShieldCheck
                className={`w-4 h-4 shrink-0 ${mode === 'modal' ? 'text-[#FFD43B]' : 'text-[#008A2E]'}`}
                aria-hidden="true"
              />
            )}
            <h3 className="font-display font-bold text-sm sm:text-base">
              Android Adhan Permission Setup
            </h3>
            <span
              className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold font-mono-num ${
                allReady
                  ? 'bg-[#008A2E] text-white border border-white/25'
                  : mode === 'modal'
                  ? 'bg-[#FFD43B] text-[#003B24]'
                  : 'bg-[#FFF3CD] text-[#92400E] border border-[#FFD43B]'
              }`}
            >
              {isNativePluginReady
                ? `${readyCount}/3 Ready`
                : isAndroidNative
                ? 'APK Update Needed'
                : 'Android App Guide'}
            </span>
          </div>
          <p
            className={`text-xs leading-relaxed ${
              mode === 'modal' ? 'text-white/85' : 'text-[#003B24]/75'
            }`}
          >
            {allReady && isNativePluginReady
              ? 'সবগুলো পারমিশন চালু আছে। লক স্ক্রিন ও ব্যাকগ্রাউন্ডে স্বয়ংক্রিয়ভাবে আজান বাজবে এবং ফোন রিস্টার্টের পরও অ্যালার্ম রিসেট হবে।'
              : 'ফোন লক, ব্যাকগ্রাউন্ড বা অন্য অ্যাপ ব্যবহারের সময়ও ঠিক সময়ে স্বয়ংক্রিয় আজান শোনার জন্য নিচের ৩টি পারমিশন চালু করুন।'}
          </p>
        </div>

        {onClose ? (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close permission setup"
            className={`p-1.5 rounded-lg cursor-pointer shrink-0 ${
              mode === 'modal'
                ? 'text-white hover:bg-white/15'
                : 'text-[#003B24] hover:bg-white'
            }`}
          >
            <X className="w-4 h-4" />
          </button>
        ) : null}
      </div>

      {/* Body */}
      <div className={`p-4 sm:p-5 space-y-4 ${mode === 'modal' ? 'overflow-y-auto' : ''}`}>
        {/* Progress bar & Quick Action */}
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-[#003B24]">
              {isNativePluginReady
                ? `Permission Readiness: ${readyCount} of 3 granted`
                : isAndroidNative
                ? 'এই ইনস্টল করা APK-তে নতুন Adhan পারমিশন মডিউল পাওয়া যায়নি।'
                : 'Android অ্যাপের সেটিংস থেকে নিচের ৩টি অনুমতি দিন:'}
            </span>
            {nextSummary && isNativePluginReady ? (
              <span className="text-[11px] font-medium text-[#008A2E]">
                Next alarm: {nextSummary}
              </span>
            ) : null}
          </div>

          <div className="h-2 w-full rounded-full bg-[#003B24]/10 overflow-hidden">
            <div
              className={`h-full transition-all duration-300 ${
                allReady ? 'bg-[#008A2E]' : 'bg-[#FFD43B]'
              }`}
              style={{ width: `${Math.round((readyCount / 3) * 100)}%` }}
            />
          </div>

          {isAndroidNative && !pluginAvailable ? (
            <div className="rounded-xl bg-[#FFF8E1] border border-[#FFD43B] px-3.5 py-2.5 text-xs text-[#003B24] flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-[#B45309] shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                ব্যাকগ্রাউন্ড ও লক-স্ক্রিন আজান অ্যালার্ম চালু করতে GitHub Actions থেকে সর্বশেষ Android APK বিল্ড করে আপডেট ইনস্টল করুন।
              </span>
            </div>
          ) : null}

          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            {isNativePluginReady && firstMissing ? (
              <button
                type="button"
                onClick={firstMissing.onAction}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#008A2E] text-white text-xs font-bold hover:bg-[#003B24] cursor-pointer"
              >
                <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  Set Up Next: {firstMissing.titleEn} ({firstMissing.targetLabel})
                </span>
              </button>
            ) : null}

            <button
              type="button"
              onClick={onRefresh}
              disabled={checking}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#003B24]/20 bg-white text-xs font-semibold text-[#003B24] hover:bg-[#EAF7E8] cursor-pointer disabled:opacity-60"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 text-[#008A2E] ${checking ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>{checking ? 'Checking...' : 'Check Again'}</span>
            </button>

            {isNativePluginReady ? (
              <button
                type="button"
                onClick={onOpenAppDetailsSettings}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#003B24]/20 bg-white text-xs font-semibold text-[#003B24] hover:bg-[#EAF7E8] cursor-pointer"
              >
                <ExternalLink className="w-3.5 h-3.5 text-[#003B24]/70" aria-hidden="true" />
                <span>Open App Settings</span>
              </button>
            ) : null}
          </div>
        </div>

        {/* 3 Required Permission Cards */}
        <div className="space-y-2.5">
          {steps.map((step) => {
            const StepIcon = step.Icon;
            const statusText = step.granted
              ? 'Allowed'
              : isNativePluginReady
              ? 'Action Needed'
              : 'Check in Android';
            return (
              <div
                key={step.id}
                className={`rounded-xl border p-3.5 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                  step.granted
                    ? 'border-[#008A2E]/35'
                    : isNativePluginReady
                    ? 'border-[#FFD43B]'
                    : 'border-[#003B24]/15'
                }`}
              >
                <div className="flex items-start gap-3 min-w-0">
                  <span
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                      step.granted
                        ? 'bg-[#EAF7E8] text-[#008A2E]'
                        : 'bg-[#FFF8E1] text-[#B45309]'
                    }`}
                  >
                    <StepIcon className="w-4 h-4" aria-hidden="true" />
                  </span>
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-display font-bold text-xs sm:text-sm text-[#003B24]">
                        {step.number}. {step.titleEn} · {step.titleBn}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          step.granted
                            ? 'bg-[#EAF7E8] text-[#008A2E]'
                            : isNativePluginReady
                            ? 'bg-[#FFF3CD] text-[#92400E]'
                            : 'bg-gray-100 text-gray-600'
                        }`}
                      >
                        {step.granted ? (
                          <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                        ) : (
                          <AlertTriangle className="w-3 h-3" aria-hidden="true" />
                        )}
                        <span>{statusText}</span>
                      </span>
                    </div>
                    <p className="text-[11px] font-semibold text-[#008A2E]">
                      Required: {step.targetLabel}
                    </p>
                    <p className="text-[11px] text-[#003B24]/75 leading-relaxed">
                      {step.descriptionBn}
                    </p>
                    <p className="text-[10px] font-mono-num text-[#003B24]/55 break-words">
                      {step.androidPath}
                    </p>
                  </div>
                </div>

                <div className="shrink-0 sm:self-center">
                  <button
                    type="button"
                    onClick={step.onAction}
                    className={`w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer touch-manipulation ${
                      step.granted
                        ? 'bg-[#EAF7E8] text-[#003B24] border border-[#008A2E]/30 hover:bg-[#d5efd1]'
                        : 'bg-[#008A2E] text-white hover:bg-[#003B24]'
                    }`}
                  >
                    <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>{step.actionLabel}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Reliability & Force Stop Disclosure */}
        <div className="rounded-xl bg-white border border-[#003B24]/12 p-3.5 space-y-1.5 text-[11px] text-[#003B24]/80 leading-relaxed">
          <p className="font-bold text-[#003B24]">
            Important Reliability Notes · জরুরি তথ্য
          </p>
          <p>
            • <strong>Device Restart &amp; Background:</strong> ফোন রিস্টার্ট, সময়/টাইমজোন পরিবর্তন বা অ্যাপ আপডেটের পর GENIE BAZAR স্বয়ংক্রিয়ভাবে পরবর্তী পাঁচ ওয়াক্ত নামাজের অ্যালার্ম রিসেট করে নেয়। স্ক্রিন লক বা অন্য অ্যাপ ব্যবহারের সময়ও আজান বাজবে।
          </p>
          <p>
            • <strong>Force Stop &amp; Revoked Permissions:</strong> আপনি যদি Android সেটিংস থেকে অ্যাপটি <strong>Force Stop</strong> করেন বা উপরের কোনো পারমিশন বন্ধ/বাতিল করে দেন, তবে Android OS স্বয়ংক্রিয় আজান বাজানো আটকে দিতে পারে। তখন অ্যাপটি আবার খুলুন এবং পারমিশন চালু করে দিন।
          </p>
          <p>
            • <strong>Xiaomi / Redmi / Oppo / Vivo / Samsung:</strong> কিছু ফোনে অতিরিক্ত <em>Autostart / Background Activity</em> সেটিংস থাকে—প্রয়োজনে <strong>Open App Settings</strong> থেকে সেটিও অনুমতি দিন।
          </p>
        </div>
      </div>

      {mode === 'modal' && onClose ? (
        <div className="px-5 py-3.5 bg-[#EAF7E8]/60 border-t border-[#003B24]/12 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-[#008A2E] text-white text-xs font-bold hover:bg-[#003B24] cursor-pointer"
          >
            Done · সম্পন্ন
          </button>
        </div>
      ) : null}
    </div>
  );

  if (mode === 'modal') {
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Android Adhan Permission Setup"
        onClick={onClose}
        className="fixed inset-0 z-50 bg-[#003B24]/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
      >
        {content}
      </div>
    );
  }

  return content;
}
