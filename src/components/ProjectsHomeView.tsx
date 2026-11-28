import React, {useMemo, useState} from 'react';
import {ChevronRight, Mic, Plus, Search, Target} from 'lucide-react';
import {AppProject, ProjectStatus} from '../types';
import {
  flattenProjectNodes,
  formatShortDate,
  getProjectProgress,
  STATUS_META,
} from '../utils/helpers';
import {ProgressRing} from './ProgressRing';

interface ProjectsHomeViewProps {
  userName: string;
  projects: AppProject[];
  onCreateProject: () => void;
  onOpenAIAssistant: () => void;
  onSelectProject: (projectId: string) => void;
}

type StatusFilter = 'all' | ProjectStatus;

export const ProjectsHomeView: React.FC<ProjectsHomeViewProps> = ({
  userName,
  projects,
  onCreateProject,
  onOpenAIAssistant,
  onSelectProject,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');

  const stats = useMemo(() => {
    const allNodes = flattenProjectNodes(projects);
    let totalSteps = 0;
    let completedSteps = 0;
    let highPriorityPending = 0;
    allNodes.forEach(({project}) => {
      totalSteps += project.steps.length;
      completedSteps += project.steps.filter((s) => s.completed).length;
      highPriorityPending += project.steps.filter(
        (s) => !s.completed && s.priority === 'alta'
      ).length;
    });
    return {
      totalProjects: projects.length,
      totalSubProjects: allNodes.length - projects.length,
      completedSteps,
      totalSteps,
      highPriorityPending,
    };
  }, [projects]);

  const filteredProjects = useMemo(() => {
    const q = search.trim().toLowerCase();
    return projects.filter((p) => {
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;
      if (!q) return true;
      const subtree = flattenProjectNodes([p]);
      return subtree.some(
        ({project}) =>
          project.name.toLowerCase().includes(q) ||
          project.summaryGoal.toLowerCase().includes(q) ||
          project.platform.toLowerCase().includes(q) ||
          project.folders.some((f) => f.name.toLowerCase().includes(q))
      );
    });
  }, [projects, search, statusFilter]);

  return (
    <div className="space-y-6">
      {/* Cabeçalho e CTA principal */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          {userName && (
            <p className="text-xs font-medium text-blue-600 dark:text-blue-400 mb-1">
              Olá, {userName}
            </p>
          )}
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight text-balance">
            Projetos de Aplicativos
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Organize aplicativos com subprojetos, pastas, objetivos e passo a passo
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
          <button
            type="button"
            onClick={onOpenAIAssistant}
            className="min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-2.5 text-sm font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 active:scale-[0.99] transition-all whitespace-nowrap shrink-0"
          >
            <Mic className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <span>Pedir à Kivin' IA</span>
          </button>

          <button
            type="button"
            onClick={onCreateProject}
            className="min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 active:scale-[0.99] transition-all whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Novo projeto</span>
          </button>
        </div>
      </div>

      {/* Métricas de Visão Geral */}
      <div className="grid grid-cols-3 gap-3 sm:gap-4">
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            Projetos · Subprojetos
          </div>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
            {stats.totalProjects}
            <span className="text-base font-normal text-slate-400">
              {' '}
              +{stats.totalSubProjects}
            </span>
          </div>
        </div>
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Passos feitos</div>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-blue-600 dark:text-blue-400">
            {stats.completedSteps}/{stats.totalSteps}
          </div>
        </div>
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Urgentes hoje</div>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-rose-600 dark:text-rose-400">
            {stats.highPriorityPending}
          </div>
        </div>
      </div>

      {/* Busca e Filtros */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar projeto, subprojeto ou pasta..."
            aria-label="Buscar projeto"
            className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 pl-10 pr-4 py-2 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
          {(
            [
              {id: 'all', label: 'Todos'},
              {id: 'em_andamento', label: 'Em andamento'},
              {id: 'planejando', label: 'Planejando'},
              {id: 'concluido', label: 'Concluídos'},
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`min-h-[44px] px-3.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                statusFilter === tab.id
                  ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Grade de Projetos */}
      {filteredProjects.length === 0 ? (
        <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center mx-auto">
            <Target className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              {projects.length === 0
                ? 'Comece seu primeiro projeto de aplicativo'
                : 'Nenhum projeto encontrado neste filtro'}
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              {projects.length === 0
                ? 'Crie um projeto com objetivos, subprojetos, pastas e o roteiro passo a passo.'
                : 'Tente limpar a busca ou selecionar outro status acima.'}
            </p>
          </div>
          {projects.length === 0 && (
            <button
              type="button"
              onClick={onCreateProject}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
            >
              <Plus className="w-4 h-4" />
              <span>Criar primeiro projeto</span>
            </button>
          )}
        </section>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredProjects.map((project) => {
            const progress = getProjectProgress(project);
            const nextStep = [...project.steps]
              .sort((a, b) => a.order - b.order)
              .find((s) => !s.completed);

            const accentRingClass =
              project.accentColor === 'emerald'
                ? 'text-emerald-600 dark:text-emerald-400'
                : project.accentColor === 'amber'
                  ? 'text-amber-600 dark:text-amber-400'
                  : project.accentColor === 'violet'
                    ? 'text-indigo-600 dark:text-indigo-400'
                    : 'text-blue-600 dark:text-blue-400';

            return (
              <button
                key={project.id}
                type="button"
                onClick={() => onSelectProject(project.id)}
                className="w-full text-left rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 hover:border-slate-300 dark:hover:border-slate-700 active:scale-[0.995] transition-all flex flex-col justify-between gap-4"
              >
                <div className="flex items-start justify-between gap-4 w-full">
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span>{project.platform}</span>
                      <span aria-hidden="true">·</span>
                      <span className={STATUS_META[project.status].textClass}>
                        {STATUS_META[project.status].label}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">
                        {formatShortDate(project.targetDate)}
                      </span>
                    </div>

                    <h2 className="text-lg font-bold text-slate-900 dark:text-white tracking-tight">
                      {project.name}
                    </h2>

                    <p className="text-sm text-slate-600 dark:text-slate-300 line-clamp-2 leading-relaxed">
                      {project.summaryGoal}
                    </p>
                  </div>

                  <ProgressRing
                    percent={progress.percent}
                    size={50}
                    strokeWidth={4.5}
                    accentClass={accentRingClass}
                  />
                </div>

                <div className="w-full pt-3.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    {nextStep ? (
                      <div className="text-xs text-slate-600 dark:text-slate-300 truncate">
                        <span className="font-semibold text-slate-900 dark:text-white">
                          Próximo passo:{' '}
                        </span>
                        {nextStep.title}
                      </div>
                    ) : (
                      <div className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                        Passos principais concluídos
                      </div>
                    )}
                    <div className="mt-1 text-xs font-mono tabular-nums text-slate-400">
                      {progress.subProjectCount} subprojeto(s) · {progress.folderCount} pasta(s) ·{' '}
                      {progress.completedSteps}/{progress.totalSteps} passos
                    </div>
                  </div>

                  <ChevronRight className="w-5 h-5 text-slate-400 shrink-0" />
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
