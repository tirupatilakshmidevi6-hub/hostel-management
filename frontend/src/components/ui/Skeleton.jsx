// Grey shimmering placeholders shown while data loads.
import { useTranslation } from 'react-i18next';

export function Skeleton({ width = '100%', height = 14, radius, className = '' }) {
  return (
    <span
      className={`skeleton ${className}`}
      style={{ width, height, borderRadius: radius }}
      aria-hidden="true"
    />
  );
}

// A card-shaped placeholder
export function SkeletonCard({ lines = 3 }) {
  return (
    <div className="card skeleton-card" aria-hidden="true">
      <div className="row gap-12">
        <Skeleton width={40} height={40} radius="50%" />
        <div className="stack gap-8 grow">
          <Skeleton width="60%" height={14} />
          <Skeleton width="35%" height={12} />
        </div>
      </div>
      {Array.from({ length: lines }, (_, i) => (
        <Skeleton key={i} width={`${90 - i * 15}%`} height={12} />
      ))}
    </div>
  );
}

// A grid of card placeholders (same grid as the real cards)
export function SkeletonGrid({ count = 6, columns = 'cards-3', lines = 3 }) {
  const { t } = useTranslation();
  return (
    <div className={`grid ${columns}`} role="status" aria-label={t('common.loading')}>
      {Array.from({ length: count }, (_, i) => (
        <SkeletonCard key={i} lines={lines} />
      ))}
    </div>
  );
}

// Placeholder for a whole page while its code is loading (inside the app layout)
export function SkeletonPage() {
  const { t } = useTranslation();
  return (
    <div className="stack gap-16" role="status" aria-label={t('common.loading')}>
      <Skeleton width={200} height={24} />
      <SkeletonCard lines={2} />
      <SkeletonCard lines={3} />
    </div>
  );
}

// A row of stat card placeholders
export function SkeletonStats({ count = 4 }) {
  return (
    <div className="grid stats" aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <div className="card stat-card" key={i}>
          <Skeleton width={44} height={44} radius="12px" />
          <div className="stack gap-8 grow">
            <Skeleton width="55%" height={12} />
            <Skeleton width="40%" height={20} />
          </div>
        </div>
      ))}
    </div>
  );
}
