import React, {useEffect, useRef, useState} from 'react';
import {
  Download,
  Moon,
  RotateCcw,
  Smartphone,
  Sun,
  Trash2,
  Upload,
  User,
} from 'lucide-react';
import {usePWAInstall} from '../hooks/usePWAInstall';
import {isSupabaseConfigured} from '../lib/supabase';
import {AppProject, DailyReminder, ThemeMode} from '../types';
import {PWAInstallButton} from './PWAInstallButton';

interface SettingsViewProps {
  userName: string;
  onUpdateUserName: (name: string) => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  projects: AppProject[];
  reminders: DailyReminder[];
  onImportBackup: (projects: AppProject[], reminders: DailyReminder[]) => void;
  onResetDemo: () => void;
  onClearAll: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  userName,
  onUpdateUserName,
  theme,
  onToggleTheme,
  projects,
  reminders,
  onImportBackup,
  onResetDemo,
  onClearAll,
}) => {
  const {isInstalled} = usePWAInstall();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [nameDraft, setNameDraft] = useState(userName);
  const [feedback, setFeedback] = useState<string>('');
  const [confirmClear, setConfirmClear] = useState(false);

  useEffect(() => {
    setNameDraft(userName);
  }, [userName]);

  const handleSaveName = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = nameDraft.trim();
    if (!trimmed) {
      setFeedback('Digite um nome válido para salvar.');
      return;
    }
    onUpdateUserName(trimmed);
    setFeedback('Nome atualizado com sucesso.');
  };

  const handleExport = () => {
    const payload = {
      app: "Kivin's Gerenciador de Tarefas de App",
      exportedAt: new Date().toISOString(),
      projects,
      reminders,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kivins-app-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setFeedback('Backup exportado em JSON com sucesso.');
  };

  const handleFileImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (!Array.isArray(parsed.projects)) {
          setFeedback('Arquivo inválido: lista de projetos não encontrada.');
          return;
        }
        const importedReminders = Array.isArray(parsed.reminders) ? parsed.reminders : [];
        onImportBackup(parsed.projects, importedReminders);
        setFeedback(`Importado: ${parsed.projects.length} projeto(s) restaurado(s).`);
      } catch {
        setFeedback('Não foi possível ler o arquivo de backup.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
          Ajustes e Backup
        </h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Personalize a aparência, instale no Android e proteja seus roteiros de aplicativos
        </p>
      </div>

      {feedback && (
        <div
          role="status"
          className="rounded-xl border border-blue-200 dark:border-blue-900 bg-blue-50 dark:bg-blue-950/40 px-4 py-3 text-sm text-blue-800 dark:text-blue-200"
        >
          {feedback}
        </div>
      )}

      {/* Seu nome (sem login) */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/60 flex items-center justify-center text-blue-600 dark:text-blue-400 shrink-0">
            <User className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Seu nome
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Sem conta ou senha — seu nome fica salvo apenas neste aparelho.
            </p>
          </div>
        </div>

        <form onSubmit={handleSaveName} className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            maxLength={60}
            value={nameDraft}
            onChange={(e) => setNameDraft(e.target.value)}
            aria-label="Seu nome"
            placeholder="Digite seu nome"
            className="flex-1 min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
          <button
            type="submit"
            className="min-h-[44px] rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 whitespace-nowrap"
          >
            Salvar nome
          </button>
        </form>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Instalação Android / PWA */}
        <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/60 flex items-center justify-center text-blue-600 dark:text-blue-400 shrink-0">
              <Smartphone className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Aplicativo no Android
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                {isInstalled
                  ? "O Kivin's App está instalado e pronto para abrir e funcionar offline no aparelho."
                  : 'Instale na tela inicial do Android para abrir em tela cheia e usar tudo 100% offline.'}
              </p>
            </div>
          </div>

          {!isInstalled && <PWAInstallButton variant="full" />}
        </section>

        {/* Aparência */}
        <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 flex items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-700 dark:text-slate-200 shrink-0">
              {theme === 'dark' ? <Moon className="w-5 h-5" /> : <Sun className="w-5 h-5" />}
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Tema do aplicativo
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Atual: {theme === 'dark' ? 'Modo escuro' : 'Modo claro'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onToggleTheme}
            className="min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            Alternar tema
          </button>
        </section>
      </div>

      {/* Backup e Dados Locais */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Seus dados e sincronização
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {isSupabaseConfigured()
              ? 'Todos os projetos, tarefas, prioridades, lembretes e ajustes são salvos diretamente no Supabase. Exporte um backup em JSON quando quiser.'
              : 'Configure VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY para salvar e sincronizar projetos, tarefas e lembretes no Supabase.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleExport}
            className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 px-4 py-2 text-xs font-semibold hover:opacity-90 whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            <span>Exportar backup (.json)</span>
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept="application/json"
            onChange={handleFileImport}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <Upload className="w-4 h-4" />
            <span>Importar backup</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onResetDemo();
              setFeedback('Projetos de exemplo restaurados.');
            }}
            className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Restaurar exemplos</span>
          </button>

          {confirmClear ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onClearAll();
                  setConfirmClear(false);
                  setFeedback('Todos os projetos e lembretes foram apagados.');
                }}
                className="min-h-[44px] rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 whitespace-nowrap"
              >
                Confirmar limpeza
              </button>
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-300"
              >
                Cancelar
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-rose-200 dark:border-rose-900/60 px-4 py-2 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 whitespace-nowrap"
            >
              <Trash2 className="w-4 h-4" />
              <span>Limpar tudo</span>
            </button>
          )}
        </div>
      </section>
    </div>
  );
};
