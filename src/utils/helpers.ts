import {AppProject, DailyReminder, Priority, ProjectStatus} from '../types';

export function createId(prefix = 'id'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export const PRIORITY_META: Record<
  Priority,
  {
    label: string;
    shortLabel: string;
    textClass: string;
    surfaceClass: string;
    orderRank: number;
  }
> = {
  alta: {
    label: 'Alta prioridade',
    shortLabel: 'Alta',
    textClass: 'text-rose-700 dark:text-rose-400',
    surfaceClass: 'bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-900/60',
    orderRank: 0,
  },
  media: {
    label: 'Média prioridade',
    shortLabel: 'Média',
    textClass: 'text-amber-700 dark:text-amber-400',
    surfaceClass: 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-900/50',
    orderRank: 1,
  },
  baixa: {
    label: 'Baixa prioridade',
    shortLabel: 'Baixa',
    textClass: 'text-emerald-700 dark:text-emerald-400',
    surfaceClass: 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900/50',
    orderRank: 2,
  },
};

export const STATUS_META: Record<ProjectStatus, {label: string; textClass: string}> = {
  planejando: {
    label: 'Planejando',
    textClass: 'text-slate-600 dark:text-slate-400',
  },
  em_andamento: {
    label: 'Em andamento',
    textClass: 'text-blue-700 dark:text-blue-400',
  },
  concluido: {
    label: 'Concluído',
    textClass: 'text-emerald-700 dark:text-emerald-400',
  },
};

export const WEEKDAYS_SHORT = [
  {value: 0, label: 'Dom', letter: 'D'},
  {value: 1, label: 'Seg', letter: 'S'},
  {value: 2, label: 'Ter', letter: 'T'},
  {value: 3, label: 'Qua', letter: 'Q'},
  {value: 4, label: 'Qui', letter: 'Q'},
  {value: 5, label: 'Sex', letter: 'S'},
  {value: 6, label: 'Sáb', letter: 'S'},
];

export function formatShortDate(dateStr?: string): string {
  if (!dateStr) return 'Sem prazo';
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return dateStr;
  const date = new Date(y, m - 1, d);
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: 'short',
  }).format(date);
}

export function normalizeProject(raw: AppProject): AppProject {
  return {
    ...raw,
    goals: Array.isArray(raw.goals) ? raw.goals : [],
    folders: Array.isArray(raw.folders) ? raw.folders : [],
    steps: Array.isArray(raw.steps) ? raw.steps : [],
    subProjects: Array.isArray(raw.subProjects)
      ? raw.subProjects.map(normalizeProject)
      : [],
  };
}

export function computeStatusFromProject(project: AppProject): ProjectStatus {
  const ownSteps = project.steps;
  const ownGoals = project.goals;
  const subs = project.subProjects;

  const hasAnyItem = ownSteps.length > 0 || ownGoals.length > 0 || subs.length > 0;
  if (!hasAnyItem) return 'planejando';

  const allOwnGoalsDone = ownGoals.every((g) => g.completed);
  const allOwnStepsDone = ownSteps.every((s) => s.completed);
  const allSubsDone = subs.every((sub) => computeStatusFromProject(sub) === 'concluido');

  const anyStarted =
    ownGoals.some((g) => g.completed) ||
    ownSteps.some((s) => s.completed) ||
    subs.some((sub) => computeStatusFromProject(sub) !== 'planejando');

  if (
    allOwnGoalsDone &&
    allOwnStepsDone &&
    allSubsDone &&
    (ownSteps.length > 0 || ownGoals.length > 0 || subs.length > 0)
  ) {
    return 'concluido';
  }
  return anyStarted ? 'em_andamento' : 'planejando';
}

export function getProjectProgress(project: AppProject): {
  completedSteps: number;
  totalSteps: number;
  completedGoals: number;
  totalGoals: number;
  subProjectCount: number;
  folderCount: number;
  percent: number;
} {
  let totalSteps = project.steps.length;
  let completedSteps = project.steps.filter((s) => s.completed).length;
  let totalGoals = project.goals.length;
  let completedGoals = project.goals.filter((g) => g.completed).length;
  let subProjectCount = project.subProjects.length;
  let folderCount = project.folders.length;

  project.subProjects.forEach((sub) => {
    const subProg = getProjectProgress(sub);
    totalSteps += subProg.totalSteps;
    completedSteps += subProg.completedSteps;
    totalGoals += subProg.totalGoals;
    completedGoals += subProg.completedGoals;
    subProjectCount += subProg.subProjectCount;
    folderCount += subProg.folderCount;
  });

  const totalItems = totalSteps + totalGoals;
  const completedItems = completedSteps + completedGoals;
  const percent = totalItems === 0 ? 0 : Math.round((completedItems / totalItems) * 100);

  return {
    completedSteps,
    totalSteps,
    completedGoals,
    totalGoals,
    subProjectCount,
    folderCount,
    percent,
  };
}

export interface FlattenedProjectNode {
  project: AppProject;
  pathIds: string[];
  trailNames: string[];
  depth: number;
}

export function flattenProjectNodes(
  projects: AppProject[],
  parentIds: string[] = [],
  parentNames: string[] = []
): FlattenedProjectNode[] {
  const result: FlattenedProjectNode[] = [];
  projects.forEach((project) => {
    const pathIds = [...parentIds, project.id];
    const trailNames = [...parentNames, project.name];
    result.push({
      project,
      pathIds,
      trailNames,
      depth: parentIds.length,
    });
    if (project.subProjects.length > 0) {
      result.push(...flattenProjectNodes(project.subProjects, pathIds, trailNames));
    }
  });
  return result;
}

