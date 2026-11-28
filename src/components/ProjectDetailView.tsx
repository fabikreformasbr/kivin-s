import React, {useState} from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Check,
  ChevronRight,
  Edit3,
  Folder,
  FolderKanban,
  FolderPlus,
  ListPlus,
  Loader2,
  Mic,
  Plus,
  Square,
  Star,
  Target,
  Trash2,
  X,
} from 'lucide-react';
import {useVoiceInput} from '../hooks/useVoiceInput';
import {AppProject, Priority, ProjectFolder, ProjectStep} from '../types';
import {AIGeneratedStep, generateAITasks} from '../utils/aiTasks';
import {
  computeStatusFromProject,
  createId,
  formatShortDate,
  getProjectProgress,
  PRIORITY_META,
  STATUS_META,
} from '../utils/helpers';
import {ProgressRing} from './ProgressRing';

interface ProjectDetailViewProps {
  project: AppProject;
  trail: AppProject[];
  onNavigateRoot: () => void;
  onNavigateDepth: (depthIndex: number) => void;
  onOpenSubProject: (subProjectId: string) => void;
  onCreateSubProject: () => void;
  onEditProject: (project: AppProject) => void;
  onDeleteProject: () => void;
  onUpdateProject: (updated: AppProject) => void;
}

type StepFilter = 'all' | 'pending' | 'done';

