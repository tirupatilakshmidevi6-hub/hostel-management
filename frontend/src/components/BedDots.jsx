// Beds as small dots: filled beds coloured, empty beds grey. e.g. ● ● ○ ○
import { useTranslation } from 'react-i18next';

export default function BedDots({ filled, capacity }) {
  const { t } = useTranslation();
  return (
    <span className="bed-dots" role="img" aria-label={t('rooms.card.bedsFilled', { filled, total: capacity })}>
      {Array.from({ length: capacity }, (_, i) => (
        <span key={i} className={`bed-dot ${i < filled ? 'filled' : ''}`} />
      ))}
    </span>
  );
}
