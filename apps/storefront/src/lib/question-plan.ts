import questionPlanData from '../../seo/question-plan.json'

export interface QuestionLink {
  label: string
  href: string
}

export interface RenderedFaqItem {
  id: string
  type: string
  question: string
  answer: string
  answerSource: string
  links?: QuestionLink[]
}

export interface PageQuestionPlan {
  path: string
  pageType: string
  heading: string
  faqs: RenderedFaqItem[]
  descriptionQa?: RenderedFaqItem[]
}

interface QuestionPlanFile {
  generatedAt: string
  inputHash: string
  stats: {
    bankTotal: number
    bankReady: number
    bankNeedsFact: number
    bankByType: Record<string, number>
    pagesCovered: number
    totalRenderedFaqs: number
  }
  pages: Record<string, PageQuestionPlan>
}

const plan = questionPlanData as QuestionPlanFile

export function getPageQuestionPlan(path: string): PageQuestionPlan | null {
  const normalized = path.startsWith('/') ? path : `/${path}`
  return plan.pages[normalized] || null
}

export function getQuestionPlanStats() {
  return plan.stats
}
