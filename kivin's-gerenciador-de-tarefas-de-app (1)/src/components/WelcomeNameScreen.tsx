import React, {useState} from 'react';
import {ArrowRight, FolderKanban} from 'lucide-react';

interface WelcomeNameScreenProps {
  onSaveName: (name: string) => void;
}

export const WelcomeNameScreen: React.FC<WelcomeNameScreenProps> = ({
  onSaveName,
}) => {
  const [name, setName] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Digite seu nome para continuar.');
      return;
    }
    onSaveName(trimmed);
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex items-center justify-center px-4 py-8 pt-safe pb-safe">
      <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 sm:p-8 shadow-sm">
        <div className="w-12 h-12 rounded-2xl bg-blue-600 text-white flex items-center justify-center">
          <FolderKanban className="w-6 h-6" />
        </div>

        <div className="mt-5 space-y-2">
          <p className="text-xs font-medium uppercase tracking-wider text-blue-600 dark:text-blue-400">
            Acesso rápido · Sem login
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white text-balance">
            Kivin&apos;s Gerenciador de Tarefas de App
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
            Não precisa criar conta nem senha. Digite apenas seu nome para organizar seus aplicativos, metas e tarefas com a Kivin&apos; IA.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
          <div className="space-y-1.5">
            <label
              htmlFor="welcome-user-name"
              className="block text-sm font-medium text-slate-700 dark:text-slate-200"
            >
              Seu nome
            </label>
            <input
              id="welcome-user-name"
              type="text"
              autoFocus
              autoComplete="name"
              maxLength={60}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (error) setError('');
              }}
              placeholder="Ex.: Kivin"
              className="w-full min-h-[48px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-4 py-3 text-base text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
            {error && (
              <p role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400">
                {error}
              </p>
            )}
          </div>

          <button
            type="submit"
            className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-700 active:scale-[0.99] transition-all"
          >
            <span>Entrar no aplicativo</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>
      </div>
    </div>
  );
};
