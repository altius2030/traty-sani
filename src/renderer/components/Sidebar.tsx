import { useCallback, useRef, useState } from 'react';
import {
  ShoppingCart,
  Car,
  Star,
  Settings,
  Plus,
  Trash2,
  Pencil,
  X,
  Check,
  ArrowLeftRight,
  MinusCircle,
} from 'lucide-react';
import type { Category, RecurringItem, AccountBalance } from '../types';
import { RecurringBlock } from './Recurring';
import { formatMoney } from '../lib/format';
import { getCategoryIcon as getCategoryIconDef } from '../lib/icons';

interface SidebarProps {
  categories: Category[];
  selectedCategoryId: number | null;
  currentBalance: number;
  baseCheckpoint: { amount: number; date: string | null };
  onSelectCategory: (categoryId: number) => void;
  onAddExpense: (categoryId: number, subcategoryId?: number, subitemId?: number) => void;
  onOpenCategoryManager: () => void;
  /** Регулярные платежи, срок которых наступил */
  recurring: RecurringItem[];
  /** Сколько постоянных расходов выходит в месяц */
  recurringMonthly: number;
  onPayRecurring: (id: number) => void;
  onOpenRecurringManager: () => void;
  /** Счета с их остатками: сумма по всем и есть общий остаток */
  accounts: AccountBalance[];
  /** Выбранный счёт; null — показываем все */
  selectedAccountId: number | null;
  onSelectAccount: (id: number | null) => void;
  onAddAccount: (name: string) => Promise<void>;
  onRenameAccount: (id: number, name: string) => Promise<void>;
  onDeleteAccount: (id: number) => void;
  onOpenTransfer: () => void;
  /** Открыть окно списаний со счетов */
  onOpenWriteoffs: () => void;
}

const WIDTH_KEY = 'traty-sidebar-width';
const MIN_WIDTH = 200;
const MAX_WIDTH = 440;

function getCategoryIcon(name: string, iconKey?: string | null) {
  if (iconKey) {
    const def = getCategoryIconDef(iconKey);
    const I = def.Icon;
    return <I size={20} style={{ color: def.color }} />;
  }
  if (name === 'Закуп') return <ShoppingCart size={20} color="#ffffff" />;
  if (name === 'Такси') return <Car size={20} color="#ffffff" />;
  return <Star size={20} color="#ffffff" />;
}

function getCategoryClass(name: string, isCustom: number, iconKey?: string | null): string {
  // Свой значок — свой цвет фона, чтобы категории различались
  if (iconKey) return 'custom';
  if (isCustom === 1) return 'custom';
  if (name === 'Закуп') return 'zakup';
  if (name === 'Такси') return 'taxi';
  return 'custom';
}

