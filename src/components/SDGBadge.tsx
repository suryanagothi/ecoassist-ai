import type { SDGCode } from '../types';
import { SDG_META } from '../lib/constants';

interface SDGBadgeProps {
  code: SDGCode;
  compact?: boolean;
}

export function SDGBadge({ code, compact = false }: SDGBadgeProps) {
  const meta = SDG_META[code];
  if (!meta) return null;

  return (
    <span
      title={meta.fullTitle}
      aria-label={meta.fullTitle}
      className="inline-flex items-center gap-1 rounded-full font-medium transition-colors"
      style={{
        backgroundColor: meta.lightBg,
        color: '#1B3227',
        border: `1px solid ${meta.color}40`,
        padding: compact ? '1px 7px' : '2px 9px',
        fontSize: compact ? '11px' : '12px',
      }}
    >
      <span
        className="inline-block h-2 w-2 rounded-full shrink-0"
        style={{ backgroundColor: meta.color }}
        aria-hidden="true"
      />
      <span className="font-mono-num font-semibold" style={{ color: meta.color }}>
        SDG {meta.code}
      </span>
      {!compact && <span className="text-[#374D42]">{meta.shortTitle}</span>}
    </span>
  );
}
