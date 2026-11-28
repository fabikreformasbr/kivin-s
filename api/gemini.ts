import {GoogleGenAI, Type} from '@google/genai';

interface ServerlessRequest {
  method?: string;
  body?: unknown;
}

interface ServerlessResponse {
  status: (code: number) => ServerlessResponse;
  json: (payload: unknown) => void;
}

export const config = {
  maxDuration: 60,
};

function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const stepSchema = {
  type: Type.OBJECT,
  properties: {
    title: {
      type: Type.STRING,
      description: 'Título curto e acionável da tarefa.',
    },
    notes: {
      type: Type.STRING,
      description: 'Detalhe prático ou dica técnica curta.',
    },
    priority: {
      type: Type.STRING,
      description: 'Deve ser alta, media ou baixa.',
    },
    folderName: {
      type: Type.STRING,
      description: 'Nome da pasta correspondente dentro deste projeto/subprojeto.',
    },
    todayFocus: {
      type: Type.BOOLEAN,
      description: 'Se deve começar marcada no foco de hoje.',
    },
  },
  required: ['title', 'priority'],
};

const subProjectLevel2Schema = {
  type: Type.OBJECT,
  properties: {
    name: {type: Type.STRING},
    summaryGoal: {type: Type.STRING},
    goals: {type: Type.ARRAY, items: {type: Type.STRING}},
    folders: {type: Type.ARRAY, items: {type: Type.STRING}},
    steps: {type: Type.ARRAY, items: stepSchema},
  },
  required: ['name', 'summaryGoal', 'steps'],
};

const subProjectLevel1Schema = {
  type: Type.OBJECT,
  properties: {
    name: {type: Type.STRING},
    summaryGoal: {type: Type.STRING},
    goals: {type: Type.ARRAY, items: {type: Type.STRING}},
    folders: {type: Type.ARRAY, items: {type: Type.STRING}},
    steps: {type: Type.ARRAY, items: stepSchema},
    subProjects: {type: Type.ARRAY, items: subProjectLevel2Schema},
  },
  required: ['name', 'summaryGoal', 'steps'],
};

function sanitizeStep(raw: unknown) {
  if (!raw || typeof raw !== 'object') return null;
  const s = raw as Record<string, unknown>;
  if (typeof s.title !== 'string' || !s.title.trim()) return null;
  const prioRaw = String(s.priority ?? 'media').toLowerCase();
  const priority =
    prioRaw === 'alta' || prioRaw === 'media' || prioRaw === 'baixa'
      ? prioRaw
      : 'media';
  return {
    title: s.title.trim(),
    notes: typeof s.notes === 'string' ? s.notes.trim() : '',
    priority,
    folderName: typeof s.folderName === 'string' ? s.folderName.trim() : '',
    todayFocus: Boolean(s.todayFocus),
  };
}

function sanitizeProjectNode(raw: unknown): Record<string, unknown> | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const name = typeof obj.name === 'string' ? obj.name.trim() : '';
  if (!name) return null;

  const summaryGoal =
    typeof obj.summaryGoal === 'string' && obj.summaryGoal.trim()
      ? obj.summaryGoal.trim()
      : `Estruturar e concluir ${name}.`;

  const validPlatforms = [
    'Android Nativo',
    'Android + PWA',
    'Multiplataforma',
    'Web App',
  ];
  const platform =
    typeof obj.platform === 'string' && validPlatforms.includes(obj.platform)
      ? obj.platform
      : 'Android Nativo';

  const goals = Array.isArray(obj.goals)
    ? obj.goals
        .filter((g): g is string => typeof g === 'string' && g.trim().length > 0)
        .map((g) => g.trim())
    : [];

  const folders = Array.isArray(obj.folders)
    ? obj.folders
        .filter((f): f is string => typeof f === 'string' && f.trim().length > 0)
        .map((f) => f.trim())
    : [];

  const steps = Array.isArray(obj.steps)
    ? obj.steps
        .map(sanitizeStep)
        .filter((s): s is NonNullable<typeof s> => s !== null)
    : [];

  const subProjects = Array.isArray(obj.subProjects)
    ? obj.subProjects
        .map(sanitizeProjectNode)
        .filter((sp): sp is NonNullable<typeof sp> => sp !== null)
    : [];

  return {
    name,
    summaryGoal,
    platform,
    goals,
    folders,
    steps,
    subProjects,
  };
}

