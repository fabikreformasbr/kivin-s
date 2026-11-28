import React, {useMemo, useState} from 'react';
import {
  Bell,
  CalendarPlus,
  Edit3,
  Plus,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import {NotificationSupportState} from '../hooks/useDailyReminders';
import {AppProject, DailyReminder} from '../types';
import {
  createId,
  downloadReminderICS,
  flattenProjectNodes,
  formatReminderDays,
  WEEKDAYS_SHORT,
} from '../utils/helpers';

interface RemindersViewProps {
  reminders: DailyReminder[];
  projects: AppProject[];
  permission: NotificationSupportState;
  onRequestPermission: () => Promise<NotificationSupportState>;
  onTestNotification: (reminder?: DailyReminder) => Promise<void>;
  onSaveReminder: (reminder: DailyReminder) => void;
  onDeleteReminder: (id: string) => void;
  onToggleReminder: (id: string) => void;
}

export const RemindersView: React.FC<RemindersViewProps> = ({
  reminders,
  projects,
  permission,
  onRequestPermission,
  onTestNotification,
  onSaveReminder,
  onDeleteReminder,
  onToggleReminder,
}) => {
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editing, setEditing] = useState<DailyReminder | null>(null);

  const [title, setTitle] = useState('');
  const [time, setTime] = useState('09:00');
  const [days, setDays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [projectId, setProjectId] = useState<string | 'all'>('all');
  const [onlyHighPriority, setOnlyHighPriority] = useState(true);
  const [formError, setFormError] = useState('');

  const allNodes = useMemo(() => flattenProjectNodes(projects), [projects]);

  const openNew = () => {
    setEditing(null);
    setTitle('');
    setTime('09:00');
    setDays([1, 2, 3, 4, 5]);
    setProjectId('all');
    setOnlyHighPriority(true);
    setFormError('');
    setSheetOpen(true);
  };

  const openEdit = (rem: DailyReminder) => {
    setEditing(rem);
    setTitle(rem.title);
    setTime(rem.time);
    setDays(rem.days);
    setProjectId(rem.projectId);
    setOnlyHighPriority(rem.onlyHighPriority);
    setFormError('');
    setSheetOpen(true);
  };

  const toggleDay = (dayValue: number) => {
    setDays((prev) =>
      prev.includes(dayValue)
        ? prev.filter((d) => d !== dayValue)
        : [...prev, dayValue].sort((a, b) => a - b)
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setFormError('Dê um nome para o lembrete diário.');
      return;
    }
    if (days.length === 0) {
      setFormError('Selecione pelo menos um dia da semana.');
      return;
    }

    onSaveReminder({
      id: editing?.id ?? createId('rem'),
      title: title.trim(),
      time,
      days,
      projectId,
      onlyHighPriority,
      enabled: editing ? editing.enabled : true,
      lastTriggeredKey: editing?.lastTriggeredKey,
    });
    setSheetOpen(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
            Lembretes Diários
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Programe horários para revisar passos prioritários de projetos e subprojetos
          </p>
        </div>

        <button
          type="button"
          onClick={openNew}
          className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 active:scale-[0.99] transition-all whitespace-nowrap self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Novo lembrete</span>
        </button>
      </div>

      {/* Status de Notificações Android/Navegador */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/60 flex items-center justify-center text-blue-600 dark:text-blue-400 shrink-0">
            <Bell className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              {permission === 'granted'
                ? 'Notificações ativadas no dispositivo'
                : permission === 'denied'
                  ? 'Notificações bloqueadas nas permissões do navegador'
                  : permission === 'unsupported'
                    ? 'Alertas visuais dentro do aplicativo ativos'
                    : 'Ative os alertas para receber lembretes no Android'}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              {permission === 'denied'
                ? 'Para receber alertas nativos, libere as notificações nas configurações do site no Chrome do Android ou exporte para sua agenda.'
                : "Enquanto instalado no Android, o Kivin's App dispara alertas no horário marcado e permite exportar direto para a Agenda."}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {permission === 'default' && (
            <button
              type="button"
              onClick={() => void onRequestPermission()}
              className="min-h-[44px] rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 px-4 py-2 text-xs font-semibold hover:opacity-90 whitespace-nowrap"
            >
              Ativar notificações
            </button>
          )}
          <button
            type="button"
            onClick={() => void onTestNotification()}
            className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Testar agora</span>
          </button>
        </div>
      </section>

      {/* Lista de Lembretes */}
      {reminders.length === 0 ? (
        <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 text-center space-y-3">
          <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
            Nenhum lembrete diário configurado ainda.
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Crie um horário fixo para revisar as tarefas prioritárias dos seus projetos.
          </p>
        </section>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {reminders.map((rem) => {
            const linkedNode =
              rem.projectId === 'all'
                ? null
                : allNodes.find((n) => n.project.id === rem.projectId);

            return (
              <article
                key={rem.id}
                className={`rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 transition-opacity ${
                  rem.enabled ? 'opacity-100' : 'opacity-65'
                }`}
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                      {rem.time}
                    </div>
                    <h3 className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">
                      {rem.title}
                    </h3>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span>{formatReminderDays(rem.days)}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {linkedNode
                          ? linkedNode.trailNames.join(' › ')
                          : 'Todos os projetos'}
                      </span>
                      {rem.onlyHighPriority && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-rose-600 dark:text-rose-400 font-medium">
                            Somente alta prioridade
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Switch acessível >= 44px */}
                  <button
                    type="button"
                    role="switch"
                    aria-checked={rem.enabled}
                    aria-label={rem.enabled ? `Desativar ${rem.title}` : `Ativar ${rem.title}`}
                    onClick={() => onToggleReminder(rem.id)}
                    className="min-h-[44px] min-w-[52px] flex items-center justify-end shrink-0"
                  >
                    <span
                      className={`w-11 h-6 rounded-full p-0.5 transition-colors flex items-center ${
                        rem.enabled
                          ? 'bg-blue-600 justify-end'
                          : 'bg-slate-300 dark:bg-slate-700 justify-start'
                      }`}
                    >
                      <span className="w-5 h-5 rounded-full bg-white shadow-sm" />
                    </span>
                  </button>
                </div>

                <div className="mt-4 pt-3.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      downloadReminderICS(rem, linkedNode?.trailNames.join(' › '))
                    }
                    className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                  >
                    <CalendarPlus className="w-3.5 h-3.5" />
                    <span>Salvar na Agenda (.ics)</span>
                  </button>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEdit(rem)}
                      aria-label={`Editar ${rem.title}`}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteReminder(rem.id)}
                      aria-label={`Excluir ${rem.title}`}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-400 hover:text-rose-600 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Modal / Bottom Sheet de Lembrete */}
      {sheetOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="reminder-sheet-title"
        >
          <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-2xl">
            <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mb-4 sm:hidden" />
            <div className="flex items-center justify-between gap-4 mb-4">
              <h2
                id="reminder-sheet-title"
                className="text-lg font-semibold text-slate-900 dark:text-white"
              >
                {editing ? 'Editar Lembrete' : 'Novo Lembrete Diário'}
              </h2>
              <button
                type="button"
                onClick={() => setSheetOpen(false)}
                aria-label="Fechar"
                className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {formError && (
                <div className="rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300">
                  {formError}
                </div>
              )}

              <div>
                <label
                  htmlFor="rem-title"
                  className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1.5"
                >
                  Mensagem do lembrete
                </label>
                <input
                  id="rem-title"
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ex: Revisar passos prioritários de hoje"
                  className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="rem-time"
                    className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1.5"
                  >
                    Horário
                  </label>
                  <input
                    id="rem-time"
                    type="time"
                    value={time}
                    onChange={(e) => setTime(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2 text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>

                <div>
                  <label
                    htmlFor="rem-project"
                    className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1.5"
                  >
                    Projeto / Subprojeto
                  </label>
                  <select
                    id="rem-project"
                    value={projectId}
                    onChange={(e) => setProjectId(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                  >
                    <option value="all">Todos os projetos</option>
                    {allNodes.map((node) => (
                      <option key={node.project.id} value={node.project.id}>
                        {'— '.repeat(node.depth)}
                        {node.project.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <span className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-2">
                  Dias da semana
                </span>
                <div className="grid grid-cols-7 gap-1.5">
                  {WEEKDAYS_SHORT.map((day) => {
                    const active = days.includes(day.value);
                    return (
                      <button
                        key={day.value}
                        type="button"
                        onClick={() => toggleDay(day.value)}
                        aria-pressed={active}
                        aria-label={day.label}
                        className={`min-h-[44px] rounded-xl text-xs font-semibold transition-colors ${
                          active
                            ? 'bg-blue-600 text-white'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {day.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <label className="flex items-center gap-3 min-h-[44px] cursor-pointer">
                <input
                  type="checkbox"
                  checked={onlyHighPriority}
                  onChange={(e) => setOnlyHighPriority(e.target.checked)}
                  className="w-5 h-5 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
                />
                <span className="text-sm text-slate-700 dark:text-slate-300">
                  Destacar apenas tarefas de Alta Prioridade
                </span>
              </label>

              <div className="pt-2 pb-safe flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setSheetOpen(false)}
                  className="flex-1 min-h-[48px] rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-200"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="flex-[2] min-h-[48px] rounded-xl bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700"
                >
                  Salvar lembrete
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
