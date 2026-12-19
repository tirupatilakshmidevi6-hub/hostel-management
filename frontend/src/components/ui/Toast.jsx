// Toast notifications. Top right on desktop, bottom on mobile.
// Usage: const toast = useToast(); toast.success('Saved'); toast.error('Failed');
import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CircleAlert, CircleCheck, X } from 'lucide-react';

const ToastContext = createContext(null);

export function ToastProvider({ children }) {
  const { t: translate } = useTranslation();
  const [toasts, setToasts] = useState([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id) => {
    setToasts((list) => list.filter((t) => t.id !== id));
  }, []);

  const show = useCallback(
    (type, text) => {
      const id = nextId.current++;
      setToasts((list) => [...list.slice(-2), { id, type, text }]);
      setTimeout(() => dismiss(id), type === 'error' ? 5000 : 3500);
    },
    [dismiss]
  );

  const api = useMemo(
    () => ({
      success: (text) => show('success', text),
      error: (text) => show('error', text),
    }),
    [show]
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast toast-${t.type}`}>
            {t.type === 'success' ? <CircleCheck size={20} /> : <CircleAlert size={20} />}
            <span>{t.text}</span>
            <button type="button" onClick={() => dismiss(t.id)} aria-label={translate('common.dismiss')}>
              <X size={16} />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}
