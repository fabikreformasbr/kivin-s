import {useCallback, useEffect, useRef, useState} from 'react';
import {
  Bell,
  FolderKanban,
  ListChecks,
  Plus,
  Settings,
  X,
} from 'lucide-react';
import {AIAssistantSheet} from './components/AIAssistantSheet';
import {OfflineIndicator} from './components/OfflineIndicator';
import {PrioritiesView} from './components/PrioritiesView';
import {ProjectDetailView} from './components/ProjectDetailView';
import {ProjectFormSheet} from './components/ProjectFormSheet';
import {ProjectsHomeView} from './components/ProjectsHomeView';
import {PWAInstallButton} from './components/PWAInstallButton';
import {RemindersView} from './components/RemindersView';
import {SettingsView} from './components/SettingsView';
import {WelcomeNameScreen} from './components/WelcomeNameScreen';
import {INITIAL_PROJECTS, INITIAL_REMINDERS} from './data/starterData';
import {useDailyReminders} from './hooks/useDailyReminders';
import {
  getOrCreateWorkspaceId,
  isSupabaseConfigured,
  loadAppDataFromSupabase,
  saveProjectsToSupabase,
  saveRemindersToSupabase,
  saveUserSettingsToSupabase,
} from './lib/supabase';
import {
  AppProject,
  DailyReminder,
  NavigationTab,
  Priority,
  ThemeMode,
} from './types';
import {
  AICreateStructureResponse,
  materializeAIDraftProject,
} from './utils/aiTasks';
import {
  createId,
  deleteProjectByPath,
  findProjectByPath,
  flattenProjectNodes,
  getTrailByPath,
  normalizeProject,
  updateProjectByIdDeep,
  updateProjectByPath,
} from './utils/helpers';

