import {AppPlatform, AppProject, Priority, ProjectFolder, ProjectStep} from '../types';
import {computeStatusFromProject, createId} from './helpers';

export interface AIGeneratedStep {
  title: string;
  notes: string;
  priority: Priority;
  folderName: string;
  todayFocus: boolean;
}

export interface AIGenerateResponse {
  goals: string[];
  folders: string[];
  steps: AIGeneratedStep[];
}

export interface AIProjectDraftNode {
  name: string;
  summaryGoal: string;
  platform?: AppPlatform;
  goals: string[];
  folders: string[];
  steps: AIGeneratedStep[];
  subProjects?: AIProjectDraftNode[];
}

export interface AICreateStructureResponse {
  action: 'create_project' | 'add_to_project';
  targetProjectId?: string;
  assistantNote: string;
  project: AIProjectDraftNode;
}

function isBrowserOffline(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false;
}

function capitalizePhrase(text: string): string {
  const clean = text.trim();
  if (!clean) return '';
  return clean.charAt(0).toUpperCase() + clean.slice(1);
}

function detectPlatform(text: string): AppPlatform {
  const lower = text.toLowerCase();
  if (lower.includes('pwa') || lower.includes('offline')) return 'Android + PWA';
  if (lower.includes('web')) return 'Web App';
  if (lower.includes('multiplataforma') || lower.includes('ios')) return 'Multiplataforma';
  return 'Android Nativo';
}

function buildOfflineStepsForSubject(
  subject: string,
  folders: string[],
  existingSteps: string[] = []
): AIGeneratedStep[] {
  const existingSet = new Set(existingSteps.map((s) => s.trim().toLowerCase()));
  const f0 = folders[0] || 'Planejamento e Telas';
  const f1 = folders[1] || folders[0] || 'Lógica e Dados';
  const f2 = folders[2] || folders[1] || folders[0] || 'Testes no Android';

  const candidates: AIGeneratedStep[] = [
    {
      title: `Definir fluxo principal e telas essenciais de ${subject}`,
      notes: 'Listar os campos obrigatórios e as ações principais do usuário na tela.',
      priority: 'alta',
      folderName: f0,
      todayFocus: true,
    },
    {
      title: `Criar layout responsivo mobile-first para ${subject}`,
      notes: 'Garantir botões fáceis de tocar no Android e contraste claro/escuro.',
      priority: 'alta',
      folderName: f0,
      todayFocus: true,
    },
    {
      title: `Estruturar salvamento offline local dos dados de ${subject}`,
      notes: 'Persistir alterações automaticamente no aparelho sem depender de internet.',
      priority: 'alta',
      folderName: f1,
      todayFocus: false,
    },
    {
      title: `Implementar ações de criar, editar e concluir itens em ${subject}`,
      notes: 'Validar entradas vazias e atualizar a interface em tempo real.',
      priority: 'media',
      folderName: f1,
      todayFocus: false,
    },
    {
      title: `Testar fluxo completo de ${subject} em modo avião no Android`,
      notes: 'Confirmar que o aplicativo abre, salva e exibe tudo corretamente offline.',
      priority: 'baixa',
      folderName: f2,
      todayFocus: false,
    },
  ];

  return candidates.filter((c) => !existingSet.has(c.title.toLowerCase()));
}

function generateOfflineTasks(params: {
  projectName: string;
  summaryGoal: string;
  platform: string;
  userPrompt: string;
  existingFolders?: string[];
  existingSteps?: string[];
  includeGoalsAndFolders?: boolean;
}): AIGenerateResponse {
  if (params.userPrompt.trim() && isObviouslyOffTopic(params.userPrompt)) {
    throw new Error(
      "A Kivin' IA faz apenas o que existe no aplicativo: criar e organizar projetos de apps, subprojetos, pastas, objetivos e tarefas."
    );
  }

  const subject =
    params.projectName.trim() ||
    params.userPrompt.trim().slice(0, 60) ||
    'Aplicativo';

  const folders =
    params.existingFolders && params.existingFolders.length > 0
      ? params.existingFolders
      : ['Planejamento e Telas', 'Lógica e Dados', 'Testes no Android'];

  const steps = buildOfflineStepsForSubject(
    subject,
    folders,
    params.existingSteps ?? []
  );

  const goals = params.includeGoalsAndFolders
    ? [
        `Concluir fluxo principal de ${subject} funcionando offline`,
        `Validar usabilidade em tela de celular Android`,
        `Testar salvamento local e exportar backup inicial`,
      ]
    : [];

  return {
    goals,
    folders: params.includeGoalsAndFolders ? folders : [],
    steps,
  };
}

function extractSubProjectNames(prompt: string): string[] {
  const matches: string[] = [];
  const regex = /subprojetos?\s+(?:de|para|sobre)\s+([^,.;\n]+?)(?=(?:\s+e\s+as?\s+tarefas|\s+e\s+os?\s+passos|\s+com\s+pastas|\s+com\s+subprojeto|,|\.|;|$))/gi;
  let m: RegExpExecArray | null = regex.exec(prompt);
  while (m) {
    const raw = m[1].trim();
    if (raw) {
      matches.push(capitalizePhrase(raw));
    }
    m = regex.exec(prompt);
  }
  return Array.from(new Set(matches)).slice(0, 4);
}

