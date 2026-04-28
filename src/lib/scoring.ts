/**
 * Algorithmic scoring utility to ensure "True and Strong" reports.
 * Uses deterministic keyword matching for metrics and LLM only for qualitative nuance.
 */

export interface ScoringMetrics {
  wpm: number;
  relevanceScore: number;
  confidence: number;
  focus: number;
  eyeContact: number;
  technicalAccuracy: number; // 0-10 from LLM
  fillerWordCount?: number;
  sentenceCount?: number;
}

export const calculateHybridScore = (metrics: ScoringMetrics): number => {
  // Experience Audit Specification: 
  // Technical Rating (Technical + Relevance) = 75%
  // Behavioral Metrics (Communication + Fluency) = 25%
  
  const weights = {
    technical_core: 0.70,
    relevance: 0.10,
    behavioral: 0.10,
    fluency: 0.10
  };

  // 1. Technical Pillar (100 base)
  // Ensure we map LLM's 0-10 technical Accuracy to 100 scale
  const technicalScore = metrics.technicalAccuracy * 10;
  const relevanceMetric = metrics.relevanceScore; // Already 0-100
  
  // 2. Behavioral Pillar (100 base)
  // Average of confidence, focus, eye contact (normalized 0-1 to 0-100)
  const behaviorAvg = ((metrics.confidence + metrics.eyeContact + metrics.focus) / 3) * 100;
  
  // 3. Fluency Pillar (100 base) - Determinstic
  // Optimal WPM: 120-160
  let wpmScore = 100;
  if (metrics.wpm < 100) wpmScore = Math.max(0, 100 - (100 - metrics.wpm) * 2);
  if (metrics.wpm > 180) wpmScore = Math.max(0, 100 - (metrics.wpm - 180) * 2);
  
  // Filler Word Penalty: max 30 point reduction
  const fillerPenalty = metrics.fillerWordCount ? Math.min(30, metrics.fillerWordCount * 3) : 0;
  const fluencyScore = Math.max(0, wpmScore - fillerPenalty);

  const finalScore = 
    (technicalScore * weights.technical_core) +
    (relevanceMetric * weights.relevance) +
    (behaviorAvg * weights.behavioral) +
    (fluencyScore * weights.fluency);

  // Structural Sanity: If speak less than 3 sentences on average or 2 sentences total, huge penalty
  const structureMultiplier = metrics.sentenceCount && metrics.sentenceCount < 3 ? 0.6 : 1.0;

  return Math.round(Math.min(100, Math.max(0, finalScore * structureMultiplier)));
};

export const validateUniqueQuestion = (askedQuestions: string[], newQuestion: string): boolean => {
  // Simple check for uniqueness
  const normalizedNew = newQuestion.toLowerCase().trim();
  return !askedQuestions.some(q => q.toLowerCase().trim() === normalizedNew);
};

export const extractKeywords = (text: string): string[] => {
  // Extract significant technical keywords
  return text.toLowerCase()
    .split(/\W+/)
    .filter(word => word.length > 4)
    .filter(word => !['about', 'after', 'again', 'could', 'every', 'great', 'however', 'project', 'system', 'using', 'would'].includes(word));
};

export const calculateRelevance = (answer: string, resume: string): number => {
  const resumeKeywords = extractKeywords(resume);
  const answerKeywords = extractKeywords(answer);
  
  if (resumeKeywords.length === 0) return 100;

  const matches = resumeKeywords.filter(keyword => answerKeywords.includes(keyword));
  return Math.round((matches.length / Math.max(1, Math.min(10, resumeKeywords.length))) * 100);
};