export default function Sidebar({
  categories,
  selectedCategoryId,
  currentBalance,
  baseCheckpoint,
  onSelectCategory,
  onAddExpense,
  onOpenCategoryManager,
  recurring,
  recurringMonthly,
  onPayRecurring,
  onOpenRecurringManager,
  accounts,
  selectedAccountId,
  onSelectAccount,
  onAddAccount,
  onRenameAccount,
  onDeleteAccount,
  onOpenTransfer,
  onOpenWriteoffs,
}: SidebarProps) {
  const [newAccountOpen, setNewAccountOpen] = useState(false);
  const [newAccountName, setNewAccountName] = useState('');
  const [editingAccount, setEditingAccount] = useState<number | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  /**
   * Какие счета показывать в списке: null — все, иначе id одного счёта.
   * Это отдельно от выбранного счёта (selectedAccountId), который фильтрует
   * таблицу: здесь только внешний вид списка. Запоминается между запусками.
   */
  const ACCOUNT_VIEW_KEY = 'traty-sani:sidebar-account-view';
  const [accountView, setAccountView] = useState<number | null>(() => {
    const raw = localStorage.getItem(ACCOUNT_VIEW_KEY);
    if (!raw) return null;
    const n = Number(raw);
    return Number.isFinite(n) && n > 0 ? n : null;
  });
  /** Счёт, который сейчас показан в блоке остатка; null — все вместе */
  const viewedAccount = accountView === null ? null : accounts.find((a) => a.id === accountView) ?? null;
  const displayedBalance = viewedAccount ? viewedAccount.balance : currentBalance;
  const [width, setWidth] = useState<number>(() => {
    const saved = Number(localStorage.getItem(WIDTH_KEY));
    return Number.isFinite(saved) && saved >= MIN_WIDTH && saved <= MAX_WIDTH
      ? saved
      : 280;
  });

  const sidebarRef = useRef<HTMLElement>(null);

  // Перетаскивание правой границы панели
  const startResize = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startWidth = e.currentTarget.parentElement?.offsetWidth ?? 280;

    const onMove = (ev: MouseEvent) => {
      const next = Math.min(
        MAX_WIDTH,
        Math.max(MIN_WIDTH, startWidth + (ev.clientX - startX))
      );
      setWidth(next);
    };
    const onUp = () => {
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseup', onUp);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      setWidth((w) => {
        localStorage.setItem(WIDTH_KEY, String(Math.round(w)));
        return w;
      });
    };

    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onUp);
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
  }, []);

  // Двойной клик по границе возвращает ширину по умолчанию
  const resetWidth = () => {
    setWidth(280);
    localStorage.setItem(WIDTH_KEY, '280');
  };

  /**
   * Клик по плитке сразу открывает форму траты с этой категорией.
   *
   * Категория при этом остаётся выбранной — таблица справа фильтруется по
   * ней, так что после закрытия формы видно именно её траты. Подкатегорию и
   * статью пользователь выбирает в самой форме: там те же справочники.
   */
  const handleTileClick = (cat: Category) => {
    onSelectCategory(cat.id);
    onAddExpense(cat.id);
  };

  return (
    <aside className="sidebar" ref={sidebarRef} style={{ width }}>
      <div className="sidebar-resize-handle" onMouseDown={startResize} onDoubleClick={resetWidth}>
        <span className="sidebar-resize-grip" />
      </div>

      <div className="sidebar-section">
        <div className="sidebar-section-title">Категории</div>

        {/* Плитки — как на телефоне: значок сверху, подпись под ним */}
        <div className="tile-grid">
          {categories.map((cat) => {
            const catClass = getCategoryClass(cat.name, cat.is_custom, cat.icon);
            const iconColor = cat.icon ? getCategoryIconDef(cat.icon).color : null;

            return (
              <button
                key={cat.id}
                className={`tile ${selectedCategoryId === cat.id ? 'active' : ''}`}
                onClick={() => handleTileClick(cat)}
                title={`${cat.name} — добавить трату`}
              >
                <span
                  className={`tile-icon ${cat.icon ? '' : catClass}`}
                  style={
                    iconColor
                      ? {
                          background: `${iconColor}26`,
                          boxShadow: `inset 0 0 0 1px ${iconColor}55`,
                        }
                      : undefined
                  }
                >
                  {getCategoryIcon(cat.name, cat.icon)}
                </span>
                <span className="tile-name">{cat.name}</span>
              </button>
            );
          })}
        </div>

        <button className="add-btn" onClick={onOpenCategoryManager}>
          <Settings size={16} />
          Управление категориями
        </button>

        <RecurringBlock
          items={recurring}
          monthlyTotal={recurringMonthly}
          onPay={onPayRecurring}
          onOpenManager={onOpenRecurringManager}
        />
      </div>

      <div className="sidebar-section" style={{ marginTop: 'auto' }}>
        <div className="sidebar-section-title">Баланс</div>
        <div className="sidebar-balance">
          <div className="sidebar-balance-head">
            <div className="sidebar-balance-label">Текущий остаток</div>
            {/* Какой счёт показывать: все вместе или один. Заодно управляет
                списком счетов ниже — это один блок «слева снизу». */}
            {accounts.length > 1 && (
              <select
                className="account-view-select"
                value={accountView ?? ''}
                onChange={(e) => {
                  const v = e.target.value ? Number(e.target.value) : null;
                  setAccountView(v);
                  try {
                    localStorage.setItem(ACCOUNT_VIEW_KEY, v === null ? '' : String(v));
                  } catch {
                    /* ignore */
                  }
                }}
                aria-label="Какой счёт показывать"
                title="Какой счёт показывать в остатке и в списке"
              >
                <option value="">Все счета</option>
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            )}
          </div>
          <div
            className="sidebar-balance-value"
            style={{
              color: displayedBalance >= 0 ? 'var(--accent-primary)' : 'var(--accent-danger)',
            }}
          >
            {formatMoney(displayedBalance)}
          </div>
          <div className="sidebar-balance-hint">
            {viewedAccount ? (
              <>
                счёт «{viewedAccount.name}»
                {viewedAccount.baseDate && (
                  <>
                    <br />
                    отметка {formatMoney(viewedAccount.base)} от{' '}
                    {new Date(`${viewedAccount.baseDate}T00:00:00`).toLocaleDateString('ru-RU', {
                      day: '2-digit',
                      month: '2-digit',
                      year: '2-digit',
                    })}
                  </>
                )}
              </>
            ) : baseCheckpoint.date ? (
              <>
                по всем счетам · отметка {formatMoney(baseCheckpoint.amount)} от{' '}
                {new Date(`${baseCheckpoint.date}T00:00:00`).toLocaleDateString('ru-RU', {
                  day: '2-digit',
                  month: '2-digit',
                  year: '2-digit',
                })}
                <br />
                + все внесения и траты после неё
              </>
            ) : (
              <>по всем счетам · отметки не заданы — учитываются все операции</>
            )}
          </div>
        </div>

        {/* Счета. Их сумма и есть «текущий остаток» выше: карточки показывают,
            из чего он складывается, и позволяют уйти в один счёт. */}
        <div className="account-list">
          <div className="account-list-head">
            <span>Счета</span>
            <div className="account-list-actions">
              <button
                className="account-add-btn"
                onClick={() => setNewAccountOpen((v) => !v)}
                title="Добавить счёт"
                aria-label="Добавить счёт"
              >
                <Plus size={14} />
              </button>
              <button
                className="account-add-btn"
                onClick={onOpenTransfer}
                title="Перевод между счетами"
                aria-label="Перевод между счетами"
              >
                <ArrowLeftRight size={14} />
              </button>
              <button
                className="account-add-btn"
                onClick={onOpenWriteoffs}
                title="Списать деньги со счёта (не трата)"
                aria-label="Списать деньги со счёта"
              >
                <MinusCircle size={14} />
              </button>
            </div>
          </div>

          {newAccountOpen && (
            <form
              className="account-new"
              onSubmit={async (e) => {
                e.preventDefault();
                const name = newAccountName.trim();
                if (!name) return;
                try {
                  await onAddAccount(name);
                  setNewAccountName('');
                  setNewAccountOpen(false);
                } catch {
                  /* ошибку покажет тост в App.tsx */
                }
              }}
            >
              <input
                autoFocus
                value={newAccountName}
                placeholder="Название счёта…"
                maxLength={60}
                onChange={(e) => setNewAccountName(e.target.value)}
              />
              <button type="submit" className="btn btn-secondary" disabled={!newAccountName.trim()}>
                <Plus size={12} />
              </button>
              <button type="button" className="btn btn-ghost" onClick={() => setNewAccountOpen(false)}>
                <X size={13} />
              </button>
            </form>
          )}

          {accountView === null && (
            <button
              className={`account-row account-row-all ${selectedAccountId === null ? 'active' : ''}`}
              onClick={() => onSelectAccount(null)}
            >
              <span className="account-row-name">Все счета</span>
              <span className="account-row-sum">
                {formatMoney(accounts.reduce((s, a) => s + a.balance, 0))}
              </span>
            </button>
          )}

          {(accountView === null ? accounts : accounts.filter((a) => a.id === accountView)).map((a) => (
            <div key={a.id} className={`account-row ${selectedAccountId === a.id ? 'active' : ''}`}>
              <button
                className="account-row-main"
                onClick={() => onSelectAccount(selectedAccountId === a.id ? null : a.id)}
                title={`${a.name}: ${formatMoney(a.balance)}`}
              >
                <span
                  className="account-dot"
                  style={{ background: a.color || 'var(--accent-primary)' }}
                />
                <span className="account-row-name">{a.name}</span>
                {a.is_default === 1 && <span className="account-default-badge">осн.</span>}
              </button>
              <span
                className="account-row-sum"
                style={{ color: a.balance < 0 ? 'var(--accent-danger)' : undefined }}
              >
                {formatMoney(a.balance)}
              </span>
              {editingAccount === a.id ? (
                <form
                  className="account-rename"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const draft = renameDraft.trim();
                    if (!draft) return;
                    try {
                      await onRenameAccount(a.id, draft);
                      setEditingAccount(null);
                    } catch {
                      /* тост */
                    }
                  }}
                >
                  <input
                    className="rename-input"
                    style={{ fontSize: 12 }}
                    autoFocus
                    value={renameDraft}
                    onChange={(e) => setRenameDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') setEditingAccount(null);
                    }}
                  />
                  <button type="submit" className="action-btn" aria-label="Сохранить">
                    <Check size={12} color="var(--accent-success)" />
                  </button>
                  <button type="button" className="action-btn" onClick={() => setEditingAccount(null)} aria-label="Отмена">
                    <X size={12} />
                  </button>
                </form>
              ) : (
                <div className="account-row-actions">
                  <button
                    className="action-btn"
                    onClick={() => {
                      setRenameDraft(a.name);
                      setEditingAccount(a.id);
                    }}
                    title="Переименовать счёт"
                    aria-label={`Переименовать счёт ${a.name}`}
                  >
                    <Pencil size={12} />
                  </button>
                  {a.is_default !== 1 && (
                    <button
                      className="action-btn"
                      onClick={() => onDeleteAccount(a.id)}
                      title="Удалить счёт. Операции перейдут на основной."
                      aria-label={`Удалить счёт ${a.name}`}
                    >
                      <Trash2 size={12} />
                    </button>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </aside>
  );
}