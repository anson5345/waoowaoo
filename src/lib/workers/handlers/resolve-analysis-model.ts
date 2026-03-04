import { prisma } from '@/lib/prisma'
import { composeModelKey, parseModelKeyStrict } from '@/lib/model-config-contract'
import { getUserModels } from '@/lib/api-config'

type ResolveAnalysisModelInput = {
  userId: string
  inputModel?: unknown
  projectAnalysisModel?: unknown
}

function normalizeModelKey(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  if (!trimmed) return null
  const parsed = parseModelKeyStrict(trimmed)
  if (!parsed) return null
  return composeModelKey(parsed.provider, parsed.modelId)
}

async function validateLlmModelKey(userId: string, modelKey: string): Promise<boolean> {
  const parsed = parseModelKeyStrict(modelKey)
  if (!parsed) return false
  const models = await getUserModels(userId)
  return models.some((m) => m.type === 'llm' && m.provider === parsed.provider && m.modelId === parsed.modelId)
}

export async function resolveAnalysisModel(input: ResolveAnalysisModelInput): Promise<string> {
  const modelFromInput = normalizeModelKey(input.inputModel)
  if (modelFromInput) return modelFromInput

  const modelFromProject = normalizeModelKey(input.projectAnalysisModel)
  if (modelFromProject && await validateLlmModelKey(input.userId, modelFromProject)) return modelFromProject

  const userPreference = await prisma.userPreference.findUnique({
    where: { userId: input.userId },
    select: { analysisModel: true },
  })
  const modelFromUserPreference = normalizeModelKey(userPreference?.analysisModel)
  if (modelFromUserPreference && await validateLlmModelKey(input.userId, modelFromUserPreference)) return modelFromUserPreference

  // Preferred model not configured — fall back to first available LLM model
  const allModels = await getUserModels(input.userId)
  const firstLlm = allModels.find((m) => m.type === 'llm')
  if (firstLlm) return firstLlm.modelKey

  throw new Error('ANALYSIS_MODEL_NOT_CONFIGURED: 请先在设置页面配置分析模型')
}
