import { Lock, ShieldAlert } from 'lucide-react';

interface LockdownScreenProps {
  title: string;
  message: string;
  onRequestAdminUnlock: () => void;
}

export function LockdownScreen({
  title,
  message,
  onRequestAdminUnlock,
}: LockdownScreenProps) {
  return (
    <div
      role="main"
      aria-label="Site Maintenance Lockdown"
      className="lux-ambient-canvas min-h-screen w-full text-[#F4F4F6] flex flex-col items-center justify-center p-6"
    >
      <div className="lux-card w-full max-w-[460px] rounded-2xl p-7 flex flex-col items-center text-center gap-4">
        <div className="w-11 h-11 rounded-xl bg-black/40 border border-white/[0.08] flex items-center justify-center">
          <ShieldAlert className="w-5 h-5 lux-accent-text" />
        </div>

        <div className="flex flex-col gap-1.5">
          <h1 className="text-xl font-semibold tracking-tight text-[#F4F4F6]">
            {title}
          </h1>
          <p className="text-sm text-[#A1A1AA] leading-relaxed">
            {message}
          </p>
        </div>

        <div className="pt-2 w-full border-t border-white/[0.06] flex justify-center">
          <button
            type="button"
            onClick={onRequestAdminUnlock}
            className="lux-btn-ghost inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-medium cursor-pointer"
          >
            <Lock className="w-3.5 h-3.5" />
            <span>Operator Unlock</span>
          </button>
        </div>
      </div>
    </div>
  );
}
