// One receipt, like a printed receipt book page: /receipts/:id
// (superadmin: /admin/hostels/:hostelId/receipts/:id).
// Buttons: Share (PDF file, e.g. WhatsApp), Download PDF, Print. Three-dot menu: Cancel receipt.
// A cancelled receipt shows a big "CANCELLED" watermark and the reason.
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, Ban, Download, Printer, Share2 } from 'lucide-react';
import api, { getErrorMessage } from '../api/axios';
import { useHostel } from '../context/HostelContext.jsx';
import CancelReceiptModal from '../components/CancelReceiptModal.jsx';
import Alert from '../components/ui/Alert.jsx';
import Badge from '../components/ui/Badge.jsx';
import Button from '../components/ui/Button.jsx';
import CardMenu from '../components/ui/CardMenu.jsx';
import { Skeleton } from '../components/ui/Skeleton.jsx';
import { useToast } from '../components/ui/Toast.jsx';
import { amountInWords } from '../utils/amountInWords';
import { downloadBlob, elementToPdfBlob, sharePdf } from '../utils/receiptPdf';
import { formatDate, formatINR, formatMonth } from '../utils/format';

export default function Receipt() {
  const { t, i18n } = useTranslation();
  const { id } = useParams();
  const { path } = useHostel();
  const navigate = useNavigate();
  const toast = useToast();
  const paperRef = useRef(null);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(''); // 'share' | 'download'
  const [cancelling, setCancelling] = useState(false);

  async function load() {
    try {
      const res = await api.get(`/receipts/${id}`);
      setData(res.data);
      setError('');
    } catch (err) {
      setError(getErrorMessage(err));
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const backLink = (
    <Link
      className="back-link"
      to={path(data ? `/payments?month=${data.payment.month}&status=all` : '/payments')}
      onClick={(e) => {
        // Go back to where the user came from when possible (dashboard, resident, ...)
        if (window.history.state?.idx > 0) {
          e.preventDefault();
          navigate(-1);
        }
      }}
    >
      <ArrowLeft size={18} /> {t('sidebar.payments')}
    </Link>
  );

  if (error) {
    return (
      <div className="page">
        {backLink}
        <Alert>{error}</Alert>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="page" role="status" aria-label={t('common.loading')}>
        {backLink}
        <div className="receipt-paper stack gap-12">
          <Skeleton width="60%" height={22} />
          <Skeleton width="40%" height={14} />
          <Skeleton height={120} />
        </div>
      </div>
    );
  }

  const { receipt, hostel, resident, payment } = data;
  const cancelled = receipt.status === 'cancelled';
  const fileName = `Receipt-${receipt.receipt_no}.pdf`;

  async function makePdf() {
    return elementToPdfBlob(paperRef.current);
  }

  async function handleShare() {
    setBusy('share');
    try {
      const result = await sharePdf(await makePdf(), fileName, t('receipt.shareTitle', { number: receipt.receipt_no }));
      if (result === 'downloaded') toast.success(t('receipt.downloaded'));
    } catch {
      toast.error(t('receipt.pdfFailed'));
    } finally {
      setBusy('');
    }
  }

  async function handleDownload() {
    setBusy('download');
    try {
      downloadBlob(await makePdf(), fileName);
      toast.success(t('receipt.downloaded'));
    } catch {
      toast.error(t('receipt.pdfFailed'));
    } finally {
      setBusy('');
    }
  }

  const hostelLine = [hostel.address, hostel.city].filter(Boolean).join(', ');
  const summary = [
    [t('receipt.monthDue'), formatINR(payment.amount_due)],
    [t('receipt.paidTillNow'), formatINR(payment.paid_till_now)],
    [t('receipt.balance'), formatINR(payment.balance)],
  ];

  return (
    <div className="page receipt-page">
      {backLink}

      <div className="receipt-actions">
        <Button icon={Share2} loading={busy === 'share'} disabled={Boolean(busy)} onClick={handleShare}>
          {t('receipt.share')}
        </Button>
        <Button variant="secondary" icon={Download} loading={busy === 'download'} disabled={Boolean(busy)} onClick={handleDownload}>
          {t('receipt.download')}
        </Button>
        <Button variant="secondary" icon={Printer} onClick={() => window.print()}>
          {t('receipt.print')}
        </Button>
        {!cancelled && (
          <CardMenu
            label={t('receipts.actionsFor', { number: receipt.receipt_no })}
            items={[{ label: t('receipts.cancel.action'), icon: Ban, danger: true, onClick: () => setCancelling(true) }]}
          />
        )}
      </div>

      {cancelled && (
        <Alert type="warning">
          {t('receipt.cancelledBecause', { reason: receipt.cancel_reason || '-' })}
        </Alert>
      )}

      <div className="receipt-wrap">
        <article className={`receipt-paper ${cancelled ? 'is-cancelled' : ''}`} ref={paperRef} lang={i18n.language}>
          {cancelled && (
            <div className="receipt-watermark" aria-hidden="true">
              {t('receipt.cancelledMark')}
            </div>
          )}

          <header className="receipt-head">
            <div className="receipt-hostel">{hostel.name}</div>
            {hostelLine && <div className="receipt-hostel-line">{hostelLine}</div>}
            {hostel.phone && <div className="receipt-hostel-line">{t('receipt.phone', { phone: hostel.phone })}</div>}
          </header>

          <div className="receipt-title">{t('receipt.title')}</div>

          <div className="receipt-meta">
            <div>
              <span>{t('receipt.no')}</span>
              <strong>{receipt.receipt_no}</strong>
            </div>
            <div>
              <span>{t('receipt.date')}</span>
              <strong>{formatDate(receipt.paid_date)}</strong>
            </div>
          </div>

          <dl className="receipt-lines">
            <div>
              <dt>{t('receipt.receivedFrom')}</dt>
              <dd>
                <strong>{resident.name}</strong>
                <span>
                  {[resident.phone, resident.room_no ? t('common.roomNo', { room: resident.room_no }) : null]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
              </dd>
            </div>
            <div>
              <dt>{t('receipt.for')}</dt>
              <dd>{t('receipt.rentFor', { month: formatMonth(payment.month) })}</dd>
            </div>
            <div>
              <dt>{t('receipt.mode')}</dt>
              <dd>
                {t(`common.modes.${receipt.mode}`)}
                {receipt.reference && <span>{t('receipt.reference', { reference: receipt.reference })}</span>}
              </dd>
            </div>
            {receipt.note && (
              <div>
                <dt>{t('payments.record.note')}</dt>
                <dd>{receipt.note}</dd>
              </div>
            )}
          </dl>

          <div className="receipt-amount">
            <div className="receipt-amount-row">
              <span>{t('receipt.amount')}</span>
              <strong>{formatINR(receipt.amount)}</strong>
            </div>
            <div className="receipt-words">{amountInWords(receipt.amount, i18n.language)}</div>
          </div>

          <div className="receipt-summary">
            {summary.map(([label, value]) => (
              <div key={label}>
                <span>{label}</span>
                <strong>{value}</strong>
              </div>
            ))}
          </div>

          {cancelled && (
            <div className="receipt-cancel-note">
              <Badge tone="neutral">{t('receipts.cancelled')}</Badge>
              <span>{receipt.cancel_reason}</span>
            </div>
          )}

          <footer className="receipt-footer">{t('receipt.footer')}</footer>
        </article>
      </div>

      {cancelling && (
        <CancelReceiptModal
          receipt={receipt}
          onClose={() => setCancelling(false)}
          onDone={(text) => {
            setCancelling(false);
            toast.success(text);
            load();
          }}
        />
      )}
    </div>
  );
}