function extractFolderNames(prompt: string): string[] {
  const regex = /pastas?\s+(?:de|para|como)\s+([^.;\n]+?)(?=(?:\s+com\s+|\.|;|$))/i;
  const match = regex.exec(prompt);
  if (!match) return [];
  return match[1]
    .split(/,| e /i)
    .map((s) => capitalizePhrase(s))
    .filter((s) => s.length >= 2 && s.length <= 35)
    .slice(0, 4);
}

function extractProjectNameFromPrompt(prompt: string): string {
  const appMatch = /(?:app|aplicativo|projeto)\s+(?:de|para|sobre)?\s*([^,.;\n]+?)(?=(?:\s+com\s+|\s+para\s+android|,|\.|;|$))/i.exec(
    prompt
  );
  if (appMatch?.[1]) {
    const clean = appMatch[1].trim();
    if (clean.length >= 2) {
      return `App de ${capitalizePhrase(clean)}`;
    }
  }
  const trimmed = prompt.trim();
  if (trimmed.length <= 45) return capitalizePhrase(trimmed);
  return `${capitalizePhrase(trimmed.slice(0, 42))}...`;
}

function isObviouslyOffTopic(prompt: string): boolean {
  const lower = prompt.toLowerCase();
  const appKeywords = [
    'app',
    'aplicativo',
    'projeto',
    'subprojeto',
    'pasta',
    'tarefa',
    'passo',
    'objetivo',
    'meta',
    'tela',
    'android',
    'pwa',
    'lembrete',
    'prioridade',
    'sistema',
    'módulo',
    'modulo',
  ];
  if (appKeywords.some((kw) => lower.includes(kw))) return false;

  const offTopicKeywords = [
    'receita de',
    'bolo',
    'poema',
    'poesia',
    'piada',
    'música',
    'musica',
    'código python',
    'codigo python',
    'html completo',
    'escreva um texto',
    'resumo do livro',
    'horóscopo',
    'horoscopo',
  ];
  return offTopicKeywords.some((kw) => lower.includes(kw));
}

function createOfflineStructure(params: {
  prompt: string;
  existingProjects: Array<{id: string; trail: string}>;
}): AICreateStructureResponse {
  const prompt = params.prompt.trim();
  const lower = prompt.toLowerCase();

  if (isObviouslyOffTopic(prompt)) {
    throw new Error(
      "A Kivin' IA faz apenas o que existe no aplicativo: criar e organizar projetos de apps, subprojetos, pastas, objetivos e tarefas."
    );
  }

  // Verifica se o usuário pediu para adicionar dentro de um projeto existente
  const targetProject = params.existingProjects.find((p) => {
    const lastSegment = p.trail.split('›').pop()?.trim().toLowerCase() ?? '';
    return (
      lastSegment.length >= 3 &&
      (lower.includes(`dentro de ${lastSegment}`) ||
        lower.includes(`no projeto ${lastSegment}`) ||
        lower.includes(`em ${lastSegment}`))
    );
  });

  const subNames = extractSubProjectNames(prompt);
  const extractedFolders = extractFolderNames(prompt);
  const defaultFolders =
    extractedFolders.length > 0
      ? extractedFolders
      : ['Design e Telas', 'Funcionalidades', 'Offline e Testes'];

  const subProjects: AIProjectDraftNode[] = subNames.map((subName) => {
    const subFolders = ['Interface', 'Lógica Local', 'Validação'];
    return {
      name: subName,
      summaryGoal: `Estruturar e entregar o módulo de ${subName.toLowerCase()} com foco em uso offline no Android.`,
      platform: detectPlatform(prompt),
      goals: [
        `Definir requisitos principais de ${subName}`,
        `Testar ${subName} no celular sem internet`,
      ],
      folders: subFolders,
      steps: buildOfflineStepsForSubject(subName, subFolders).slice(0, 4),
    };
  });

  if (targetProject) {
    const targetName = targetProject.trail.split('›').pop()?.trim() || 'Projeto';
    return {
      action: 'add_to_project',
      targetProjectId: targetProject.id,
      assistantNote:
        "Modo offline ativo: estrutura gerada localmente pela Kivin' IA no seu aparelho sem precisar de internet.",
      project: {
        name: targetName,
        summaryGoal: `Expansão planejada offline para ${targetName}.`,
        goals: [
          subNames.length > 0
            ? `Integrar ${subNames.join(' e ')} ao projeto`
            : `Concluir novas tarefas em ${targetName}`,
        ],
        folders: defaultFolders,
        steps:
          subProjects.length > 0
            ? [
                {
                  title: `Conectar navegação para ${subNames.join(', ')}`,
                  notes: 'Revisar fluxo entre o projeto principal e os subprojetos.',
                  priority: 'alta',
                  folderName: defaultFolders[0],
                  todayFocus: true,
                },
              ]
            : buildOfflineStepsForSubject(targetName, defaultFolders).slice(0, 4),
        subProjects,
      },
    };
  }

  const projectName = extractProjectNameFromPrompt(prompt);
  const platform = detectPlatform(prompt);

  return {
    action: 'create_project',
    assistantNote:
      "Modo offline ativo: projeto completo gerado localmente pela Kivin' IA no seu aparelho.",
    project: {
      name: projectName,
      summaryGoal: `Planejar e construir ${projectName} com funcionamento offline, metas claras e passos priorizados.`,
      platform,
      goals: [
        `Lançar primeira versão funcional de ${projectName} no Android`,
        'Garantir salvamento local e uso completo offline',
        'Validar todas as tarefas prioritárias antes dos testes finais',
      ],
      folders: defaultFolders,
      steps: buildOfflineStepsForSubject(projectName, defaultFolders),
      subProjects,
    },
  };
}