export default function App() {
  const [workspaceId] = useState<string>(() => getOrCreateWorkspaceId());
  const [isLoadingData, setIsLoadingData] = useState<boolean>(isSupabaseConfigured);
  const [userName, setUserName] = useState<string>('');
  const [projects, setProjects] = useState<AppProject[]>(() =>
    INITIAL_PROJECTS.map(normalizeProject)
  );
  const [reminders, setReminders] = useState<DailyReminder[]>(INITIAL_REMINDERS);
  const [theme, setTheme] = useState<ThemeMode>('light');

  const [activeTab, setActiveTab] = useState<NavigationTab>('projetos');
  const [selectedPath, setSelectedPath] = useState<string[]>([]);
  const [projectSheetOpen, setProjectSheetOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<AppProject | null>(null);
  const [creatingParentPath, setCreatingParentPath] = useState<string[] | null>(null);
  const [aiSheetOpen, setAiSheetOpen] = useState(false);

  const initialLoadCompleteRef = useRef(!isSupabaseConfigured());

  // Carrega perfil, projetos, prioridades, tarefas e lembretes diretamente do Supabase
  useEffect(() => {
    if (!isSupabaseConfigured() || !workspaceId) {
      initialLoadCompleteRef.current = true;
      setIsLoadingData(false);
      return;
    }

    let cancelled = false;
    loadAppDataFromSupabase(workspaceId)
      .then((data) => {
        if (cancelled) return;
        if (data) {
          if (data.userName) {
            setUserName(data.userName);
          }
          if (data.theme) {
            setTheme(data.theme);
          }
          if (data.projects && data.projects.length > 0) {
            setProjects(data.projects);
          }
          if (data.reminders && data.reminders.length > 0) {
            setReminders(data.reminders);
          }
        }
      })
      .finally(() => {
        if (!cancelled) {
          initialLoadCompleteRef.current = true;
          setIsLoadingData(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [workspaceId]);

  // Aplica o tema no documento e salva configurações no Supabase
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }

    if (initialLoadCompleteRef.current && workspaceId && userName.trim()) {
      void saveUserSettingsToSupabase(workspaceId, userName, theme);
    }
  }, [theme, workspaceId, userName]);

  // Salva projetos, subprojetos, pastas, objetivos e tarefas no Supabase
  useEffect(() => {
    if (!initialLoadCompleteRef.current || !workspaceId || !userName.trim()) return;
    void saveProjectsToSupabase(workspaceId, projects);
  }, [projects, workspaceId, userName]);

  // Salva lembretes diários no Supabase
  useEffect(() => {
    if (!initialLoadCompleteRef.current || !workspaceId || !userName.trim()) return;
    void saveRemindersToSupabase(workspaceId, reminders);
  }, [reminders, workspaceId, userName]);

  const handleMarkReminderTriggered = useCallback((reminderId: string, dateKey: string) => {
    setReminders((prev) =>
      prev.map((r) => (r.id === reminderId ? {...r, lastTriggeredKey: dateKey} : r))
    );
  }, []);

  const {
    permission,
    requestPermission,
    triggerTestReminder,
    activeAlert,
    dismissAlert,
  } = useDailyReminders(reminders, projects, handleMarkReminderTriggered);

  const selectedTrail = getTrailByPath(projects, selectedPath);
  const selectedProject = findProjectByPath(projects, selectedPath);

  const openCreateRootProject = () => {
    setEditingProject(null);
    setCreatingParentPath(null);
    setProjectSheetOpen(true);
  };

  const openCreateSubProject = () => {
    setEditingProject(null);
    setCreatingParentPath(selectedPath);
    setProjectSheetOpen(true);
  };

  const handleSaveProject = (project: AppProject) => {
    if (editingProject) {
      setProjects((prev) =>
        updateProjectByPath(prev, selectedPath, () => project)
      );
      return;
    }

    if (creatingParentPath && creatingParentPath.length > 0) {
      setProjects((prev) =>
        updateProjectByPath(prev, creatingParentPath, (parent) => ({
          ...parent,
          subProjects: [...parent.subProjects, project],
        }))
      );
      setSelectedPath([...creatingParentPath, project.id]);
      setActiveTab('projetos');
      return;
    }

    setProjects((prev) => [project, ...prev]);
    setSelectedPath([project.id]);
    setActiveTab('projetos');
  };

  const handleApplyAIStructure = (res: AICreateStructureResponse) => {
    if (res.action === 'add_to_project' && res.targetProjectId) {
      const targetNode = flattenProjectNodes(projects).find(
        (n) => n.project.id === res.targetProjectId
      );
      if (targetNode) {
        const materialized = materializeAIDraftProject(res.project, true);
        setProjects((prev) =>
          updateProjectByPath(prev, targetNode.pathIds, (existing) => {
            const mergedFolders = [...existing.folders];
            const folderByLower = new Map<string, string>();
            mergedFolders.forEach((f) => folderByLower.set(f.name.toLowerCase(), f.id));

            materialized.folders.forEach((f) => {
              if (!folderByLower.has(f.name.toLowerCase())) {
                mergedFolders.push(f);
                folderByLower.set(f.name.toLowerCase(), f.id);
              }
            });

            const existingFolderNameById = new Map<string, string>();
            materialized.folders.forEach((f) => existingFolderNameById.set(f.id, f.name));

            const addedSteps = materialized.steps.map((s, idx) => {
              const fname = s.folderId ? existingFolderNameById.get(s.folderId) : undefined;
              const targetFolderId = fname
                ? folderByLower.get(fname.toLowerCase())
                : undefined;
              return {
                ...s,
                id: createId('step'),
                order: existing.steps.length + idx,
                folderId: targetFolderId,
              };
            });

            const addedGoals = materialized.goals.map((g) => ({
              ...g,
              id: createId('goal'),
            }));

            return {
              ...existing,
              goals: [...existing.goals, ...addedGoals],
              folders: mergedFolders,
              steps: [...existing.steps, ...addedSteps],
              subProjects: [...existing.subProjects, ...materialized.subProjects],
            };
          })
        );
        setSelectedPath(targetNode.pathIds);
        setActiveTab('projetos');
        return;
      }
    }

    const newProject = materializeAIDraftProject(res.project, false);
    setProjects((prev) => [newProject, ...prev]);
    setSelectedPath([newProject.id]);
    setActiveTab('projetos');
  };

  const handleDeleteCurrentProject = () => {
    if (selectedPath.length === 0) return;
    setProjects((prev) => deleteProjectByPath(prev, selectedPath));
    setSelectedPath((prev) => prev.slice(0, -1));
  };

  const handleUpdateCurrentProject = (updated: AppProject) => {
    setProjects((prev) =>
      updateProjectByPath(prev, selectedPath, () => updated)
    );
  };

  const handleToggleStepFromPriorities = (projectId: string, stepId: string) => {
    setProjects((prev) =>
      updateProjectByIdDeep(prev, projectId, (p) => ({
        ...p,
        steps: p.steps.map((s) =>
          s.id === stepId ? {...s, completed: !s.completed} : s
        ),
      }))
    );
  };

  const handleToggleFocusFromPriorities = (projectId: string, stepId: string) => {
    setProjects((prev) =>
      updateProjectByIdDeep(prev, projectId, (p) => ({
        ...p,
        steps: p.steps.map((s) =>
          s.id === stepId ? {...s, todayFocus: !s.todayFocus} : s
        ),
      }))
    );
  };

  const handleChangePriorityFromPriorities = (
    projectId: string,
    stepId: string,
    priority: Priority
  ) => {
    setProjects((prev) =>
      updateProjectByIdDeep(prev, projectId, (p) => ({
        ...p,
        steps: p.steps.map((s) => (s.id === stepId ? {...s, priority} : s)),
      }))
    );
  };

  const handleSaveReminder = (reminder: DailyReminder) => {
    setReminders((prev) => {
      const exists = prev.some((r) => r.id === reminder.id);
      if (exists) {
        return prev.map((r) => (r.id === reminder.id ? reminder : r));
      }
      return [reminder, ...prev];
    });
  };

  const handleDeleteReminder = (id: string) => {
    setReminders((prev) => prev.filter((r) => r.id !== id));
  };

  const handleToggleReminder = (id: string) => {
    setReminders((prev) =>
      prev.map((r) => (r.id === id ? {...r, enabled: !r.enabled} : r))
    );
  };

  const navItems: Array<{
    id: NavigationTab;
    label: string;
    icon: typeof FolderKanban;
  }> = [
    {id: 'projetos', label: 'Projetos', icon: FolderKanban},
    {id: 'prioridades', label: 'Prioridades', icon: ListChecks},
    {id: 'lembretes', label: 'Lembretes', icon: Bell},
    {id: 'ajustes', label: 'Ajustes', icon: Settings},
  ];

  const handleSelectNav = (tab: NavigationTab) => {
    setActiveTab(tab);
    if (tab !== 'projetos') {
      setSelectedPath([]);
    }
  };

  const parentTrailNamesForSheet = creatingParentPath
    ? getTrailByPath(projects, creatingParentPath).map((p) => p.name)
    : [];

  if (isLoadingData) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex items-center justify-center px-4">
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Carregando seus projetos...
        </p>
      </div>
    );
  }

  if (!userName.trim()) {
    return (
      <>
        <WelcomeNameScreen
          onSaveName={(name) => {
            setUserName(name);
            if (workspaceId) {
              void saveUserSettingsToSupabase(workspaceId, name, theme);
              void saveProjectsToSupabase(workspaceId, projects);
              void saveRemindersToSupabase(workspaceId, reminders);
            }
          }}
        />
        <OfflineIndicator />
      </>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col">
      {/* Top Navigation Bar */}
      <header className="sticky top-0 z-30 h-14 lg:h-16 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 pt-safe">
        <div className="max-w-6xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => {
              setActiveTab('projetos');
              setSelectedPath([]);
            }}
            className="font-display text-base sm:text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap truncate max-w-[210px] sm:max-w-none shrink-0"
          >
            Kivin's Gerenciador de Tarefas de App
          </button>

          <nav
            aria-label="Navegação principal"
            className="hidden lg:flex items-center gap-6 text-sm font-medium"
          >
            {navItems.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectNav(item.id)}
                  className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                    isActive
                      ? 'border-blue-600 text-slate-900 dark:text-white font-semibold'
                      : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <PWAInstallButton variant="compact" />
            <button
              type="button"
              onClick={openCreateRootProject}
              className="hidden sm:inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-slate-900 dark:bg-white px-3.5 py-2 text-xs font-semibold text-white dark:text-slate-900 hover:opacity-90 transition-opacity whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Criar App</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-5 sm:py-8 pb-24 lg:pb-12">
        {activeAlert && (
          <div
            role="alert"
            className="mb-6 rounded-2xl border border-blue-200 dark:border-blue-900 bg-blue-50 dark:bg-blue-950/50 p-4 flex items-start justify-between gap-4"
          >
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0">
                <Bell className="w-4 h-4" />
              </div>
              <div>
                <div className="flex items-center gap-2 text-xs text-blue-700 dark:text-blue-300 font-mono tabular-nums">
                  <span>Lembrete diário</span>
                  <span aria-hidden="true">·</span>
                  <span>{activeAlert.time}</span>
                </div>
                <div className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-white">
                  {activeAlert.title}
                </div>
                <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                  {activeAlert.body}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={dismissAlert}
              aria-label="Dispensar lembrete"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-blue-100 dark:hover:bg-blue-900/50"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {activeTab === 'projetos' && (
          <>
            {selectedProject ? (
              <ProjectDetailView
                project={selectedProject}
                trail={selectedTrail}
                onNavigateRoot={() => setSelectedPath([])}
                onNavigateDepth={(depthIdx) =>
                  setSelectedPath((prev) => prev.slice(0, depthIdx + 1))
                }
                onOpenSubProject={(subId) =>
                  setSelectedPath((prev) => [...prev, subId])
                }
                onCreateSubProject={openCreateSubProject}
                onEditProject={(proj) => {
                  setEditingProject(proj);
                  setCreatingParentPath(null);
                  setProjectSheetOpen(true);
                }}
                onDeleteProject={handleDeleteCurrentProject}
                onUpdateProject={handleUpdateCurrentProject}
              />
            ) : (
              <ProjectsHomeView
                userName={userName}
                projects={projects}
                onCreateProject={openCreateRootProject}
                onOpenAIAssistant={() => setAiSheetOpen(true)}
                onSelectProject={(id) => setSelectedPath([id])}
              />
            )}
          </>
        )}

        {activeTab === 'prioridades' && (
          <PrioritiesView
            projects={projects}
            onToggleStep={handleToggleStepFromPriorities}
            onToggleFocus={handleToggleFocusFromPriorities}
            onChangePriority={handleChangePriorityFromPriorities}
            onOpenProjectPath={(pathIds) => {
              setSelectedPath(pathIds);
              setActiveTab('projetos');
            }}
          />
        )}

        {activeTab === 'lembretes' && (
          <RemindersView
            reminders={reminders}
            projects={projects}
            permission={permission}
            onRequestPermission={requestPermission}
            onTestNotification={triggerTestReminder}
            onSaveReminder={handleSaveReminder}
            onDeleteReminder={handleDeleteReminder}
            onToggleReminder={handleToggleReminder}
          />
        )}

        {activeTab === 'ajustes' && (
          <SettingsView
            userName={userName}
            onUpdateUserName={(name) => setUserName(name)}
            theme={theme}
            onToggleTheme={() =>
              setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))
            }
            projects={projects}
            reminders={reminders}
            onImportBackup={(nextProjects, nextReminders) => {
              setProjects(nextProjects.map(normalizeProject));
              setReminders(nextReminders);
              setSelectedPath([]);
            }}
            onResetDemo={() => {
              setProjects(INITIAL_PROJECTS.map(normalizeProject));
              setReminders(INITIAL_REMINDERS);
              setSelectedPath([]);
            }}
            onClearAll={() => {
              setProjects([]);
              setReminders([]);
              setSelectedPath([]);
            }}
          />
        )}
      </main>

      {/* Bottom Tab Bar */}
      <nav
        aria-label="Menu inferior"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 pb-safe"
      >
        <div className="grid grid-cols-4 h-16 items-center">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectNav(item.id)}
                className={`min-h-[44px] flex flex-col items-center justify-center gap-1 transition-colors ${
                  active
                    ? 'text-blue-600 dark:text-blue-400'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <Icon className={`w-5 h-5 ${active ? 'stroke-[2.25]' : 'stroke-[1.75]'}`} />
                <span className="text-[11px] font-medium tracking-tight leading-none whitespace-nowrap">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Bottom Sheet / Modal de Criação e Edição de Projeto ou Subprojeto */}
      <ProjectFormSheet
        isOpen={projectSheetOpen}
        initialProject={editingProject}
        parentTrailNames={parentTrailNamesForSheet}
        onClose={() => setProjectSheetOpen(false)}
        onSave={handleSaveProject}
      />

      <AIAssistantSheet
        isOpen={aiSheetOpen}
        projects={projects}
        onClose={() => setAiSheetOpen(false)}
        onApplyStructure={handleApplyAIStructure}
      />

      <OfflineIndicator />
    </div>
  );
}
