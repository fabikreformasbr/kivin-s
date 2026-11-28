export type Priority = 'alta' | 'media' | 'baixa';

export type ProjectStatus = 'planejando' | 'em_andamento' | 'concluido';

export type AppPlatform =
  | 'Android Nativo'
  | 'Android + PWA'
  | 'Multiplataforma'
  | 'Web App';

export type NavigationTab = 'projetos' | 'prioridades' | 'lembretes' | 'ajustes';

export type ThemeMode = 'light' | 'dark';

export interface ProjectGoal {
  id: string;
  title: string;
  completed: boolean;
}

export interface ProjectFolder {
  id: string;
  name: string;
}

export interface ProjectStep {
  id: string;
  title: string;
  notes?: string;
  priority: Priority;
  completed: boolean;
  todayFocus: boolean;
  order: number;
  folderId?: string;
}

export interface AppProject {
  id: string;
  name: string;
  summaryGoal: string;
  platform: AppPlatform;
  targetDate?: string;
  accentColor: 'blue' | 'emerald' | 'amber' | 'violet';
  status: ProjectStatus;
  goals: ProjectGoal[];
  folders: ProjectFolder[];
  steps: ProjectStep[];
  subProjects: AppProject[];
  createdAt: string;
  updatedAt: string;
}

export interface DailyReminder {
  id: string;
  title: string;
  time: string; // "HH:MM" 24h
  days: number[]; // 0 (Dom) .. 6 (Sab)
  projectId: string | 'all';
  onlyHighPriority: boolean;
  enabled: boolean;
  lastTriggeredKey?: string;
}

export interface StarterTemplate {
  id: string;
  name: string;
  description: string;
  defaultGoals: string[];
  defaultFolders: string[];
  defaultSteps: Array<{
    title: string;
    notes: string;
    priority: Priority;
    folderIndex?: number;
  }>;
}
