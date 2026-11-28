import {createClient, SupabaseClient} from '@supabase/supabase-js';
import {AppProject, DailyReminder, ThemeMode} from '../types';
import {createId, normalizeProject} from '../utils/helpers';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export function isSupabaseConfigured(): boolean {
  return Boolean(
    supabaseUrl &&
      supabaseAnonKey &&
      supabaseUrl.startsWith('http') &&
      !supabaseUrl.includes('YOUR_SUPABASE') &&
      !supabaseAnonKey.includes('YOUR_SUPABASE')
  );
}

export const supabase: SupabaseClient | null = isSupabaseConfigured()
  ? createClient(supabaseUrl!, supabaseAnonKey!, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    })
  : null;

const WORKSPACE_ID_KEY = 'kivinsapp_workspace_id_v1';

export function getOrCreateWorkspaceId(): string {
  if (typeof window === 'undefined') return '';
  try {
    const existing = window.localStorage.getItem(WORKSPACE_ID_KEY);
    if (existing && existing.trim()) {
      return existing.trim();
    }
    const newId = createId('ws');
    window.localStorage.setItem(WORKSPACE_ID_KEY, newId);
    return newId;
  } catch {
    return createId('ws');
  }
}

export interface SupabaseAppData {
  userName: string | null;
  theme: ThemeMode | null;
  projects: AppProject[] | null;
  reminders: DailyReminder[] | null;
}

export async function loadAppDataFromSupabase(
  workspaceId: string
): Promise<SupabaseAppData | null> {
  if (!supabase || !workspaceId) return null;

  try {
    const [profileRes, projectsRes, remindersRes] = await Promise.all([
      supabase
        .from('app_profiles')
        .select('user_name, theme')
        .eq('id', workspaceId)
        .maybeSingle(),
      supabase
        .from('app_projects')
        .select('*')
        .eq('workspace_id', workspaceId)
        .order('sort_order', {ascending: true}),
      supabase
        .from('app_daily_reminders')
        .select('*')
        .eq('workspace_id', workspaceId)
        .order('created_at', {ascending: true}),
    ]);

    if (profileRes.error && projectsRes.error && remindersRes.error) {
      return null;
    }

    const userName =
      profileRes.data && typeof profileRes.data.user_name === 'string'
        ? profileRes.data.user_name.trim()
        : null;

    const theme =
      profileRes.data &&
      (profileRes.data.theme === 'dark' || profileRes.data.theme === 'light')
        ? (profileRes.data.theme as ThemeMode)
        : null;

    const projects: AppProject[] | null =
      !projectsRes.error && Array.isArray(projectsRes.data)
        ? projectsRes.data.map((row) =>
            normalizeProject({
              id: String(row.id),
              name: String(row.name),
              summaryGoal: String(row.summary_goal ?? ''),
              platform: row.platform ?? 'Android Nativo',
              targetDate: row.target_date ?? undefined,
              accentColor: row.accent_color ?? 'blue',
              status: row.status ?? 'planejando',
              goals: Array.isArray(row.goals) ? row.goals : [],
              folders: Array.isArray(row.folders) ? row.folders : [],
              steps: Array.isArray(row.steps) ? row.steps : [],
              subProjects: Array.isArray(row.sub_projects) ? row.sub_projects : [],
              createdAt: String(row.created_at ?? new Date().toISOString()),
              updatedAt: String(row.updated_at ?? new Date().toISOString()),
            })
          )
        : null;

    const reminders: DailyReminder[] | null =
      !remindersRes.error && Array.isArray(remindersRes.data)
        ? remindersRes.data.map((row) => ({
            id: String(row.id),
            title: String(row.title),
            time: String(row.time ?? '09:00'),
            days: Array.isArray(row.days) ? row.days.map(Number) : [1, 2, 3, 4, 5],
            projectId: String(row.project_id ?? 'all'),
            onlyHighPriority: Boolean(row.only_high_priority),
            enabled: Boolean(row.enabled),
            lastTriggeredKey: row.last_triggered_key ?? undefined,
          }))
        : null;

    return {userName, theme, projects, reminders};
  } catch {
    return null;
  }
}

export async function saveUserSettingsToSupabase(
  workspaceId: string,
  userName: string,
  theme: ThemeMode
): Promise<boolean> {
  if (!supabase || !workspaceId || !userName.trim()) return false;

  try {
    const {error} = await supabase.from('app_profiles').upsert(
      {
        id: workspaceId,
        user_name: userName.trim(),
        theme,
        updated_at: new Date().toISOString(),
      },
      {onConflict: 'id'}
    );
    return !error;
  } catch {
    return false;
  }
}

export async function saveProjectsToSupabase(
  workspaceId: string,
  projects: AppProject[]
): Promise<boolean> {
  if (!supabase || !workspaceId) return false;

  try {
    const existingRes = await supabase
      .from('app_projects')
      .select('id')
      .eq('workspace_id', workspaceId);

    const currentIds = new Set(projects.map((p) => p.id));
    const removedIds = (existingRes.data ?? [])
      .map((row) => String(row.id))
      .filter((id) => !currentIds.has(id));

    if (removedIds.length > 0) {
      await supabase
        .from('app_projects')
        .delete()
        .eq('workspace_id', workspaceId)
        .in('id', removedIds);
    }

    if (projects.length === 0) return true;

    const rows = projects.map((p, index) => ({
      id: p.id,
      workspace_id: workspaceId,
      name: p.name,
      summary_goal: p.summaryGoal,
      platform: p.platform,
      target_date: p.targetDate ?? null,
      accent_color: p.accentColor,
      status: p.status,
      goals: p.goals,
      folders: p.folders,
      steps: p.steps,
      sub_projects: p.subProjects,
      sort_order: index,
      created_at: p.createdAt,
      updated_at: p.updatedAt,
    }));

    const {error} = await supabase
      .from('app_projects')
      .upsert(rows, {onConflict: 'id'});
    return !error;
  } catch {
    return false;
  }
}

export async function saveRemindersToSupabase(
  workspaceId: string,
  reminders: DailyReminder[]
): Promise<boolean> {
  if (!supabase || !workspaceId) return false;

  try {
    const existingRes = await supabase
      .from('app_daily_reminders')
      .select('id')
      .eq('workspace_id', workspaceId);

    const currentIds = new Set(reminders.map((r) => r.id));
    const removedIds = (existingRes.data ?? [])
      .map((row) => String(row.id))
      .filter((id) => !currentIds.has(id));

    if (removedIds.length > 0) {
      await supabase
        .from('app_daily_reminders')
        .delete()
        .eq('workspace_id', workspaceId)
        .in('id', removedIds);
    }

    if (reminders.length === 0) return true;

    const rows = reminders.map((r) => ({
      id: r.id,
      workspace_id: workspaceId,
      title: r.title,
      time: r.time,
      days: r.days,
      project_id: r.projectId,
      only_high_priority: r.onlyHighPriority,
      enabled: r.enabled,
      last_triggered_key: r.lastTriggeredKey ?? null,
      updated_at: new Date().toISOString(),
    }));

    const {error} = await supabase
      .from('app_daily_reminders')
      .upsert(rows, {onConflict: 'id'});
    return !error;
  } catch {
    return false;
  }
}