export async function transcribeAudioWithAI(
  audioBase64: string,
  mimeType: string
): Promise<string> {
  if (isBrowserOffline()) {
    throw new Error(
      'Transcrição de áudio gravado precisa de internet no momento. No modo offline, digite seu pedido abaixo.'
    );
  }

  const response = await fetch('/api/gemini', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      actionType: 'transcribe-audio',
      audioBase64,
      mimeType,
    }),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(
      typeof data.error === 'string'
        ? data.error
        : 'Não foi possível transcrever o áudio agora.'
    );
  }

  const transcript = typeof data.transcript === 'string' ? data.transcript.trim() : '';
  if (!transcript) {
    throw new Error('Áudio vazio ou sem fala reconhecida. Tente falar novamente.');
  }

  return transcript;
}

export async function generateAITasks(params: {
  projectName: string;
  summaryGoal: string;
  platform: string;
  userPrompt: string;
  existingFolders?: string[];
  existingSteps?: string[];
  includeGoalsAndFolders?: boolean;
}): Promise<AIGenerateResponse> {
  if (isBrowserOffline()) {
    return generateOfflineTasks(params);
  }

  try {
    const response = await fetch('/api/gemini', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        actionType: 'generate-tasks',
        ...params,
      }),
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(
        typeof data.error === 'string'
          ? data.error
          : 'Falha ao consultar a IA para gerar tarefas.'
      );
    }

    return {
      goals: Array.isArray(data.goals) ? data.goals : [],
      folders: Array.isArray(data.folders) ? data.folders : [],
      steps: Array.isArray(data.steps) ? data.steps : [],
    };
  } catch (err) {
    if (isBrowserOffline() || err instanceof TypeError) {
      return generateOfflineTasks(params);
    }
    throw err;
  }
}

export async function createStructureWithAI(params: {
  prompt: string;
  existingProjects: Array<{id: string; trail: string}>;
}): Promise<AICreateStructureResponse> {
  if (isBrowserOffline()) {
    return createOfflineStructure(params);
  }

  try {
    const response = await fetch('/api/gemini', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        actionType: 'create-structure',
        ...params,
      }),
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(
        typeof data.error === 'string'
          ? data.error
          : 'Falha ao conversar com a IA para criar a estrutura.'
      );
    }

    return data as AICreateStructureResponse;
  } catch (err) {
    if (isBrowserOffline() || err instanceof TypeError) {
      return createOfflineStructure(params);
    }
    throw err;
  }
}

export function materializeAIDraftProject(
  draft: AIProjectDraftNode,
  isSub = false
): AppProject {
  const now = new Date().toISOString();
  const folderMap = new Map<string, string>();
  const folders: ProjectFolder[] = [];

  const allFolderNames = new Set<string>(draft.folders ?? []);
  (draft.steps ?? []).forEach((s) => {
    if (s.folderName) allFolderNames.add(s.folderName);
  });

  allFolderNames.forEach((fname) => {
    const clean = fname.trim();
    if (!clean) return;
    const id = createId('fold');
    folders.push({id, name: clean});
    folderMap.set(clean.toLowerCase(), id);
  });

  const steps: ProjectStep[] = (draft.steps ?? []).map((st, idx) => ({
    id: createId('step'),
    title: st.title,
    notes: st.notes || undefined,
    priority: st.priority,
    completed: false,
    todayFocus: st.todayFocus,
    order: idx,
    folderId: st.folderName ? folderMap.get(st.folderName.toLowerCase()) : undefined,
  }));

  const goals = (draft.goals ?? []).map((title) => ({
    id: createId('goal'),
    title,
    completed: false,
  }));

  const subProjects = (draft.subProjects ?? []).map((sp) =>
    materializeAIDraftProject(sp, true)
  );

  const project: AppProject = {
    id: createId(isSub ? 'sub' : 'proj'),
    name: draft.name,
    summaryGoal: draft.summaryGoal,
    platform: draft.platform ?? 'Android Nativo',
    accentColor: isSub ? 'violet' : 'blue',
    status: 'planejando',
    goals,
    folders,
    steps,
    subProjects,
    createdAt: now,
    updatedAt: now,
  };

  project.status = computeStatusFromProject(project);
  return project;
}
