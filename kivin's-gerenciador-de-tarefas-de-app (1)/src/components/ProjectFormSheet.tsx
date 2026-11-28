import React, {useEffect, useState} from 'react';
import {
  ArrowDown,
  ArrowUp,
  Folder,
  ListPlus,
  Loader2,
  Plus,
  Target,
  Trash2,
  X,
} from 'lucide-react';
import {STARTER_TEMPLATES} from '../data/starterData';
import {
  AppPlatform,
  AppProject,
  Priority,
  ProjectFolder,
  ProjectGoal,
  ProjectStep,
} from '../types';
import {generateAITasks} from '../utils/aiTasks';
import {
  computeStatusFromProject,
  createId,
  PRIORITY_META,
} from '../utils/helpers';

interface ProjectFormSheetProps {
  isOpen: boolean;
  initialProject?: AppProject | null;
  parentTrailNames?: string[];
  onClose: () => void;
  onSave: (project: AppProject) => void;
}

const PLATFORMS: AppPlatform[] = [
  'Android Nativo',
  'Android + PWA',
  'Multiplataforma',
  'Web App',
];

const ACCENT_OPTIONS: Array<{value: AppProject['accentColor']; label: string; dot: string}> = [
  {value: 'blue', label: 'Azul', dot: 'bg-blue-600'},
  {value: 'emerald', label: 'Verde', dot: 'bg-emerald-600'},
  {value: 'amber', label: 'Âmbar', dot: 'bg-amber-600'},
  {value: 'violet', label: 'Índigo', dot: 'bg-indigo-600'},
];

