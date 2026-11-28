import React, {useMemo, useState} from 'react';
import {Check, ChevronRight, Star} from 'lucide-react';
import {AppProject, Priority, ProjectStep} from '../types';
import {flattenProjectNodes, PRIORITY_META} from '../utils/helpers';

interface PrioritiesViewProps {
  projects: AppProject[];
  onToggleStep: (projectId: string, stepId: string) => void;
  onToggleFocus: (projectId: string, stepId: string) => void;
  onChangePriority: (projectId: string, stepId: string, priority: Priority) => void;
  onOpenProjectPath: (pathIds: string[]) => void;
}

type PriorityFilter = 'focus' | 'all' | 'alta' | 'media' | 'baixa';
type GroupMode = 'priority' | 'project';

interface FlattenedTask {
  project: AppProject;
  pathIds: string[];
  trailNames: string[];
  folderName?: string;
  step: ProjectStep;
  stepNumber: number;
}

export const PrioritiesView: React.FC<PrioritiesViewProps> = ({
  projects,
  onToggleStep,
  onToggleFocus,
  onChangePriority,
  onOpenProjectPath,
}) => {
  const [filter, setFilter] = useState<PriorityFilter>('focus');
  const [selectedNodeId, setSelectedNodeId] = useState<string>('all');
  const [groupMode, setGroupMode] = useState<GroupMode>('project');

  const allNodes = useMemo(() => flattenProjectNodes(projects), [projects]);

  const allTasks = useMemo<FlattenedTask[]>(() => {
    const items: FlattenedTask[] = [];
    allNodes.forEach(({project, pathIds, trailNames}) => {
      const sorted = [...project.steps].sort((a, b) => a.order - b.order);
      sorted.forEach((step, idx) => {
        const folderName = project.folders.find((f) => f.id === step.folderId)?.name;
        items.push({
          project,
          pathIds,
          trailNames,
          folderName,
          step,
          stepNumber: idx + 1,
        });
      });
    });

    return items.sort((a, b) => {
      if (a.step.completed !== b.step.completed) {
        return a.step.completed ? 1 : -1;
      }
      if (a.step.todayFocus !== b.step.todayFocus) {
        return a.step.todayFocus ? -1 : 1;
      }
      return (
        PRIORITY_META[a.step.priority].orderRank -
        PRIORITY_META[b.step.priority].orderRank
      );
    });
  }, [allNodes]);

  const pendingTasks = allTasks.filter((t) => !t.step.completed);
  const focusCount = pendingTasks.filter((t) => t.step.todayFocus).length;
  const highCount = pendingTasks.filter((t) => t.step.priority === 'alta').length;
  const completedCount = allTasks.filter((t) => t.step.completed).length;

  const filteredTasks = useMemo(() => {
    return allTasks.filter((item) => {
      if (selectedNodeId !== 'all' && !item.pathIds.includes(selectedNodeId)) {
        return false;
      }
      if (filter === 'focus') return item.step.todayFocus && !item.step.completed;
      if (filter === 'all') return !item.step.completed;
      return !item.step.completed && item.step.priority === filter;
    });
  }, [allTasks, filter, selectedNodeId]);

  const groupedByProject = useMemo(() => {
    const groups = new Map<
      string,
      {trailNames: string[]; pathIds: string[]; tasks: FlattenedTask[]}
    >();
    filteredTasks.forEach((task) => {
      const key = task.pathIds.join('/');
      const existing = groups.get(key);
      if (existing) {
        existing.tasks.push(task);
      } else {
        groups.set(key, {
          trailNames: task.trailNames,
          pathIds: task.pathIds,
          tasks: [task],
        });
      }
    });
    return Array.from(groups.values());
  }, [filteredTasks]);

  const renderTaskRow = (item: FlattenedTask, showProjectTrail: boolean) => {
    const {project, pathIds, trailNames, folderName, step, stepNumber} = item;
    const prio = PRIORITY_META[step.priority];
    return (
      <div key={`${project.id}-${step.id}`} className="p-4 sm:px-5 flex items-start gap-3">
        <button
          type="button"
          onClick={() => onToggleStep(project.id, step.id)}
          aria-label={`Concluir ${step.title}`}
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
          <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
            {showProjectTrail && (
              <>
                <button
                  type="button"
                  onClick={() => onOpenProjectPath(pathIds)}
                  className="font-medium text-slate-700 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 inline-flex items-center gap-1 max-w-full"
                >
                  <span className="truncate">{trailNames.join(' › ')}</span>
                  <ChevronRight className="w-3.5 h-3.5 shrink-0" />
                </button>
                <span aria-hidden="true">·</span>
              </>
            )}
            {folderName && (
              <>
                <span>Pasta: {folderName}</span>
                <span aria-hidden="true">·</span>
              </>
            )}
            <span className="font-mono tabular-nums shrink-0">
              Passo {String(stepNumber).padStart(2, '0')}
            </span>
          </div>

          <div className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">
            {step.title}
          </div>

          {step.notes && (
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {step.notes}
            </p>
          )}

          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            <select
              aria-label={`Prioridade de ${step.title}`}
              value={step.priority}
              onChange={(e) =>
                onChangePriority(project.id, step.id, e.target.value as Priority)
              }
              className={`min-h-[36px] rounded-lg border px-2.5 py-1 text-xs font-medium ${prio.surfaceClass} ${prio.textClass}`}
            >
              <option value="alta">Prioridade: Alta</option>
              <option value="media">Prioridade: Média</option>
              <option value="baixa">Prioridade: Baixa</option>
            </select>

            <button
              type="button"
              onClick={() => onToggleFocus(project.id, step.id)}
              className={`min-h-[36px] inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                step.todayFocus
                  ? 'border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300'
                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
              }`}
            >
              <Star
                className={`w-3.5 h-3.5 ${
                  step.todayFocus ? 'fill-amber-500 text-amber-500' : ''
                }`}
              />
              <span>{step.todayFocus ? 'No foco de hoje' : 'Mover para hoje'}</span>
            </button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
            Prioridades e Foco Diário
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Tarefas categorizadas por projeto, subprojeto e pasta com prioridade diária
          </p>
        </div>

        {/* Alternador de agrupamento */}
        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800 self-start">
          <button
            type="button"
            onClick={() => setGroupMode('project')}
            className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
              groupMode === 'project'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            Por projeto e subprojeto
          </button>
          <button
            type="button"
            onClick={() => setGroupMode('priority')}
            className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
              groupMode === 'priority'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            Fila única
          </button>
        </div>
      </div>

      {/* Resumo Numérico */}
      <div className="grid grid-cols-3 gap-3 sm:gap-4">
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Foco de hoje</div>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-amber-600 dark:text-amber-400">
            {focusCount}
          </div>
        </div>
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Alta prioridade</div>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-rose-600 dark:text-rose-400">
            {highCount}
          </div>
        </div>
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Concluídos</div>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
            {completedCount}
          </div>
        </div>
      </div>

      {/* Filtros: Status + Projeto/Subprojeto */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0 flex-1">
          {(
            [
              {id: 'focus', label: 'Foco de hoje'},
              {id: 'all', label: 'Todas pendentes'},
              {id: 'alta', label: 'Alta'},
              {id: 'media', label: 'Média'},
              {id: 'baixa', label: 'Baixa'},
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                filter === tab.id
                  ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <select
          aria-label="Filtrar por projeto ou subprojeto"
          value={selectedNodeId}
          onChange={(e) => setSelectedNodeId(e.target.value)}
          className="min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium text-slate-800 dark:text-slate-200 sm:max-w-xs"
        >
          <option value="all">Todos os projetos e subprojetos</option>
          {allNodes.map((node) => (
            <option key={node.project.id} value={node.project.id}>
              {'— '.repeat(node.depth)}
              {node.project.name}
            </option>
          ))}
        </select>
      </div>

      {/* Lista de Tarefas */}
      {filteredTasks.length === 0 ? (
        <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 text-center space-y-2">
          <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
            {filter === 'focus'
              ? 'Nenhuma tarefa marcada como Foco de hoje.'
              : 'Nenhuma tarefa pendente neste filtro.'}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {filter === 'focus'
              ? 'Toque em "Todas pendentes" para escolher os passos prioritários do dia.'
              : 'Adicione novos passos dentro dos seus projetos ou subprojetos.'}
          </p>
        </section>
      ) : groupMode === 'project' ? (
        <div className="space-y-4">
          {groupedByProject.map((group) => (
            <section
              key={group.pathIds.join('/')}
              className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden"
            >
              <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => onOpenProjectPath(group.pathIds)}
                  className="text-left text-sm font-semibold text-slate-900 dark:text-white hover:text-blue-600 dark:hover:text-blue-400 inline-flex items-center gap-1.5 min-w-0"
                >
                  <span className="truncate">{group.trailNames.join(' › ')}</span>
                  <ChevronRight className="w-4 h-4 shrink-0 text-slate-400" />
                </button>
                <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                  {group.tasks.length} tarefa(s)
                </span>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {group.tasks.map((item) => renderTaskRow(item, false))}
              </div>
            </section>
          ))}
        </div>
      ) : (
        <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
          {filteredTasks.map((item) => renderTaskRow(item, true))}
        </section>
      )}
    </div>
  );
};