export function getTrailByPath(projects: AppProject[], pathIds: string[]): AppProject[] {
  const trail: AppProject[] = [];
  let currentList = projects;
  for (const id of pathIds) {
    const found = currentList.find((p) => p.id === id);
    if (!found) break;
    trail.push(found);
    currentList = found.subProjects;
  }
  return trail;
}

export function findProjectByPath(
  projects: AppProject[],
  pathIds: string[]
): AppProject | null {
  if (pathIds.length === 0) return null;
  const trail = getTrailByPath(projects, pathIds);
  return trail.length === pathIds.length ? trail[trail.length - 1] : null;
}

export function updateProjectByPath(
  projects: AppProject[],
  pathIds: string[],
  updater: (target: AppProject) => AppProject
): AppProject[] {
  if (pathIds.length === 0) return projects;
  const [head, ...rest] = pathIds;
  return projects.map((item) => {
    if (item.id !== head) return item;
    if (rest.length === 0) {
      const updated = updater(item);
      return {
        ...updated,
        status: computeStatusFromProject(updated),
        updatedAt: new Date().toISOString(),
      };
    }
    const updatedSubs = updateProjectByPath(item.subProjects, rest, updater);
    const nextItem = {
      ...item,
      subProjects: updatedSubs,
      updatedAt: new Date().toISOString(),
    };
    return {
      ...nextItem,
      status: computeStatusFromProject(nextItem),
    };
  });
}

export function deleteProjectByPath(
  projects: AppProject[],
  pathIds: string[]
): AppProject[] {
  if (pathIds.length === 0) return projects;
  if (pathIds.length === 1) {
    return projects.filter((p) => p.id !== pathIds[0]);
  }
  const [head, ...rest] = pathIds;
  return projects.map((item) => {
    if (item.id !== head) return item;
    const updatedSubs = deleteProjectByPath(item.subProjects, rest);
    const nextItem = {
      ...item,
      subProjects: updatedSubs,
      updatedAt: new Date().toISOString(),
    };
    return {
      ...nextItem,
      status: computeStatusFromProject(nextItem),
    };
  });
}

export function updateProjectByIdDeep(
  projects: AppProject[],
  targetId: string,
  updater: (target: AppProject) => AppProject
): AppProject[] {
  return projects.map((item) => {
    if (item.id === targetId) {
      const updated = updater(item);
      return {
        ...updated,
        status: computeStatusFromProject(updated),
        updatedAt: new Date().toISOString(),
      };
    }
    if (item.subProjects.length > 0) {
      const updatedSubs = updateProjectByIdDeep(item.subProjects, targetId, updater);
      if (updatedSubs !== item.subProjects) {
        const nextItem = {
          ...item,
          subProjects: updatedSubs,
          updatedAt: new Date().toISOString(),
        };
        return {
          ...nextItem,
          status: computeStatusFromProject(nextItem),
        };
      }
    }
    return item;
  });
}

export function formatReminderDays(days: number[]): string {
  if (days.length === 7) return 'Todos os dias';
  if (days.length === 0) return 'Nenhum dia';
  const sorted = [...days].sort((a, b) => a - b);
  if (sorted.join(',') === '1,2,3,4,5') return 'Seg a Sex';
  if (sorted.join(',') === '0,6') return 'Fins de semana';
  return sorted
    .map((d) => WEEKDAYS_SHORT.find((w) => w.value === d)?.label ?? '')
    .filter(Boolean)
    .join(', ');
}

export function downloadReminderICS(reminder: DailyReminder, projectName?: string): void {
  const [hourStr, minStr] = reminder.time.split(':');
  const hour = Number(hourStr) || 9;
  const min = Number(minStr) || 0;

  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hour, min, 0);
  const pad = (n: number) => String(n).padStart(2, '0');
  const dtStart = `${start.getFullYear()}${pad(start.getMonth() + 1)}${pad(start.getDate())}T${pad(hour)}${pad(min)}00`;

  const icsDays = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
  const byDay = reminder.days.map((d) => icsDays[d]).join(',') || 'MO,TU,WE,TH,FR,SA,SU';

  const description = projectName
    ? `Projeto: ${projectName}${reminder.onlyHighPriority ? ' (Somente alta prioridade)' : ''}`
    : "Lembrete diário do Kivin's Gerenciador de Tarefas de App para avançar nos seus aplicativos.";

  const content = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    "PRODID:-//Kivin's App//Lembretes Diarios//PT-BR",
    'BEGIN:VEVENT',
    `UID:${reminder.id}@kivinsapp.local`,
    `DTSTAMP:${dtStart}`,
    `DTSTART:${dtStart}`,
    `RRULE:FREQ=WEEKLY;BYDAY=${byDay}`,
    `SUMMARY:Kivin's App: ${reminder.title}`,
    `DESCRIPTION:${description}`,
    'BEGIN:VALARM',
    'TRIGGER:-PT0M',
    'ACTION:DISPLAY',
    `DESCRIPTION:${reminder.title}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');

  const blob = new Blob([content], {type: 'text/calendar;charset=utf-8'});
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `lembrete-${reminder.id}.ics`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