function parseBody(rawBody: unknown): Record<string, unknown> | null {
  if (!rawBody) return null;
  if (typeof rawBody === 'string') {
    try {
      const parsed = JSON.parse(rawBody);
      return parsed && typeof parsed === 'object'
        ? (parsed as Record<string, unknown>)
        : null;
    } catch {
      return null;
    }
  }
  return typeof rawBody === 'object' ? (rawBody as Record<string, unknown>) : null;
}

export default async function handler(
  req: ServerlessRequest,
  res: ServerlessResponse
) {
  if (req.method !== 'POST') {
    res.status(405).json({error: 'Método não permitido. Use POST.'});
    return;
  }

  try {
    const body = parseBody(req.body);
    if (!body) {
      res.status(400).json({error: 'Corpo da requisição inválido.'});
      return;
    }

    const actionType =
      typeof body.actionType === 'string' ? body.actionType.trim() : '';

    const ai = getGeminiClient();
    if (!ai) {
      res.status(500).json({
        error:
          'Chave da API Gemini não configurada no servidor. Defina GEMINI_API_KEY nas variáveis de ambiente.',
      });
      return;
    }

    if (actionType === 'transcribe-audio') {
      const audioBase64 =
        typeof body.audioBase64 === 'string' ? body.audioBase64.trim() : '';
      const rawMime =
        typeof body.mimeType === 'string' && body.mimeType.trim()
          ? body.mimeType.trim()
          : 'audio/webm';
      const cleanMime = rawMime.split(';')[0].trim() || 'audio/webm';

      if (!audioBase64) {
        res.status(400).json({
          error: 'Nenhum áudio foi recebido para transcrição.',
        });
        return;
      }

      const response = await ai.models.generateContent({
        model: 'gemini-3.5-transcribe',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: cleanMime,
                data: audioBase64,
              },
            },
            {
              text: 'Transcreva exatamente o que foi falado em português do Brasil. Retorne apenas o texto falado, sem aspas nem comentários extras.',
            },
          ],
        },
      });

      const transcript = (response.text ?? '').trim();
      if (!transcript) {
        res.status(422).json({
          error:
            'Não foi possível entender o áudio gravado. Fale mais perto do microfone e tente novamente.',
        });
        return;
      }

      res.status(200).json({transcript});
      return;
    }

    if (actionType === 'generate-tasks') {
      const projectName =
        typeof body.projectName === 'string' ? body.projectName.trim() : '';
      const summaryGoal =
        typeof body.summaryGoal === 'string' ? body.summaryGoal.trim() : '';
      const platform =
        typeof body.platform === 'string' ? body.platform.trim() : 'Android Nativo';
      const userPrompt =
        typeof body.userPrompt === 'string' ? body.userPrompt.trim() : '';
      const existingFolders = Array.isArray(body.existingFolders)
        ? body.existingFolders.filter((x): x is string => typeof x === 'string')
        : [];
      const existingSteps = Array.isArray(body.existingSteps)
        ? body.existingSteps.filter((x): x is string => typeof x === 'string')
        : [];
      const includeGoalsAndFolders = Boolean(body.includeGoalsAndFolders);

      if (!projectName && !summaryGoal && !userPrompt) {
        res.status(400).json({
          error:
            'Descreva o aplicativo, objetivo ou o que você deseja criar para gerar as tarefas.',
        });
        return;
      }

      const contextLines = [
        `Projeto/Subprojeto: ${projectName || 'Novo aplicativo'}`,
        `Plataforma: ${platform}`,
        summaryGoal ? `Objetivo principal: ${summaryGoal}` : '',
        userPrompt ? `Pedido específico do usuário: ${userPrompt}` : '',
        existingFolders.length > 0
          ? `Pastas existentes (reaproveite quando fizer sentido): ${existingFolders.join(', ')}`
          : '',
        existingSteps.length > 0
          ? `Passos já existentes (evite duplicar): ${existingSteps.slice(0, 15).join(' | ')}`
          : '',
      ]
        .filter(Boolean)
        .join('\n');

      const scopeGuard =
        'REGRA ESTRITA DE ESCOPO: Você é a Kivin\' IA, assistente exclusiva do aplicativo "Kivin\'s Gerenciador de Tarefas de App". Você SÓ pode criar e organizar itens que fazem parte deste aplicativo: projetos de criação de aplicativos, subprojetos, pastas, objetivos para concluir e tarefas passo a passo com prioridade ("alta", "media", "baixa") e foco de hoje. NUNCA responda assuntos fora do aplicativo, nunca gere código-fonte, receitas, textos gerais, orçamentos ou recursos que o aplicativo não possui.';

      const instruction = includeGoalsAndFolders
        ? `${scopeGuard}\nVocê é um arquiteto sênior de aplicativos Android. Responda sempre em português do Brasil. Crie de 2 a 4 objetivos práticos para concluir o projeto, de 2 a 4 pastas organizadoras curtas e de 5 a 8 tarefas passo a passo em ordem lógica de execução. Use priority exatamente como "alta", "media" ou "baixa". Marque todayFocus=true apenas nas 2 ou 3 tarefas iniciais mais urgentes.`
        : `${scopeGuard}\nVocê é um arquiteto sênior de aplicativos Android. Responda sempre em português do Brasil. Gere de 4 a 7 novas tarefas passo a passo práticas e acionáveis para o pedido do usuário, organizadas em ordem de execução dentro do projeto atual. Reutilize pastas existentes quando aplicável ou sugira nomes curtos de pasta. Use priority exatamente como "alta", "media" ou "baixa". Marque todayFocus=true apenas nas 1 ou 2 tarefas mais urgentes.`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `${contextLines}\n\nGere o plano estruturado em JSON.`,
        config: {
          systemInstruction: instruction,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              goals: {
                type: Type.ARRAY,
                items: {type: Type.STRING},
              },
              folders: {
                type: Type.ARRAY,
                items: {type: Type.STRING},
              },
              steps: {
                type: Type.ARRAY,
                items: stepSchema,
              },
            },
            required: ['steps'],
          },
        },
      });

      const rawText = (response.text ?? '{}').trim();
      const parsed = JSON.parse(rawText);

      const goals = Array.isArray(parsed.goals)
        ? parsed.goals
            .filter((g: unknown): g is string => typeof g === 'string' && g.trim().length > 0)
            .map((g: string) => g.trim())
        : [];

      const folders = Array.isArray(parsed.folders)
        ? parsed.folders
            .filter((f: unknown): f is string => typeof f === 'string' && f.trim().length > 0)
            .map((f: string) => f.trim())
        : [];

      const steps = Array.isArray(parsed.steps)
        ? parsed.steps
            .map(sanitizeStep)
            .filter(
              (s: ReturnType<typeof sanitizeStep>): s is NonNullable<ReturnType<typeof sanitizeStep>> =>
                s !== null
            )
        : [];

      res.status(200).json({goals, folders, steps});
      return;
    }

    if (actionType === 'create-structure') {
      const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
      const existingProjects = Array.isArray(body.existingProjects)
        ? body.existingProjects
            .filter(
              (p: unknown): p is {id: string; trail: string} =>
                Boolean(p) &&
                typeof p === 'object' &&
                typeof (p as Record<string, unknown>).id === 'string' &&
                typeof (p as Record<string, unknown>).trail === 'string'
            )
            .slice(0, 40)
        : [];

      if (!prompt) {
        res.status(400).json({
          error: 'Diga ou escreva o projeto, subprojeto ou tarefa que deseja criar.',
        });
        return;
      }

      const existingSummary =
        existingProjects.length > 0
          ? `Projetos e subprojetos existentes:\n${existingProjects
              .map((p) => `- ID "${p.id}": ${p.trail}`)
              .join('\n')}`
          : 'Nenhum projeto existente ainda.';

      const systemInstruction = [
        'Você é a Kivin\' IA, assistente exclusiva do aplicativo "Kivin\'s Gerenciador de Tarefas de App" em português do Brasil.',
        'REGRA ESTRITA DE ESCOPO: Você SÓ pode fazer o que este aplicativo faz: criar ou organizar projetos de aplicativos, subprojetos, pastas, objetivos para concluir e tarefas passo a passo com prioridade ("alta", "media", "baixa") e foco de hoje.',
        'PROIBIDO: Nunca faça nada fora das funções do aplicativo. Não escreva código-fonte, não crie receitas, redações, traduções, planilhas, perguntas gerais de conhecimento ou funcionalidades inexistentes no app (como equipes, orçamentos financeiros, chat ou arquivos).',
        'Regras de resposta:',
        '1. Se o pedido NÃO tiver relação com criar ou organizar projetos de aplicativo, subprojetos, pastas, objetivos ou tarefas no app, defina outOfScope=true, action="create_project", deixe assistantNote explicando em 1 frase educada em português que a Kivin\' IA só cria projetos, subprojetos, pastas, objetivos e tarefas dentro do aplicativo, e preencha project com name="Fora do escopo", summaryGoal="-" e steps=[].',
        '2. Se o pedido mencionar claramente um projeto/subprojeto já existente na lista (por exemplo, "dentro do Controle de Gastos crie um subprojeto..." ou "crie tarefas para o Diário de Treinos"), defina outOfScope=false, action="add_to_project" e targetProjectId com o ID exato correspondente.',
        '   - Quando action="add_to_project" e o usuário pedir um novo subprojeto dentro dele, coloque o novo subprojeto em project.subProjects (e deixe project.steps vazio se as tarefas pertencerem ao subprojeto).',
        '   - Quando action="add_to_project" e o usuário pedir apenas tarefas/pastas para aquele projeto existente, coloque em project.steps e project.folders.',
        '3. Caso contrário (novo projeto de aplicativo válido), defina outOfScope=false, action="create_project", deixe targetProjectId vazio e preencha project completo com name, summaryGoal, platform ("Android Nativo", "Android + PWA", "Multiplataforma" ou "Web App"), goals, folders, steps e subProjects (podendo ter até 2 níveis de subprojetos se o usuário pedir).',
        '4. Use priority exatamente como "alta", "media" ou "baixa".',
        '5. Toda tarefa deve ser prática, em português natural, sem prefixos técnicos.',
      ].join('\n');

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `${existingSummary}\n\nPedido do usuário: "${prompt}"\n\nGere a estrutura em JSON.`,
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              outOfScope: {
                type: Type.BOOLEAN,
                description:
                  'true apenas se o pedido não for sobre criar/organizar projetos, subprojetos, pastas, objetivos ou tarefas no app.',
              },
              action: {
                type: Type.STRING,
                description: '"create_project" ou "add_to_project"',
              },
              targetProjectId: {
                type: Type.STRING,
                description:
                  'ID do projeto ou subprojeto existente quando action="add_to_project".',
              },
              assistantNote: {
                type: Type.STRING,
                description: 'Resumo curto em 1 frase do que foi criado ou motivo de escopo.',
              },
              project: {
                type: Type.OBJECT,
                properties: {
                  name: {type: Type.STRING},
                  summaryGoal: {type: Type.STRING},
                  platform: {type: Type.STRING},
                  goals: {type: Type.ARRAY, items: {type: Type.STRING}},
                  folders: {type: Type.ARRAY, items: {type: Type.STRING}},
                  steps: {type: Type.ARRAY, items: stepSchema},
                  subProjects: {type: Type.ARRAY, items: subProjectLevel1Schema},
                },
                required: ['name', 'summaryGoal', 'steps'],
              },
            },
            required: ['action', 'project'],
          },
        },
      });

      const rawText = (response.text ?? '{}').trim();
      const parsed = JSON.parse(rawText);

      if (parsed.outOfScope === true) {
        res.status(400).json({
          error:
            typeof parsed.assistantNote === 'string' && parsed.assistantNote.trim()
              ? parsed.assistantNote.trim()
              : "A Kivin' IA faz apenas o que existe no aplicativo: criar e organizar projetos de apps, subprojetos, pastas, objetivos e tarefas.",
        });
        return;
      }

      const action =
        parsed.action === 'add_to_project' &&
        typeof parsed.targetProjectId === 'string' &&
        existingProjects.some((p) => p.id === parsed.targetProjectId)
          ? 'add_to_project'
          : 'create_project';

      const project = sanitizeProjectNode(parsed.project);
      if (!project) {
        res.status(502).json({
          error:
            'A IA não conseguiu estruturar o projeto. Tente descrever com um pouco mais de detalhes.',
        });
        return;
      }

      res.status(200).json({
        action,
        targetProjectId: action === 'add_to_project' ? parsed.targetProjectId : undefined,
        assistantNote:
          typeof parsed.assistantNote === 'string' ? parsed.assistantNote.trim() : '',
        project,
      });
      return;
    }

    res.status(400).json({error: 'Ação de IA desconhecida.'});
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Erro ao processar chamada Gemini no servidor.';
    res.status(502).json({
      error: `Não foi possível processar o pedido com a Kivin' IA: ${message}`,
    });
  }
}