export const ProjectDetailView: React.FC<ProjectDetailViewProps> = ({
  project,
  trail,
  onNavigateRoot,
  onNavigateDepth,
  onOpenSubProject,
  onCreateSubProject,
  onEditProject,
  onDeleteProject,
  onUpdateProject,
}) => {
  const [stepFilter, setStepFilter] = useState<StepFilter>('all');
  const [selectedFolderFilter, setSelectedFolderFilter] = useState<string>('all');

  const [newGoalTitle, setNewGoalTitle] = useState('');
  const [newFolderName, setNewFolderName] = useState('');

  const [newStepTitle, setNewStepTitle] = useState('');
  const [newStepNotes, setNewStepNotes] = useState('');
  const [newStepPriority, setNewStepPriority] = useState<Priority>('alta');
  const [newStepFolderId, setNewStepFolderId] = useState<string>('');

  const [confirmDelete, setConfirmDelete] = useState(false);

  const [aiOpen, setAiOpen] = useState(false);
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');
  const [aiSuggestions, setAiSuggestions] = useState<
    Array<AIGeneratedStep & {tempId: string; selected: boolean}>
  >([]);

  const handleVoiceTaskTranscript = (transcript: string) => {
    setAiPrompt(transcript);
    void handleGenerateTasksAI(transcript);
  };

  const {
    isRecording: isAiRecording,
    isTranscribing: isAiTranscribing,
    recordingSeconds: aiRecordingSeconds,
    voiceError: aiVoiceError,
    toggleVoice: toggleAiVoice,
  } = useVoiceInput({
    onInterim: (text) => setAiPrompt(text),
    onTranscript: handleVoiceTaskTranscript,
  });

  const progress = getProjectProgress(project);
  const sortedSteps = [...project.steps].sort((a, b) => a.order - b.order);

  const visibleSteps = sortedSteps.filter((step) => {
    if (stepFilter === 'pending' && step.completed) return false;
    if (stepFilter === 'done' && !step.completed) return false;
    if (selectedFolderFilter === 'none') return !step.folderId;
    if (selectedFolderFilter !== 'all') return step.folderId === selectedFolderFilter;
    return true;
  });

  const syncProject = (
    nextGoals = project.goals,
    nextSteps = project.steps,
    nextFolders = project.folders
  ) => {
    const normalizedSteps = nextSteps.map((s, idx) => ({...s, order: idx}));
    const draft: AppProject = {
      ...project,
      goals: nextGoals,
      folders: nextFolders,
      steps: normalizedSteps,
      updatedAt: new Date().toISOString(),
    };
    draft.status = computeStatusFromProject(draft);
    onUpdateProject(draft);
  };

  const toggleGoal = (goalId: string) => {
    const nextGoals = project.goals.map((g) =>
      g.id === goalId ? {...g, completed: !g.completed} : g
    );
    syncProject(nextGoals, sortedSteps, project.folders);
  };

  const handleAddGoal = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newGoalTitle.trim();
    if (!trimmed) return;
    const nextGoals = [
      ...project.goals,
      {id: createId('goal'), title: trimmed, completed: false},
    ];
    syncProject(nextGoals, sortedSteps, project.folders);
    setNewGoalTitle('');
  };

  const deleteGoal = (goalId: string) => {
    const nextGoals = project.goals.filter((g) => g.id !== goalId);
    syncProject(nextGoals, sortedSteps, project.folders);
  };

  const handleAddFolder = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newFolderName.trim();
    if (!trimmed) return;
    const created = {id: createId('fold'), name: trimmed};
    const nextFolders = [...project.folders, created];
    syncProject(project.goals, sortedSteps, nextFolders);
    setNewFolderName('');
    setNewStepFolderId(created.id);
  };

  const deleteFolder = (folderId: string) => {
    const nextFolders = project.folders.filter((f) => f.id !== folderId);
    const nextSteps = sortedSteps.map((s) =>
      s.folderId === folderId ? {...s, folderId: undefined} : s
    );
    if (selectedFolderFilter === folderId) setSelectedFolderFilter('all');
    if (newStepFolderId === folderId) setNewStepFolderId('');
    syncProject(project.goals, nextSteps, nextFolders);
  };

  const toggleStep = (stepId: string) => {
    const nextSteps = sortedSteps.map((s) =>
      s.id === stepId ? {...s, completed: !s.completed} : s
    );
    syncProject(project.goals, nextSteps, project.folders);
  };

  const toggleTodayFocus = (stepId: string) => {
    const nextSteps = sortedSteps.map((s) =>
      s.id === stepId ? {...s, todayFocus: !s.todayFocus} : s
    );
    syncProject(project.goals, nextSteps, project.folders);
  };

  const changeStepPriority = (stepId: string, priority: Priority) => {
    const nextSteps = sortedSteps.map((s) =>
      s.id === stepId ? {...s, priority} : s
    );
    syncProject(project.goals, nextSteps, project.folders);
  };

  const changeStepFolder = (stepId: string, folderId: string) => {
    const nextSteps = sortedSteps.map((s) =>
      s.id === stepId ? {...s, folderId: folderId || undefined} : s
    );
    syncProject(project.goals, nextSteps, project.folders);
  };

  const moveStep = (stepId: string, direction: -1 | 1) => {
    const idx = sortedSteps.findIndex((s) => s.id === stepId);
    const target = idx + direction;
    if (idx < 0 || target < 0 || target >= sortedSteps.length) return;
    const copy = [...sortedSteps];
    const [moved] = copy.splice(idx, 1);
    copy.splice(target, 0, moved);
    syncProject(project.goals, copy, project.folders);
  };

  const deleteStep = (stepId: string) => {
    const nextSteps = sortedSteps.filter((s) => s.id !== stepId);
    syncProject(project.goals, nextSteps, project.folders);
  };

  const handleAddStep = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newStepTitle.trim();
    if (!trimmed) return;
    const folderToUse =
      newStepFolderId ||
      (selectedFolderFilter !== 'all' && selectedFolderFilter !== 'none'
        ? selectedFolderFilter
        : undefined);
    const nextStep: ProjectStep = {
      id: createId('step'),
      title: trimmed,
      notes: newStepNotes.trim() || undefined,
      priority: newStepPriority,
      completed: false,
      todayFocus: newStepPriority === 'alta',
      order: sortedSteps.length,
      folderId: folderToUse,
    };
    syncProject(project.goals, [...sortedSteps, nextStep], project.folders);
    setNewStepTitle('');
    setNewStepNotes('');
  };

  const handleGenerateTasksAI = async (customPrompt?: string) => {
    const promptToSend = (customPrompt ?? aiPrompt).trim();
    setAiError('');
    setAiLoading(true);
    try {
      const res = await generateAITasks({
        projectName: trail.map((t) => t.name).join(' › '),
        summaryGoal: project.summaryGoal,
        platform: project.platform,
        userPrompt:
          promptToSend ||
          `Sugerir próximos passos práticos para concluir ${project.name}.`,
        existingFolders: project.folders.map((f) => f.name),
        existingSteps: sortedSteps.map((s) => s.title),
        includeGoalsAndFolders: false,
      });

      if (res.steps.length === 0) {
        setAiError('A IA não retornou tarefas novas. Tente detalhar um pouco mais o pedido.');
      } else {
        setAiSuggestions(
          res.steps.map((s) => ({
            ...s,
            tempId: createId('ai'),
            selected: true,
          }))
        );
      }
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Erro ao gerar tarefas com IA.');
    } finally {
      setAiLoading(false);
    }
  };

  const handleApplyAISuggestions = () => {
    const chosen = aiSuggestions.filter((s) => s.selected);
    if (chosen.length === 0) return;

    const nextFolders: ProjectFolder[] = [...project.folders];
    const folderIdByLower = new Map<string, string>();
    nextFolders.forEach((f) => folderIdByLower.set(f.name.toLowerCase(), f.id));

    const addedSteps: ProjectStep[] = chosen.map((item, idx) => {
      let folderId: string | undefined;
      if (item.folderName) {
        const key = item.folderName.toLowerCase();
        const existingId = folderIdByLower.get(key);
        if (existingId) {
          folderId = existingId;
        } else {
          const createdFolder = {id: createId('fold'), name: item.folderName};
          nextFolders.push(createdFolder);
          folderIdByLower.set(key, createdFolder.id);
          folderId = createdFolder.id;
        }
      }
      return {
        id: createId('step'),
        title: item.title,
        notes: item.notes || undefined,
        priority: item.priority,
        completed: false,
        todayFocus: item.todayFocus,
        order: sortedSteps.length + idx,
        folderId,
      };
    });

    syncProject(project.goals, [...sortedSteps, ...addedSteps], nextFolders);
    setAiSuggestions([]);
    setAiPrompt('');
    setAiOpen(false);
  };

  const accentRingClass =
    project.accentColor === 'emerald'
      ? 'text-emerald-600 dark:text-emerald-400'
      : project.accentColor === 'amber'
        ? 'text-amber-600 dark:text-amber-400'
        : project.accentColor === 'violet'
          ? 'text-indigo-600 dark:text-indigo-400'
          : 'text-blue-600 dark:text-blue-400';

  const getFolderName = (folderId?: string) =>
    project.folders.find((f) => f.id === folderId)?.name;

  return (
    <div className="space-y-6">
      {/* Navegação e Breadcrumb */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center flex-wrap gap-1 min-w-0">
          <button
            type="button"
            onClick={() =>
              trail.length > 1 ? onNavigateDepth(trail.length - 2) : onNavigateRoot()
            }
            className="min-h-[44px] inline-flex items-center gap-1.5 -ml-2 px-2.5 rounded-xl text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{trail.length > 1 ? 'Voltar' : 'Projetos'}</span>
          </button>

          <nav
            aria-label="Caminho do projeto"
            className="flex items-center flex-wrap gap-1 text-xs text-slate-500 dark:text-slate-400"
          >
            <button
              type="button"
              onClick={onNavigateRoot}
              className="hover:text-slate-900 dark:hover:text-white px-1.5 py-1 rounded-lg"
            >
              Projetos
            </button>
            {trail.map((node, idx) => {
              const isLast = idx === trail.length - 1;
              return (
                <React.Fragment key={node.id}>
                  <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  {isLast ? (
                    <span className="font-semibold text-slate-900 dark:text-white px-1.5 py-1 truncate max-w-[160px] sm:max-w-[220px]">
                      {node.name}
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onNavigateDepth(idx)}
                      className="hover:text-slate-900 dark:hover:text-white px-1.5 py-1 rounded-lg truncate max-w-[140px]"
                    >
                      {node.name}
                    </button>
                  )}
                </React.Fragment>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onEditProject(project)}
            className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <Edit3 className="w-3.5 h-3.5" />
            <span>Editar</span>
          </button>

          {confirmDelete ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={onDeleteProject}
                className="min-h-[44px] rounded-xl bg-rose-600 px-3 py-2 text-xs font-semibold text-white hover:bg-rose-700 whitespace-nowrap"
              >
                Confirmar exclusão
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-300"
              >
                Cancelar
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              aria-label="Excluir projeto"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-500 hover:text-rose-600 hover:border-rose-200 dark:hover:border-rose-900"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Resumo do Projeto / Subprojeto Atual */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0 space-y-2">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span>{trail.length > 1 ? `Subprojeto nível ${trail.length - 1}` : 'Projeto principal'}</span>
              <span aria-hidden="true">·</span>
              <span>{project.platform}</span>
              <span aria-hidden="true">·</span>
              <span className={STATUS_META[project.status].textClass}>
                {STATUS_META[project.status].label}
              </span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">Meta {formatShortDate(project.targetDate)}</span>
            </div>

            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight text-balance">
              {project.name}
            </h1>

            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed max-w-2xl">
              {project.summaryGoal}
            </p>
          </div>

          <ProgressRing
            percent={progress.percent}
            size={58}
            strokeWidth={5}
            accentClass={accentRingClass}
          />
        </div>

        <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800 grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm">
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">Subprojetos</div>
            <div className="mt-0.5 font-semibold font-mono tabular-nums text-slate-900 dark:text-white">
              {project.subProjects.length} direto(s)
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">Pastas</div>
            <div className="mt-0.5 font-semibold font-mono tabular-nums text-slate-900 dark:text-white">
              {project.folders.length}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">Objetivos</div>
            <div className="mt-0.5 font-semibold font-mono tabular-nums text-slate-900 dark:text-white">
              {progress.completedGoals} / {progress.totalGoals}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">Passos totais</div>
            <div className="mt-0.5 font-semibold font-mono tabular-nums text-blue-600 dark:text-blue-400">
              {progress.completedSteps} / {progress.totalSteps}
            </div>
          </div>
        </div>
      </section>

      {/* Seção: Subprojetos */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <FolderKanban className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Subprojetos de {project.name}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Divida em módulos menores e crie quantos níveis de subprojetos precisar
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onCreateSubProject}
            className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 px-3.5 py-2 text-xs font-semibold hover:opacity-90 whitespace-nowrap self-start sm:self-auto"
          >
            <Plus className="w-4 h-4" />
            <span>Novo subprojeto</span>
          </button>
        </div>

        {project.subProjects.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Nenhum subprojeto criado aqui ainda. Use "Novo subprojeto" para criar módulos ou fases independentes dentro desta etapa.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {project.subProjects.map((sub) => {
              const subProg = getProjectProgress(sub);
              return (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => onOpenSubProject(sub.id)}
                  className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-4 hover:border-slate-300 dark:hover:border-slate-700 transition-colors flex items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                      <span className={STATUS_META[sub.status].textClass}>
                        {STATUS_META[sub.status].label}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {sub.subProjects.length} subprojetos
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {sub.folders.length} pastas
                      </span>
                    </div>
                    <div className="mt-1 text-sm font-semibold text-slate-900 dark:text-white truncate">
                      {sub.name}
                    </div>
                    <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 truncate">
                      {sub.summaryGoal}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <ProgressRing percent={subProg.percent} size={42} strokeWidth={4} />
                    <ChevronRight className="w-4 h-4 text-slate-400" />
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Coluna Esquerda: Pastas + Objetivos */}
        <div className="lg:col-span-5 space-y-6">
          {/* Pastas de Categorização */}
          <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Folder className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  Pastas
                </h2>
              </div>
              <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                {project.folders.length}
              </span>
            </div>

            <form onSubmit={handleAddFolder} className="flex gap-2">
              <input
                type="text"
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                placeholder="Nova pasta (ex: Telas, API, Testes)..."
                className="flex-1 min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              <button
                type="submit"
                aria-label="Criar pasta"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:opacity-90 shrink-0"
              >
                <FolderPlus className="w-4 h-4" />
              </button>
            </form>

            {project.folders.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Crie pastas para agrupar tarefas por área dentro deste projeto ou subprojeto.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {project.folders.map((folder) => {
                  const count = sortedSteps.filter((s) => s.folderId === folder.id).length;
                  const done = sortedSteps.filter(
                    (s) => s.folderId === folder.id && s.completed
                  ).length;
                  const active = selectedFolderFilter === folder.id;
                  return (
                    <li key={folder.id} className="py-1.5 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedFolderFilter((prev) =>
                            prev === folder.id ? 'all' : folder.id
                          )
                        }
                        className={`flex-1 min-h-[44px] px-2.5 rounded-xl flex items-center justify-between gap-2 text-left transition-colors ${
                          active
                            ? 'bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 font-semibold'
                            : 'text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                        }`}
                      >
                        <span className="inline-flex items-center gap-2 text-sm truncate">
                          <Folder className="w-4 h-4 shrink-0" />
                          <span className="truncate">{folder.name}</span>
                        </span>
                        <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                          {done}/{count}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteFolder(folder.id)}
                        aria-label={`Excluir pasta ${folder.name}`}
                        className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:text-rose-600 shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* Objetivos para Concluir */}
          <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Target className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  Objetivos para concluir
                </h2>
              </div>
              <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                {project.goals.filter((g) => g.completed).length}/{project.goals.length}
              </span>
            </div>

            <form onSubmit={handleAddGoal} className="flex gap-2">
              <input
                type="text"
                value={newGoalTitle}
                onChange={(e) => setNewGoalTitle(e.target.value)}
                placeholder="Novo objetivo de entrega..."
                className="flex-1 min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              <button
                type="submit"
                aria-label="Adicionar objetivo"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:opacity-90 shrink-0"
              >
                <Plus className="w-4 h-4" />
              </button>
            </form>

            {project.goals.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400 py-2">
                Adicione metas concretas para saber quando esta etapa está pronta.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {project.goals.map((goal) => (
                  <li key={goal.id} className="py-2.5 flex items-start gap-3">
                    <button
                      type="button"
                      onClick={() => toggleGoal(goal.id)}
                      aria-label={
                        goal.completed
                          ? `Desmarcar ${goal.title}`
                          : `Concluir ${goal.title}`
                      }
                      className="min-h-[44px] min-w-[44px] -ml-2 -my-1.5 flex items-center justify-center shrink-0"
                    >
                      <span
                        className={`w-5 h-5 rounded-md border flex items-center justify-center transition-colors ${
                          goal.completed
                            ? 'bg-emerald-600 border-emerald-600 text-white'
                            : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950'
                        }`}
                      >
                        {goal.completed && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
                      </span>
                    </button>
                    <span
                      onClick={() => toggleGoal(goal.id)}
                      className={`flex-1 pt-1 text-sm cursor-pointer select-none ${
                        goal.completed
                          ? 'line-through text-slate-400 dark:text-slate-500'
                          : 'text-slate-800 dark:text-slate-100'
                      }`}
                    >
                      {goal.title}
                    </span>
                    <button
                      type="button"
                      onClick={() => deleteGoal(goal.id)}
                      aria-label={`Excluir objetivo ${goal.title}`}
                      className="min-h-[44px] min-w-[44px] -mr-2 -my-1.5 flex items-center justify-center text-slate-400 hover:text-rose-600 shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        {/* Coluna Direita: Tarefas Passo a Passo Categorizadas por Pasta */}
        <section className="lg:col-span-7 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Passo a passo e Tarefas
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Categorize por pasta, ordene a sequência e defina prioridades
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
              <button
                type="button"
                onClick={() => setAiOpen((prev) => !prev)}
                className={`min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  aiOpen
                    ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300'
                    : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                <ListPlus className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                <span>Criar tarefas com Kivin' IA</span>
              </button>

              <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
                {(
                  [
                    {id: 'all', label: 'Todos'},
                    {id: 'pending', label: 'Pendentes'},
                    {id: 'done', label: 'Concluídos'},
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setStepFilter(tab.id)}
                    className={`min-h-[34px] px-2.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                      stepFilter === tab.id
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Painel de IA para gerar tarefas */}
          {aiOpen && (
            <div className="rounded-xl border border-blue-200 dark:border-blue-900/70 bg-blue-50/60 dark:bg-blue-950/30 p-4 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Kivin' IA — gerar tarefas para {project.name}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                    Descreva o que precisa construir agora ou escolha uma sugestão rápida.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setAiOpen(false)}
                  aria-label="Fechar painel da IA"
                  className="min-h-[36px] min-w-[36px] -mr-1 -mt-1 flex items-center justify-center rounded-lg text-slate-500 hover:bg-blue-100 dark:hover:bg-blue-900/50"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {[
                  'Telas e navegação principal',
                  'Armazenamento offline e backup',
                  'Testes e publicação no Android',
                ].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      setAiPrompt(preset);
                      void handleGenerateTasksAI(preset);
                    }}
                    className="min-h-[34px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-blue-500"
                  >
                    {preset}
                  </button>
                ))}
              </div>

              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={aiPrompt}
                  onChange={(e) => setAiPrompt(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      void handleGenerateTasksAI();
                    }
                  }}
                  placeholder="Ex: Criar tela de cadastro, notificações e validação..."
                  className="flex-1 min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={aiLoading || isAiTranscribing}
                    onClick={toggleAiVoice}
                    aria-label={isAiRecording ? 'Parar áudio' : 'Falar em áudio'}
                    className={`min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold whitespace-nowrap transition-colors disabled:opacity-60 ${
                      isAiRecording
                        ? 'border-rose-500 bg-rose-600 text-white hover:bg-rose-700'
                        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    {isAiTranscribing ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Ouvindo...</span>
                      </>
                    ) : isAiRecording ? (
                      <>
                        <Square className="w-3.5 h-3.5 fill-current" />
                        <span className="font-mono tabular-nums">{aiRecordingSeconds}s</span>
                      </>
                    ) : (
                      <>
                        <Mic className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                        <span>Áudio</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    disabled={aiLoading || isAiRecording || isAiTranscribing}
                    onClick={() => void handleGenerateTasksAI()}
                    className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60 whitespace-nowrap shrink-0"
                  >
                    {aiLoading ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Gerando...</span>
                      </>
                    ) : (
                      <span>Gerar tarefas</span>
                    )}
                  </button>
                </div>
              </div>

              {(aiVoiceError || aiError) && (
                <div className="rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/50 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300">
                  {aiVoiceError || aiError}
                </div>
              )}

              {aiSuggestions.length > 0 && (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
                  {aiSuggestions.map((item) => {
                    const prio = PRIORITY_META[item.priority];
                    return (
                      <label
                        key={item.tempId}
                        className="p-3 flex items-start gap-3 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={item.selected}
                          onChange={() =>
                            setAiSuggestions((prev) =>
                              prev.map((s) =>
                                s.tempId === item.tempId
                                  ? {...s, selected: !s.selected}
                                  : s
                              )
                            )
                          }
                          className="mt-1 w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600 shrink-0"
                        />
                        <div className="flex-1 min-w-0">
                          <div className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-1.5">
                            {item.folderName && <span>Pasta: {item.folderName}</span>}
                            {item.folderName && <span aria-hidden="true">·</span>}
                            <span className={prio.textClass}>{prio.label}</span>
                            {item.todayFocus && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="text-amber-600 dark:text-amber-400 font-medium">
                                  Foco de hoje
                                </span>
                              </>
                            )}
                          </div>
                          <div className="mt-0.5 text-sm font-medium text-slate-900 dark:text-white">
                            {item.title}
                          </div>
                          {item.notes && (
                            <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                              {item.notes}
                            </div>
                          )}
                        </div>
                      </label>
                    );
                  })}
                  <div className="p-3 flex items-center justify-between gap-3">
                    <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                      {aiSuggestions.filter((s) => s.selected).length} selecionada(s)
                    </span>
                    <button
                      type="button"
                      disabled={aiSuggestions.every((s) => !s.selected)}
                      onClick={handleApplyAISuggestions}
                      className="min-h-[40px] rounded-xl bg-slate-900 dark:bg-white px-4 py-2 text-xs font-semibold text-white dark:text-slate-900 hover:opacity-90 disabled:opacity-40 whitespace-nowrap"
                    >
                      Adicionar ao projeto
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Filtro por Pasta */}
          {project.folders.length > 0 && (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => setSelectedFolderFilter('all')}
                className={`min-h-[36px] px-3 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                  selectedFolderFilter === 'all'
                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                Todas as pastas
              </button>
              {project.folders.map((folder) => (
                <button
                  key={folder.id}
                  type="button"
                  onClick={() => setSelectedFolderFilter(folder.id)}
                  className={`min-h-[36px] inline-flex items-center gap-1.5 px-3 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                    selectedFolderFilter === folder.id
                      ? 'bg-blue-600 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <Folder className="w-3.5 h-3.5" />
                  <span>{folder.name}</span>
                </button>
              ))}
              <button
                type="button"
                onClick={() => setSelectedFolderFilter('none')}
                className={`min-h-[36px] px-3 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                  selectedFolderFilter === 'none'
                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                Sem pasta
              </button>
            </div>
          )}

          {/* Adicionar novo passo */}
          <form
            onSubmit={handleAddStep}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-3.5 space-y-2.5"
          >
            <input
              type="text"
              value={newStepTitle}
              onChange={(e) => setNewStepTitle(e.target.value)}
              placeholder="Adicionar próximo passo ou tarefa..."
              className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
            <input
              type="text"
              value={newStepNotes}
              onChange={(e) => setNewStepNotes(e.target.value)}
              placeholder="Detalhes técnicos ou lembrete (opcional)"
              className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
            <div className="flex flex-wrap items-center gap-2">
              {project.folders.length > 0 && (
                <select
                  aria-label="Pasta do novo passo"
                  value={newStepFolderId}
                  onChange={(e) => setNewStepFolderId(e.target.value)}
                  className="flex-1 min-w-[140px] min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium text-slate-800 dark:text-slate-200"
                >
                  <option value="">Sem pasta</option>
                  {project.folders.map((f) => (
                    <option key={f.id} value={f.id}>
                      Pasta: {f.name}
                    </option>
                  ))}
                </select>
              )}
              <select
                aria-label="Prioridade do novo passo"
                value={newStepPriority}
                onChange={(e) => setNewStepPriority(e.target.value as Priority)}
                className="min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium text-slate-800 dark:text-slate-200"
              >
                <option value="alta">Alta</option>
                <option value="media">Média</option>
                <option value="baixa">Baixa</option>
              </select>
              <button
                type="submit"
                className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 whitespace-nowrap shrink-0 ml-auto"
              >
                <Plus className="w-4 h-4" />
                <span>Adicionar</span>
              </button>
            </div>
          </form>

          {/* Lista de passos */}
          {visibleSteps.length === 0 ? (
            <div className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
              {sortedSteps.length === 0
                ? 'Nenhum passo cadastrado neste nível ainda. Adicione o passo 01 acima.'
                : 'Nenhuma tarefa encontrada para este filtro de pasta/status.'}
            </div>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {visibleSteps.map((step) => {
                const realIndex = sortedSteps.findIndex((s) => s.id === step.id);
                const prio = PRIORITY_META[step.priority];
                const folderName = getFolderName(step.folderId);
                return (
                  <li key={step.id} className="py-3.5 first:pt-1 last:pb-1">
                    <div className="flex items-start gap-2.5">
                      <button
                        type="button"
                        onClick={() => toggleStep(step.id)}
                        aria-label={
                          step.completed
                            ? `Reabrir passo ${step.title}`
                            : `Concluir passo ${step.title}`
                        }
                        className="min-h-[44px] min-w-[44px] -ml-2 -mt-1 flex items-center justify-center shrink-0"
                      >
                        <span
                          className={`w-5 h-5 rounded-md border flex items-center justify-center transition-colors ${
                            step.completed
                              ? 'bg-blue-600 border-blue-600 text-white'
                              : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950'
                          }`}
                        >
                          {step.completed && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
                        </span>
                      </button>

                      <div className="flex-1 min-w-0">
                        {folderName && (
                          <div className="text-xs text-slate-500 dark:text-slate-400 mb-0.5">
                            Pasta: {folderName}
                          </div>
                        )}
                        <div className="flex items-baseline gap-2">
                          <span className="text-xs font-mono font-semibold tabular-nums text-slate-400 shrink-0">
                            {String(realIndex + 1).padStart(2, '0')}.
                          </span>
                          <span
                            className={`text-sm font-medium leading-snug ${
                              step.completed
                                ? 'line-through text-slate-400 dark:text-slate-500'
                                : 'text-slate-900 dark:text-white'
                            }`}
                          >
                            {step.title}
                          </span>
                        </div>

                        {step.notes && (
                          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                            {step.notes}
                          </p>
                        )}

                        <div className="mt-2.5 flex flex-wrap items-center gap-2">
                          <select
                            aria-label={`Alterar prioridade do passo ${realIndex + 1}`}
                            value={step.priority}
                            onChange={(e) =>
                              changeStepPriority(step.id, e.target.value as Priority)
                            }
                            className={`min-h-[36px] rounded-lg border px-2.5 py-1 text-xs font-medium ${prio.surfaceClass} ${prio.textClass}`}
                          >
                            <option value="alta">Prioridade: Alta</option>
                            <option value="media">Prioridade: Média</option>
                            <option value="baixa">Prioridade: Baixa</option>
                          </select>

                          {project.folders.length > 0 && (
                            <select
                              aria-label={`Mover passo ${realIndex + 1} para pasta`}
                              value={step.folderId ?? ''}
                              onChange={(e) => changeStepFolder(step.id, e.target.value)}
                              className="min-h-[36px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-300"
                            >
                              <option value="">Sem pasta</option>
                              {project.folders.map((f) => (
                                <option key={f.id} value={f.id}>
                                  {f.name}
                                </option>
                              ))}
                            </select>
                          )}

                          <button
                            type="button"
                            onClick={() => toggleTodayFocus(step.id)}
                            aria-pressed={step.todayFocus}
                            className={`min-h-[36px] inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                              step.todayFocus
                                ? 'border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300'
                                : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'
                            }`}
                          >
                            <Star
                              className={`w-3.5 h-3.5 ${
                                step.todayFocus ? 'fill-amber-500 text-amber-500' : ''
                              }`}
                            />
                            <span>{step.todayFocus ? 'Foco de hoje' : 'Destacar hoje'}</span>
                          </button>

                          <div className="ml-auto flex items-center">
                            <button
                              type="button"
                              disabled={realIndex === 0}
                              onClick={() => moveStep(step.id, -1)}
                              aria-label="Subir passo na ordem"
                              className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 disabled:opacity-30"
                            >
                              <ArrowUp className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              disabled={realIndex === sortedSteps.length - 1}
                              onClick={() => moveStep(step.id, 1)}
                              aria-label="Descer passo na ordem"
                              className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 disabled:opacity-30"
                            >
                              <ArrowDown className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteStep(step.id)}
                              aria-label="Excluir passo"
                              className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-600"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
};