export const ProjectFormSheet: React.FC<ProjectFormSheetProps> = ({
  isOpen,
  initialProject,
  parentTrailNames = [],
  onClose,
  onSave,
}) => {
  const [name, setName] = useState('');
  const [summaryGoal, setSummaryGoal] = useState('');
  const [platform, setPlatform] = useState<AppPlatform>('Android Nativo');
  const [targetDate, setTargetDate] = useState('');
  const [accentColor, setAccentColor] = useState<AppProject['accentColor']>('blue');
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>('android-completo');

  const [goals, setGoals] = useState<ProjectGoal[]>([]);
  const [newGoalTitle, setNewGoalTitle] = useState('');

  const [folders, setFolders] = useState<ProjectFolder[]>([]);
  const [newFolderName, setNewFolderName] = useState('');

  const [steps, setSteps] = useState<ProjectStep[]>([]);
  const [newStepTitle, setNewStepTitle] = useState('');
  const [newStepNotes, setNewStepNotes] = useState('');
  const [newStepPriority, setNewStepPriority] = useState<Priority>('alta');
  const [newStepFolderId, setNewStepFolderId] = useState<string>('');

  const [error, setError] = useState('');
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');

  const isSubProject = !initialProject && parentTrailNames.length > 0;

  useEffect(() => {
    if (!isOpen) return;
    setError('');
    if (initialProject) {
      setName(initialProject.name);
      setSummaryGoal(initialProject.summaryGoal);
      setPlatform(initialProject.platform);
      setTargetDate(initialProject.targetDate ?? '');
      setAccentColor(initialProject.accentColor);
      setGoals(initialProject.goals);
      setFolders(initialProject.folders ?? []);
      setSteps([...initialProject.steps].sort((a, b) => a.order - b.order));
      setNewStepFolderId('');
    } else {
      setName('');
      setSummaryGoal('');
      setPlatform('Android Nativo');
      setTargetDate('');
      setAccentColor('blue');
      const tpl = isSubProject ? STARTER_TEMPLATES[1] : STARTER_TEMPLATES[0];
      setSelectedTemplateId(tpl.id);
      const createdFolders: ProjectFolder[] = tpl.defaultFolders.map((fname) => ({
        id: createId('fold'),
        name: fname,
      }));
      setFolders(createdFolders);
      setGoals(
        tpl.defaultGoals.map((title) => ({
          id: createId('goal'),
          title,
          completed: false,
        }))
      );
      setSteps(
        tpl.defaultSteps.map((st, idx) => ({
          id: createId('step'),
          title: st.title,
          notes: st.notes,
          priority: st.priority,
          completed: false,
          todayFocus: idx === 0,
          order: idx,
          folderId:
            st.folderIndex !== undefined ? createdFolders[st.folderIndex]?.id : undefined,
        }))
      );
      setNewStepFolderId(createdFolders[0]?.id ?? '');
    }
    setNewGoalTitle('');
    setNewFolderName('');
    setNewStepTitle('');
    setNewStepNotes('');
    setNewStepPriority('alta');
    setAiPrompt('');
    setAiError('');
    setAiLoading(false);
  }, [isOpen, initialProject, isSubProject]);

  if (!isOpen) return null;

  const applyTemplate = (templateId: string) => {
    setSelectedTemplateId(templateId);
    const tpl = STARTER_TEMPLATES.find((t) => t.id === templateId);
    if (!tpl) return;
    const createdFolders: ProjectFolder[] = tpl.defaultFolders.map((fname) => ({
      id: createId('fold'),
      name: fname,
    }));
    setFolders(createdFolders);
    setGoals(
      tpl.defaultGoals.map((title) => ({
        id: createId('goal'),
        title,
        completed: false,
      }))
    );
    setSteps(
      tpl.defaultSteps.map((st, idx) => ({
        id: createId('step'),
        title: st.title,
        notes: st.notes,
        priority: st.priority,
        completed: false,
        todayFocus: idx === 0,
        order: idx,
        folderId:
          st.folderIndex !== undefined ? createdFolders[st.folderIndex]?.id : undefined,
      }))
    );
    setNewStepFolderId(createdFolders[0]?.id ?? '');
  };

  const handleGenerateWithAI = async () => {
    setAiError('');
    if (!name.trim() && !summaryGoal.trim() && !aiPrompt.trim()) {
      setAiError('Preencha o nome, o objetivo ou descreva abaixo o que a IA deve planejar.');
      return;
    }
    setAiLoading(true);
    try {
      const result = await generateAITasks({
        projectName: name.trim(),
        summaryGoal: summaryGoal.trim(),
        platform,
        userPrompt: aiPrompt.trim(),
        includeGoalsAndFolders: true,
      });

      const createdFolders: ProjectFolder[] = [];
      const folderMap = new Map<string, string>();
      const allFolderNames = new Set<string>(result.folders);
      result.steps.forEach((s) => {
        if (s.folderName) allFolderNames.add(s.folderName);
      });

      allFolderNames.forEach((fname) => {
        const clean = fname.trim();
        if (!clean) return;
        const id = createId('fold');
        createdFolders.push({id, name: clean});
        folderMap.set(clean.toLowerCase(), id);
      });

      if (createdFolders.length > 0) {
        setFolders(createdFolders);
        setNewStepFolderId(createdFolders[0].id);
      }

      if (result.goals.length > 0) {
        setGoals(
          result.goals.map((title) => ({
            id: createId('goal'),
            title,
            completed: false,
          }))
        );
      }

      if (result.steps.length > 0) {
        setSteps(
          result.steps.map((st, idx) => ({
            id: createId('step'),
            title: st.title,
            notes: st.notes || undefined,
            priority: st.priority,
            completed: false,
            todayFocus: st.todayFocus,
            order: idx,
            folderId: st.folderName
              ? folderMap.get(st.folderName.toLowerCase())
              : undefined,
          }))
        );
      }
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Erro ao gerar tarefas com IA.');
    } finally {
      setAiLoading(false);
    }
  };

  const handleAddGoal = () => {
    const trimmed = newGoalTitle.trim();
    if (!trimmed) return;
    setGoals((prev) => [...prev, {id: createId('goal'), title: trimmed, completed: false}]);
    setNewGoalTitle('');
  };

  const handleRemoveGoal = (goalId: string) => {
    setGoals((prev) => prev.filter((g) => g.id !== goalId));
  };

  const handleAddFolder = () => {
    const trimmed = newFolderName.trim();
    if (!trimmed) return;
    const created = {id: createId('fold'), name: trimmed};
    setFolders((prev) => [...prev, created]);
    if (!newStepFolderId) setNewStepFolderId(created.id);
    setNewFolderName('');
  };

  const handleRemoveFolder = (folderId: string) => {
    setFolders((prev) => prev.filter((f) => f.id !== folderId));
    setSteps((prev) =>
      prev.map((s) => (s.folderId === folderId ? {...s, folderId: undefined} : s))
    );
    if (newStepFolderId === folderId) setNewStepFolderId('');
  };

  const handleAddStep = () => {
    const trimmed = newStepTitle.trim();
    if (!trimmed) return;
    setSteps((prev) => [
      ...prev,
      {
        id: createId('step'),
        title: trimmed,
        notes: newStepNotes.trim() || undefined,
        priority: newStepPriority,
        completed: false,
        todayFocus: newStepPriority === 'alta',
        order: prev.length,
        folderId: newStepFolderId || undefined,
      },
    ]);
    setNewStepTitle('');
    setNewStepNotes('');
  };

  const handleMoveStep = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= steps.length) return;
    const copy = [...steps];
    const [moved] = copy.splice(index, 1);
    copy.splice(target, 0, moved);
    setSteps(copy.map((s, idx) => ({...s, order: idx})));
  };

  const handleRemoveStep = (stepId: string) => {
    setSteps((prev) =>
      prev.filter((s) => s.id !== stepId).map((s, idx) => ({...s, order: idx}))
    );
  };

  const handleUpdateStepPriority = (stepId: string, priority: Priority) => {
    setSteps((prev) => prev.map((s) => (s.id === stepId ? {...s, priority} : s)));
  };

  const handleUpdateStepFolder = (stepId: string, folderId: string) => {
    setSteps((prev) =>
      prev.map((s) => (s.id === stepId ? {...s, folderId: folderId || undefined} : s))
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError(
        isSubProject
          ? 'Informe o nome deste subprojeto.'
          : 'Informe o nome do aplicativo que você vai criar.'
      );
      return;
    }
    if (!summaryGoal.trim()) {
      setError('Defina o objetivo principal para concluir.');
      return;
    }

    const now = new Date().toISOString();
    const normalizedSteps = steps.map((s, idx) => ({...s, order: idx}));
    const draft: AppProject = {
      id: initialProject?.id ?? createId(isSubProject ? 'sub' : 'proj'),
      name: name.trim(),
      summaryGoal: summaryGoal.trim(),
      platform,
      targetDate: targetDate || undefined,
      accentColor,
      status: 'planejando',
      goals,
      folders,
      steps: normalizedSteps,
      subProjects: initialProject?.subProjects ?? [],
      createdAt: initialProject?.createdAt ?? now,
      updatedAt: now,
    };

    draft.status = computeStatusFromProject(draft);
    onSave(draft);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end lg:items-center justify-center bg-black/50 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="project-sheet-title"
    >
      <div className="w-full lg:max-w-2xl max-h-[92vh] flex flex-col rounded-t-3xl lg:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        <div className="pt-3 pb-2.5 px-5 border-b border-slate-200 dark:border-slate-800 shrink-0">
          <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mb-3 lg:hidden" />
          <div className="flex items-center justify-between gap-4">
            <div className="min-w-0">
              <h2
                id="project-sheet-title"
                className="text-lg font-semibold text-slate-900 dark:text-white truncate"
              >
                {initialProject
                  ? 'Editar Projeto'
                  : isSubProject
                    ? 'Novo Subprojeto'
                    : 'Novo Projeto de Aplicativo'}
              </h2>
              {isSubProject && (
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                  Dentro de: {parentTrailNames.join(' › ')}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar janela"
              className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-5 py-5 space-y-6">
          {error && (
            <div className="rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-4 py-3 text-sm text-rose-700 dark:text-rose-300">
              {error}
            </div>
          )}

          {/* Dados básicos */}
          <div className="space-y-4">
            <div>
              <label
                htmlFor="proj-name"
                className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1.5"
              >
                {isSubProject ? 'Nome do subprojeto' : 'Nome do aplicativo'}
              </label>
              <input
                id="proj-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={
                  isSubProject
                    ? 'Ex: Módulo de Pagamento, Painel de Estatísticas...'
                    : 'Ex: Organizador de Estudos, Lista de Mercado...'
                }
                className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <label
                htmlFor="proj-summary"
                className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1.5"
              >
                Objetivo principal para concluir
              </label>
              <textarea
                id="proj-summary"
                rows={2}
                value={summaryGoal}
                onChange={(e) => setSummaryGoal(e.target.value)}
                placeholder="O que precisa estar funcionando para considerar esta etapa pronta?"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="proj-platform"
                  className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1.5"
                >
                  Plataforma alvo
                </label>
                <select
                  id="proj-platform"
                  value={platform}
                  onChange={(e) => setPlatform(e.target.value as AppPlatform)}
                  className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                >
                  {PLATFORMS.map((plat) => (
                    <option key={plat} value={plat}>
                      {plat}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="proj-date"
                  className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1.5"
                >
                  Meta de entrega (opcional)
                </label>
                <input
                  id="proj-date"
                  type="date"
                  value={targetDate}
                  onChange={(e) => setTargetDate(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            </div>

            <div>
              <span className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-2">
                Cor de identificação
              </span>
              <div className="flex flex-wrap gap-2">
                {ACCENT_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setAccentColor(opt.value)}
                    className={`min-h-[44px] inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-medium transition-colors ${
                      accentColor === opt.value
                        ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300'
                        : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    <span className={`w-3 h-3 rounded-full ${opt.dot}`} aria-hidden="true" />
                    <span>{opt.label}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {!initialProject && (
            <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
              <span className="block text-sm font-semibold text-slate-900 dark:text-white mb-2">
                Modelo inicial de pastas e passo a passo
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {STARTER_TEMPLATES.map((tpl) => {
                  const active = selectedTemplateId === tpl.id;
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => applyTemplate(tpl.id)}
                      className={`text-left rounded-xl border p-3 transition-colors min-h-[44px] ${
                        active
                          ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/40'
                          : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                      }`}
                    >
                      <div className="text-xs font-semibold text-slate-900 dark:text-white">
                        {tpl.name}
                      </div>
                      <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                        {tpl.description}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Gerar Estrutura e Tarefas com IA */}
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex items-center gap-2">
              <ListPlus className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Gerar objetivos, pastas e passo a passo com Kivin' IA
              </h3>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              A Kivin' IA cria as metas, organiza pastas e sugere tarefas priorizadas com base no seu projeto.
            </p>
            {aiError && (
              <div className="rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300">
                {aiError}
              </div>
            )}
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={aiPrompt}
                onChange={(e) => setAiPrompt(e.target.value)}
                placeholder="Instrução extra para a IA (opcional, ex: foco offline e lembretes)..."
                className="flex-1 min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              <button
                type="button"
                disabled={aiLoading}
                onClick={() => void handleGenerateWithAI()}
                className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 dark:bg-white px-4 py-2 text-xs font-semibold text-white dark:text-slate-900 hover:opacity-90 disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                {aiLoading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Gerando...</span>
                  </>
                ) : (
                  <>
                    <ListPlus className="w-4 h-4" />
                    <span>Gerar com Kivin' IA</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Pastas de Categorização */}
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex items-center gap-2">
              <Folder className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Pastas para categorizar tarefas ({folders.length})
              </h3>
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddFolder();
                  }
                }}
                placeholder="Nova pasta (ex: Telas, API, Testes)..."
                className="flex-1 min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              <button
                type="button"
                onClick={handleAddFolder}
                className="min-h-[44px] px-4 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold hover:opacity-90 whitespace-nowrap shrink-0"
              >
                Criar pasta
              </button>
            </div>

            {folders.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {folders.map((folder) => (
                  <div
                    key={folder.id}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-3 pr-1 py-1 text-xs font-medium text-slate-800 dark:text-slate-200"
                  >
                    <Folder className="w-3.5 h-3.5 text-slate-500" />
                    <span>{folder.name}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveFolder(folder.id)}
                      aria-label={`Remover pasta ${folder.name}`}
                      className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-600"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Metas / Objetivos */}
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex items-center gap-2">
              <Target className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Objetivos para concluir ({goals.length})
              </h3>
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                value={newGoalTitle}
                onChange={(e) => setNewGoalTitle(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddGoal();
                  }
                }}
                placeholder="Adicionar objetivo específico..."
                className="flex-1 min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              <button
                type="button"
                onClick={handleAddGoal}
                className="min-h-[44px] px-4 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold hover:opacity-90 whitespace-nowrap shrink-0"
              >
                Adicionar
              </button>
            </div>

            {goals.length > 0 && (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl">
                {goals.map((goal) => (
                  <li
                    key={goal.id}
                    className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-sm text-slate-800 dark:text-slate-200"
                  >
                    <span className="flex-1">{goal.title}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveGoal(goal.id)}
                      aria-label={`Remover objetivo ${goal.title}`}
                      className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-600"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Organizador Passo a Passo */}
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Organização passo a passo ({steps.length})
            </h3>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-3.5 space-y-2.5">
              <input
                type="text"
                value={newStepTitle}
                onChange={(e) => setNewStepTitle(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddStep();
                  }
                }}
                placeholder="Novo passo (ex: Criar tela de login e cadastro)..."
                className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              <input
                type="text"
                value={newStepNotes}
                onChange={(e) => setNewStepNotes(e.target.value)}
                placeholder="Observação rápida (opcional)"
                className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Pasta do passo"
                  value={newStepFolderId}
                  onChange={(e) => setNewStepFolderId(e.target.value)}
                  className="flex-1 min-w-[140px] min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium text-slate-800 dark:text-slate-200"
                >
                  <option value="">Sem pasta</option>
                  {folders.map((f) => (
                    <option key={f.id} value={f.id}>
                      Pasta: {f.name}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Prioridade do passo"
                  value={newStepPriority}
                  onChange={(e) => setNewStepPriority(e.target.value as Priority)}
                  className="min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium text-slate-800 dark:text-slate-200"
                >
                  <option value="alta">Prioridade Alta</option>
                  <option value="media">Prioridade Média</option>
                  <option value="baixa">Prioridade Baixa</option>
                </select>
                <button
                  type="button"
                  onClick={handleAddStep}
                  className="min-h-[44px] inline-flex items-center gap-1.5 px-4 rounded-xl bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 whitespace-nowrap shrink-0"
                >
                  <Plus className="w-4 h-4" />
                  <span>Incluir passo</span>
                </button>
              </div>
            </div>

            {steps.length > 0 && (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl">
                {steps.map((step, index) => (
                  <li key={step.id} className="p-3 flex items-start gap-3">
                    <span className="mt-1 text-xs font-mono font-semibold tabular-nums text-slate-400 w-6 shrink-0">
                      {String(index + 1).padStart(2, '0')}.
                    </span>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-medium text-slate-900 dark:text-white">
                        {step.title}
                      </div>
                      {step.notes && (
                        <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          {step.notes}
                        </div>
                      )}
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <select
                          aria-label={`Prioridade do passo ${index + 1}`}
                          value={step.priority}
                          onChange={(e) =>
                            handleUpdateStepPriority(step.id, e.target.value as Priority)
                          }
                          className={`min-h-[36px] rounded-lg border px-2 py-1 text-xs font-medium ${PRIORITY_META[step.priority].surfaceClass} ${PRIORITY_META[step.priority].textClass}`}
                        >
                          <option value="alta">Alta</option>
                          <option value="media">Média</option>
                          <option value="baixa">Baixa</option>
                        </select>
                        {folders.length > 0 && (
                          <select
                            aria-label={`Pasta do passo ${index + 1}`}
                            value={step.folderId ?? ''}
                            onChange={(e) => handleUpdateStepFolder(step.id, e.target.value)}
                            className="min-h-[36px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-xs font-medium text-slate-700 dark:text-slate-300"
                          >
                            <option value="">Sem pasta</option>
                            {folders.map((f) => (
                              <option key={f.id} value={f.id}>
                                {f.name}
                              </option>
                            ))}
                          </select>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center shrink-0">
                      <button
                        type="button"
                        disabled={index === 0}
                        onClick={() => handleMoveStep(index, -1)}
                        aria-label="Mover passo para cima"
                        className="min-h-[44px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30"
                      >
                        <ArrowUp className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        disabled={index === steps.length - 1}
                        onClick={() => handleMoveStep(index, 1)}
                        aria-label="Mover passo para baixo"
                        className="min-h-[44px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30"
                      >
                        <ArrowDown className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveStep(step.id)}
                        aria-label="Remover passo"
                        className="min-h-[44px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-600"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="pt-2 pb-safe flex items-center gap-3 sticky bottom-0 bg-white dark:bg-slate-900 border-t border-slate-100 dark:border-slate-800 -mx-5 px-5 py-3">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 min-h-[48px] rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="flex-[2] min-h-[48px] rounded-xl bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 active:scale-[0.99] transition-all"
            >
              {initialProject
                ? 'Salvar alterações'
                : isSubProject
                  ? 'Criar subprojeto'
                  : 'Criar projeto com roteiro'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
