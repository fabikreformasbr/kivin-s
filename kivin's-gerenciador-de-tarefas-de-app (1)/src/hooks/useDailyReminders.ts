import {useCallback, useEffect, useState} from 'react';
import {AppProject, DailyReminder} from '../types';
import {flattenProjectNodes} from '../utils/helpers';

export type NotificationSupportState = 'granted' | 'denied' | 'default' | 'unsupported';

export interface ActiveReminderAlert {
  id: string;
  title: string;
  body: string;
  time: string;
}

function getPermissionState(): NotificationSupportState {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

async function dispatchSystemNotification(title: string, body: string) {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && 'showNotification' in reg) {
        await reg.showNotification(title, {
          body,
          icon: '/pwa-192x192.png',
          badge: '/pwa-192x192.png',
          tag: 'forjaapp-daily-reminder',
        });
        return;
      }
    }
    new Notification(title, {
      body,
      icon: '/pwa-192x192.png',
    });
  } catch {
    // Silencioso caso o navegador bloqueie notificações em contexto restrito
  }
}

export function useDailyReminders(
  reminders: DailyReminder[],
  projects: AppProject[],
  onMarkTriggered: (reminderId: string, dateKey: string) => void
) {
  const [permission, setPermission] = useState<NotificationSupportState>(getPermissionState);
  const [activeAlert, setActiveAlert] = useState<ActiveReminderAlert | null>(null);

  const requestPermission = useCallback(async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setPermission('unsupported');
      return 'unsupported' as const;
    }
    try {
      const result = await Notification.requestPermission();
      setPermission(result);
      return result;
    } catch {
      return getPermissionState();
    }
  }, []);

  const buildReminderSummary = useCallback(
    (reminder: DailyReminder) => {
      const allNodes = flattenProjectNodes(projects);
      const targetNodes =
        reminder.projectId === 'all'
          ? allNodes
          : allNodes.filter((n) => n.pathIds.includes(reminder.projectId));

      const pendingSteps = targetNodes.flatMap((n) =>
        n.project.steps.filter(
          (s) => !s.completed && (!reminder.onlyHighPriority || s.priority === 'alta')
        )
      );

      if (pendingSteps.length === 0) {
        return 'Nenhuma tarefa pendente para este filtro. Bom momento para revisar seus objetivos.';
      }

      const nextStep = pendingSteps[0];
      return `${pendingSteps.length} tarefa(s) pendente(s). Próximo passo: ${nextStep.title}`;
    },
    [projects]
  );

  const triggerTestReminder = useCallback(
    async (reminder?: DailyReminder) => {
      const allNodes = flattenProjectNodes(projects);
      const highPending = allNodes.reduce(
        (acc, n) =>
          acc + n.project.steps.filter((s) => !s.completed && s.priority === 'alta').length,
        0
      );

      const title = reminder ? reminder.title : "Lembrete diário do Kivin's App";
      const body = reminder
        ? buildReminderSummary(reminder)
        : `Você tem ${highPending} passo(s) de alta prioridade aguardando hoje.`;

      setActiveAlert({
        id: `test-${Date.now()}`,
        title,
        body,
        time: new Intl.DateTimeFormat('pt-BR', {
          hour: '2-digit',
          minute: '2-digit',
        }).format(new Date()),
      });

      await dispatchSystemNotification(`Kivin's App: ${title}`, body);
    },
    [buildReminderSummary, projects]
  );

  useEffect(() => {
    const checkReminders = () => {
      const now = new Date();
      const currentDay = now.getDay();
      const hh = String(now.getHours()).padStart(2, '0');
      const mm = String(now.getMinutes()).padStart(2, '0');
      const currentTime = `${hh}:${mm}`;
      const todayKey = `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}-${currentTime}`;

      reminders.forEach((reminder) => {
        if (!reminder.enabled) return;
        if (!reminder.days.includes(currentDay)) return;
        if (reminder.time !== currentTime) return;
        if (reminder.lastTriggeredKey === todayKey) return;

        const body = buildReminderSummary(reminder);
        onMarkTriggered(reminder.id, todayKey);
        setActiveAlert({
          id: reminder.id,
          title: reminder.title,
          body,
          time: currentTime,
        });
        void dispatchSystemNotification(`Kivin's App: ${reminder.title}`, body);
      });
    };

    checkReminders();
    const interval = window.setInterval(checkReminders, 15000);
    return () => window.clearInterval(interval);
  }, [reminders, buildReminderSummary, onMarkTriggered]);

  const dismissAlert = useCallback(() => {
    setActiveAlert(null);
  }, []);

  return {
    permission,
    requestPermission,
    triggerTestReminder,
    activeAlert,
    dismissAlert,
  };
}
