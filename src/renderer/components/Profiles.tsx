import { useState } from 'react';
import { X, Plus, Trash2, Pencil, Check, Users, ArrowRightLeft } from 'lucide-react';

export interface ProfileInfo {
  id: string;
  name: string;
  file: string;
  size: number;
}

export interface ProfilesModalProps {
  profiles: ProfileInfo[];
  activeId: string;
  onClose: () => void;
  onCreate: (name: string) => Promise<void>;
  onRename: (id: string, name: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onSwitch: (id: string) => Promise<void>;
}

function formatSize(bytes: number): string {
  if (!bytes) return 'пустая';
  if (bytes < 1024) return `${bytes} Б`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} КБ`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} МБ`;
}

/**
 * Аккаунты: у каждого своя база данных.
 *
 * Нужно, когда учёт ведётся для разных дел — «закупы», «личные», «партнёр» —
 * и смешивать их в одной базе нельзя. Переключение закрывает текущую базу и
 * открывает выбранную, поэтому после него интерфейс перезагружается.
 */
export function ProfilesModal({
  profiles,
  activeId,
  onClose,
  onCreate,
  onRename,
  onDelete,
  onSwitch,
}: ProfilesModalProps) {
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  /** Аккаунт, удаление которого ждёт подтверждения */
  const [confirmingId, setConfirmingId] = useState<string | null>(null);

  const submitCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = newName.trim();
    if (!name) return;
    setBusy(true);
    setError('');
    try {
      await onCreate(name);
      setNewName('');
      setCreating(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось создать аккаунт');
    } finally {
      setBusy(false);
    }
  };

  const submitRename = async (id: string) => {
    const name = renameDraft.trim();
    if (!name) return;
    setBusy(true);
    setError('');
    try {
      await onRename(id, name);
      setEditingId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось переименовать');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (p: ProfileInfo) => {
    if (p.id === activeId) {
      setError('Нельзя удалить активный аккаунт: сначала переключитесь на другой.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await onDelete(p.id);
      setConfirmingId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось удалить аккаунт');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal report-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2 className="modal-title">Аккаунты</h2>
          <button className="modal-close" onClick={onClose} aria-label="Закрыть">
            <X size={20} />
          </button>
        </div>

        <div className="field-hint" style={{ marginBottom: 12 }}>
          У каждого аккаунта <strong>своя база данных</strong>: счета, категории,
          траты и отчёты у них не смешиваются. Переключение закрывает текущую
          базу и открывает выбранную.
        </div>

        <div className="recurring-list">
          {profiles.map((p) => {
            const active = p.id === activeId;
            return (
              <div key={p.id} className={`recurring-row profile-row ${active ? 'active' : ''}`}>
                <div className="recurring-row-icon" style={{ background: 'rgba(139,92,246,0.13)', color: 'var(--accent-purple)' }}>
                  <Users size={15} />
                </div>
                <div className="recurring-row-main">
                  {editingId === p.id ? (
                    <form
                      className="inline-create"
                      onSubmit={(e) => {
                        e.preventDefault();
                        submitRename(p.id);
                      }}
                    >
                      <input
                        autoFocus
                        value={renameDraft}
                        onChange={(e) => setRenameDraft(e.target.value)}
                        maxLength={60}
                      />
                      <button type="submit" className="btn btn-secondary" disabled={busy}>
                        <Check size={12} />
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost"
                        onClick={() => setEditingId(null)}
                      >
                        <X size={12} />
                      </button>
                    </form>
                  ) : (
                    <>
                      <div className="recurring-row-title">
                        {p.name}
                        {active && <span className="profile-active-badge">текущий</span>}
                      </div>
                      <div className="recurring-row-meta">
                        {formatSize(p.size)} · {p.file}
                      </div>
                    </>
                  )}
                </div>
                <div className="recurring-row-actions">
                  {!active && (
                    <button
                      className="action-btn"
                      onClick={() => {
                        setError('');
                        void onSwitch(p.id);
                      }}
                      title="Переключиться на этот аккаунт"
                      aria-label={`Переключиться на ${p.name}`}
                    >
                      <ArrowRightLeft size={15} />
                    </button>
                  )}
                  <button
                    className="action-btn"
                    onClick={() => {
                      setRenameDraft(p.name);
                      setEditingId(p.id);
                    }}
                    title="Переименовать"
                    aria-label={`Переименовать ${p.name}`}
                  >
                    <Pencil size={14} />
                  </button>
                  {confirmingId === p.id ? (
                    <span className="profile-confirm">
                      <button
                        className="btn btn-secondary"
                        disabled={busy}
                        onClick={() => handleDelete(p)}
                      >
                        Удалить
                      </button>
                      <button
                        className="btn btn-ghost"
                        disabled={busy}
                        onClick={() => setConfirmingId(null)}
                      >
                        Отмена
                      </button>
                    </span>
                  ) : (
                    <button
                      className="action-btn"
                      onClick={() => {
                        setError('');
                        setConfirmingId(p.id);
                      }}
                      title="Удалить аккаунт вместе с базой"
                      aria-label={`Удалить ${p.name}`}
                    >
                      <Trash2 size={15} />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {error && <div className="form-error" style={{ marginTop: 8 }}>{error}</div>}

        {creating ? (
          <form className="li-form" onSubmit={submitCreate}>
            <div className="breakdown-title">Новый аккаунт</div>
            <div className="form-group">
              <label className="form-label">Название</label>
              <input
                autoFocus
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Например: Закупы"
                maxLength={60}
              />
            </div>
            <div className="recurring-form-actions">
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => {
                  setCreating(false);
                  setError('');
                }}
              >
                Отмена
              </button>
              <button type="submit" className="btn btn-primary" disabled={busy || !newName.trim()}>
                <Plus size={16} />
                Создать
              </button>
            </div>
          </form>
        ) : (
          <button className="recurring-add-trigger" onClick={() => setCreating(true)}>
            <Plus size={16} />
            Новый аккаунт
          </button>
        )}

        <div className="modal-footer">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Закрыть
          </button>
        </div>
      </div>
    </div>
  );
}
