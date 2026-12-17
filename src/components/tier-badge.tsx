import clsx from 'clsx';

export function TierBadge({
  tier,
  className,
  label,
}: {
  tier?: string | null;
  className?: string;
  label?: boolean;
}) {
  void label;
  const key = String(tier || 'C').toUpperCase();
  const valid = ['S', 'A', 'B', 'C', 'D'].includes(key) ? key : 'C';
  return (
    <span className={clsx('tier-badge', `tier-${valid}`, className)} title={`官方阵容评级 ${valid}`}>
      {valid}
    </span>
  );
}
