import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {
  Check,
  Folder,
  FolderKanban,
  Loader2,
  Mic,
  Send,
  Square,
  X,
} from 'lucide-react';
import {useVoiceInput} from '../hooks/useVoiceInput';
import {AppProject} from '../types';
import {
  AICreateStructureResponse,
  AIProjectDraftNode,
  createStructureWithAI,
} from '../utils/aiTasks';
import {flattenProjectNodes, PRIORITY_META} from '../utils/helpers';

interface AIAssistantSheetProps {
  isOpen: boolean;
  projects: AppProject[];
  onClose: () => void;
  onApplyStructure: (result: AICreateStructureResponse) => void;
}

function formatTimer(seconds: number): string {
  const mm = String(Math.floor(seconds / 60)).padStart(2, '0');
  const ss = String(seconds % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

export const AIAssistantSheet: React.FC<AIAssistantSheetProps> = ({
  isOpen,
  projects,
  onClose,
  onApplyStructure,
}) => {
  const [prompt, setPrompt] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<AICreateStructureResponse | null>(null);

  const allNodes = useMemo(() => flattenProjectNodes(projects), [projects]);

  const handleGenerate = useCallback(
    async (customText?: string) => {
      const text = (customText ?? prompt).trim();
      if (!text) {
        setError('Fale em áudio ou digite o projeto, subprojeto ou tarefa do app que deseja criar.');
        return;
      }

      setError('');
      setLoading(true);
      setResult(null);

      try {
        const response = await createStructureWithAI({
          prompt: text,
          existingProjects: allNodes.map((n) => ({
            id: n.project.id,
            trail: n.trailNames.join(' › '),
          })),
        });
        setResult(response);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : 'Não foi possível criar a estrutura com a IA.'
        );
      } finally {
        setLoading(false);
      }
    },
    [allNodes, prompt]
  );

  const {
    isRecording,
    isTranscribing,
    recordingSeconds,
    voiceError,
    clearVoiceError,
    toggleVoice,
    cancelVoice,
  } = useVoiceInput({
    onInterim: (interimText) => {
      setPrompt(interimText);
    },
    onTranscript: (transcript) => {
      setPrompt(transcript);
      void handleGenerate(transcript);
    },
  });

  useEffect(() => {
    if (!isOpen) {
      cancelVoice();
      return;
    }
    setError('');
    clearVoiceError();
  }, [isOpen, cancelVoice, clearVoiceError]);

  if (!isOpen) return null;

  const handleConfirm = () => {
    if (!result) return;
    onApplyStructure(result);
    setPrompt('');
    setResult(null);
    onClose();
  };

  const renderDraftNode = (node: AIProjectDraftNode, depth = 0) => (
    <div
      key={`${node.name}-${depth}`}
      className={`space-y-2.5 ${
        depth > 0
          ? 'mt-3 pt-3 border-t border-slate-200 dark:border-slate-800 pl-3 sm:pl-4'
          : ''
      }`}
    >
      <div>
        <div className="text-xs text-slate-500 dark:text-slate-400">
          {depth === 0 ? 'Projeto' : `Subprojeto nível ${depth}`}
          {node.platform ? ` · ${node.platform}` : ''}
        </div>
        <div className="text-sm font-bold text-slate-900 dark:text-white">
          {node.name}
        </div>
        <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
          {node.summaryGoal}
        </p>
      </div>

      {node.folders && node.folders.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
          <Folder className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
          <span>Pastas: {node.folders.join(' · ')}</span>
        </div>
      )}

      {node.goals && node.goals.length > 0 && (
        <div className="text-xs text-slate-600 dark:text-slate-300 space-y-1">
          <div className="font-semibold text-slate-800 dark:text-slate-200">
            Objetivos ({node.goals.length}):
          </div>
          <ul className="list-disc list-inside space-y-0.5">
            {node.goals.map((g, i) => (
              <li key={i}>{g}</li>
            ))}
          </ul>
        </div>
      )}

      {node.steps && node.steps.length > 0 && (
        <div className="space-y-1.5">
          <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
            Tarefas ({node.steps.length}):
          </div>
          <ul className="space-y-1.5">
            {node.steps.map((st, idx) => (
              <li
                key={idx}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 px-3 py-2 text-xs"
              >
                <div className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
                  <span className="font-mono tabular-nums">
                    {String(idx + 1).padStart(2, '0')}.
                  </span>
                  {st.folderName && (
                    <>
                      <span>{st.folderName}</span>
                      <span aria-hidden="true">·</span>
                    </>
                  )}
                  <span className={PRIORITY_META[st.priority].textClass}>
                    {PRIORITY_META[st.priority].shortLabel}
                  </span>
                </div>
                <div className="mt-0.5 font-medium text-slate-900 dark:text-white">
                  {st.title}
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      {node.subProjects && node.subProjects.length > 0 && (
        <div className="space-y-2">
          {node.subProjects.map((sub) => renderDraftNode(sub, depth + 1))}
        </div>
      )}
    </div>
  );

  const targetTrail =
    result?.action === 'add_to_project' && result.targetProjectId
      ? allNodes.find((n) => n.project.id === result.targetProjectId)?.trailNames.join(' › ')
      : null;

  const combinedError = voiceError || error;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end lg:items-center justify-center bg-black/50 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ai-assistant-title"
    >
      <div className="w-full lg:max-w-2xl max-h-[92vh] flex flex-col rounded-t-3xl lg:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        <div className="pt-3 pb-2.5 px-5 border-b border-slate-200 dark:border-slate-800 shrink-0">
          <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mb-3 lg:hidden" />
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                <FolderKanban className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h2
                  id="ai-assistant-title"
                  className="text-base sm:text-lg font-semibold text-slate-900 dark:text-white truncate"
                >
                  Kivin&apos; IA
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  Cria apenas projetos, subprojetos, pastas, objetivos e tarefas do app
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar assistente"
              className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-5">
          {/* Exemplos rápidos */}
          <div className="space-y-2">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Exemplos do que você pode pedir em áudio ou texto:
            </span>
            <div className="flex flex-wrap gap-2">
              {[
                'Cria um app de delivery com subprojeto de entregas, subprojeto de pagamentos e as tarefas principais',
                'Cria um app de finanças com pastas de telas e banco local, com metas e passos priorizados',
                projects[0]
                  ? `Dentro de ${projects[0].name} cria um subprojeto de notificações com 4 tarefas`
                  : 'Cria um app de agenda escolar para Android com passos organizados por pasta',
              ].map((example, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setPrompt(example)}
                  className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 px-3 py-2 text-xs text-slate-700 dark:text-slate-300 hover:border-blue-500 transition-colors"
                >
                  {example}
                </button>
              ))}
            </div>
          </div>

          {/* Entrada por áudio ou texto */}
          <div className="space-y-2.5">
            <label
              htmlFor="ai-command-input"
              className="block text-sm font-medium text-slate-800 dark:text-slate-200"
            >
              Fale em áudio ou digite o que criar no aplicativo
            </label>
            <textarea
              id="ai-command-input"
              rows={3}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Ex: Quero um aplicativo Android para controlar estoque de loja, com subprojeto de leitor de código de barras, subprojeto de vendas e todas as tarefas organizadas por pasta..."
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={loading || isTranscribing}
                onClick={toggleVoice}
                className={`min-h-[44px] inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap disabled:opacity-60 ${
                  isRecording
                    ? 'border-rose-500 bg-rose-600 text-white hover:bg-rose-700'
                    : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                {isTranscribing ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Transcrevendo áudio...</span>
                  </>
                ) : isRecording ? (
                  <>
                    <Square className="w-3.5 h-3.5 fill-current" />
                    <span className="font-mono tabular-nums">
                      Parar e enviar ({formatTimer(recordingSeconds)})
                    </span>
                  </>
                ) : (
                  <>
                    <Mic className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                    <span>Falar em áudio</span>
                  </>
                )}
              </button>

              <button
                type="button"
                disabled={loading || isRecording || isTranscribing}
                onClick={() => void handleGenerate()}
                className="min-h-[44px] ml-auto inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60 whitespace-nowrap"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Montando estrutura...</span>
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4" />
                    <span>Enviar para Kivin&apos; IA</span>
                  </>
                )}
              </button>
            </div>

            {isRecording && (
              <p className="text-xs text-rose-600 dark:text-rose-400 font-medium">
                Gravando sua fala... Ao terminar, toque em &ldquo;Parar e enviar&rdquo;.
              </p>
            )}
          </div>

          {combinedError && (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-4 py-3 text-sm text-rose-700 dark:text-rose-300"
            >
              {combinedError}
            </div>
          )}

          {/* Pré-visualização da estrutura gerada */}
          {result && (
            <div className="rounded-2xl border border-blue-200 dark:border-blue-900/70 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-4">
              <div className="space-y-1">
                <div className="text-xs font-semibold text-blue-700 dark:text-blue-400">
                  {targetTrail
                    ? `Será adicionado dentro de: ${targetTrail}`
                    : 'Novo projeto completo pronto para criar'}
                </div>
                {result.assistantNote && (
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    {result.assistantNote}
                  </p>
                )}
              </div>

              {renderDraftNode(result.project)}

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setResult(null)}
                  className="flex-1 min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  Ajustar pedido
                </button>
                <button
                  type="button"
                  onClick={handleConfirm}
                  className="flex-[2] min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold hover:opacity-90"
                >
                  <Check className="w-4 h-4" />
                  <span>Confirmar e criar no app</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
