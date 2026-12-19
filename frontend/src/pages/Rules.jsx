// Hostel rules: numbered cards with an edit / delete menu, add / edit in a modal.
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pencil, Plus, ScrollText, Trash2 } from 'lucide-react';
import api, { getErrorMessage } from '../api/axios';
import Alert from '../components/ui/Alert.jsx';
import Button from '../components/ui/Button.jsx';
import Card from '../components/ui/Card.jsx';
import CardMenu from '../components/ui/CardMenu.jsx';
import EmptyState from '../components/ui/EmptyState.jsx';
import Field from '../components/ui/Field.jsx';
import Modal from '../components/ui/Modal.jsx';
import PageHeader from '../components/ui/PageHeader.jsx';
import { SkeletonGrid } from '../components/ui/Skeleton.jsx';
import { useToast } from '../components/ui/Toast.jsx';

export default function Rules() {
  const { t } = useTranslation();
  const toast = useToast();
  const [rules, setRules] = useState(null);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(null); // null = closed, {} = new rule, rule = edit

  async function loadRules() {
    try {
      const res = await api.get('/rules');
      setRules(res.data);
      setError('');
    } catch (err) {
      setError(getErrorMessage(err));
    }
  }

  useEffect(() => {
    loadRules();
  }, []);

  async function handleDelete(rule) {
    if (!window.confirm(t('rules.deleteConfirm', { title: rule.title }))) return;
    try {
      await api.delete(`/rules/${rule.id}`);
      toast.success(t('rules.toast.deleted'));
      loadRules();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  }

  return (
    <div className="page">
      <PageHeader
        title={t('rules.title')}
        count={rules ? rules.length : undefined}
        actions={
          <Button icon={Plus} onClick={() => setEditing({})}>
            {t('rules.add')}
          </Button>
        }
      />

      <Alert>{error}</Alert>

      {!rules && !error && <SkeletonGrid count={4} columns="cards-1" lines={1} />}

      {rules && rules.length === 0 && (
        <EmptyState
          icon={ScrollText}
          title={t('rules.empty.title')}
          text={t('rules.empty.text')}
          action={
            <Button icon={Plus} onClick={() => setEditing({})}>
              {t('rules.add')}
            </Button>
          }
        />
      )}

      {rules && rules.length > 0 && (
        <div className="grid cards-1">
          {rules.map((rule, index) => (
            <Card className="rule-card" key={rule.id}>
              <span className="rule-number">{index + 1}</span>
              <div className="grow min-0">
                <h3 className="rule-title">{rule.title}</h3>
                {rule.description && <p className="muted rule-text">{rule.description}</p>}
              </div>
              <CardMenu
                label={t('rules.actionsFor', { number: index + 1 })}
                items={[
                  { label: t('common.edit'), icon: Pencil, onClick: () => setEditing(rule) },
                  { label: t('common.delete'), icon: Trash2, onClick: () => handleDelete(rule), danger: true },
                ]}
              />
            </Card>
          ))}
        </div>
      )}

      {editing && (
        <RuleModal
          rule={editing}
          onClose={() => setEditing(null)}
          onSaved={(text) => {
            setEditing(null);
            toast.success(text);
            loadRules();
          }}
        />
      )}
    </div>
  );
}

function RuleModal({ rule, onSaved, onClose }) {
  const { t } = useTranslation();
  const [form, setForm] = useState({ title: rule.title || '', description: rule.description || '' });
  const [titleError, setTitleError] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    if (!form.title.trim()) {
      setTitleError(t('errors.TITLE_REQUIRED'));
      return;
    }
    setTitleError('');
    setSaving(true);
    try {
      if (rule.id) await api.put(`/rules/${rule.id}`, form);
      else await api.post('/rules', form);
      onSaved(t(rule.id ? 'rules.toast.updated' : 'rules.toast.added'));
    } catch (err) {
      setError(getErrorMessage(err));
      setSaving(false);
    }
  }

  return (
    <Modal title={rule.id ? t('rules.editTitle') : t('rules.add')} onClose={onClose}>
      <form className="form" onSubmit={handleSubmit} noValidate>
        <Alert>{error}</Alert>
        <Field label={t('rules.ruleTitle')} required error={titleError}>
          <input
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
            maxLength={100}
            autoFocus
            aria-invalid={Boolean(titleError) || undefined}
          />
        </Field>
        <Field label={t('rules.description')}>
          <textarea rows={4} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
        </Field>
        <div className="form-actions">
          <Button variant="secondary" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" loading={saving}>
            {t('common.save')}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
