// Simple white "Collected" card for one month (Dashboard, and a smaller one on Payments).
// collection = { generated, total_due, collected, balance, due_count, percent }
// When rent is not generated for the month: message + "Generate rent" button (if onGenerate).
import { useTranslation } from 'react-i18next';
import { Receipt } from 'lucide-react';
import { formatINR, formatMonth } from '../utils/format';

export default function CollectionCard({ collection, month, compact = false, onGenerate, generating = false }) {
  const { t } = useTranslation();
  const className = `collection-card ${compact ? 'compact' : ''}`;

  if (!collection.generated) {
    return (
      <section className={`${className} not-generated`} aria-label={t('collection.title')}>
        <div className="collection-label">{formatMonth(month)}</div>
        <div className="collection-empty-title">{t('collection.notGenerated', { month: formatMonth(month) })}</div>
        <p className="collection-empty-text">{t('collection.notGeneratedText')}</p>
        {onGenerate && (
          <button type="button" className="btn btn-primary" onClick={onGenerate} disabled={generating}>
            <Receipt size={18} aria-hidden="true" />
            <span>{t('common.actions.generateRent')}</span>
          </button>
        )}
      </section>
    );
  }

  const pct = Math.min(100, collection.percent);
  return (
    <section className={className} aria-label={t('collection.title')}>
      <div className="collection-top">
        <span className="collection-label">{t('collection.collected')}</span>
        <span className="collection-month">{formatMonth(month)}</span>
      </div>
      <div className="collection-amount">{formatINR(collection.collected)}</div>
      <div className="collection-of">{t('collection.ofDue', { amount: formatINR(collection.total_due) })}</div>
      <div
        className="collection-bar"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        aria-label={t('collection.pct', { pct })}
      >
        <span style={{ width: `${pct}%` }} />
      </div>
      <div className="collection-bottom">
        <span className="collection-pct">{t('collection.pct', { pct })}</span>
        <span className="collection-due">
          {collection.balance > 0
            ? t('collection.rentDue', { amount: formatINR(collection.balance), count: collection.due_count })
            : t('collection.allPaid')}
        </span>
      </div>
    </section>
  );
}
