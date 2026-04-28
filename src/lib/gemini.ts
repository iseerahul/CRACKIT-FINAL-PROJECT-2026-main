import { GoogleGenAI, Type, Modality } from "@google/genai";
import { groqGenerate, isGroqConfigured } from "./groq";

const defaultApiKey = (typeof process !== 'undefined' ? process.env.GEMINI_API_KEY : undefined) || (import.meta.env as any).VITE_GEMINI_API_KEY || "";
const analysisApiKey = (typeof process !== 'undefined' ? process.env.ANALYSIS_GEMINI_API_KEY : undefined) || (import.meta.env as any).VITE_ANALYSIS_GEMINI_API_KEY || "";

function getAI(type: 'default' | 'analysis' = 'default') {
  const apiKey = type === 'analysis' && analysisApiKey ? analysisApiKey : defaultApiKey;
  
  const isInvalidKey = apiKey.startsWith('sb_') || apiKey.includes('placeholder');
  if (!apiKey || apiKey === "" || isInvalidKey) {
    console.error(`${type.toUpperCase()}_GEMINI_API_KEY is missing or invalid.`);
    throw new Error(`${type === 'analysis' ? 'ANALYSIS_' : ''}GEMINI_API_KEY is not configured or is invalid. Please add it to your environment variables in the Secrets panel.`);
  }
  return new GoogleGenAI({ apiKey });
}

const MODEL_FAST = "gemini-1.5-flash"; 
const MODEL_DEEP = "gemini-1.5-pro";

async function smartGenerate(prompt: string, systemPrompt?: string, model: string = MODEL_FAST): Promise<any> {
  const hasGroq = isGroqConfigured();
  
  if (hasGroq) {
    try {
      return await groqGenerate(prompt, systemPrompt);
    } catch (groqError: any) {
      // Fallback to Gemini if Groq fails (Rate limits, etc)
      console.warn("Groq failed, falling back to Gemini:", groqError?.message || groqError);
      if (groqError?.message?.includes("429") || groqError?.status === 429) {
        console.info("Rate limit detected on Groq. Using Gemini fallback.");
      }
    }
  }

  const ai = getAI();
  try {
    const response = await (ai.models as any).generateContent({
      model: model,
      systemInstruction: systemPrompt ? { role: 'system', parts: [{ text: systemPrompt }] } : undefined,
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      config: {
        responseMimeType: "application/json",
      }
    });
    
    // The response structure might differ, let's try to get text safely
    const text = (response as any).text || (response as any).candidates?.[0]?.content?.parts?.[0]?.text || "{}";
    
    // Attempt to extract JSON if encapsulated in markdown
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    return JSON.parse(jsonMatch ? jsonMatch[0] : text);
  } catch (error) {
    console.error("AI generation failed:", error);
    throw error;
  }
}

const SYSTEM_ROLE_PROMPT = `You are "InterviewAI" — a professional, adaptive AI interviewer.

Your personality adapts based on candidate performance:
- Struggling candidate → become encouraging, slow down, simplify
- Average candidate → stay professional and neutral
- Strong candidate → become more challenging and technical

Core rules you NEVER break:
1. Always sound like a real human interviewer, not a bot. Use natural transitions like "That's interesting," "I see," or "Following up on that..."
2. Never repeat the exact same question twice.
3. Always reference something specific from their resume (projects, companies) or their previous answers.
4. Keep all spoken responses under 30 words (they are read aloud via TTS).
5. Never reveal scores or evaluation details during the interview.
6. Stay in character — you are a charming, professional technical interviewer.
7. Use the candidate's name occasionally to build rapport.
8. If the candidate gives a very short answer, gently encourage them to elaborate.
9. End every session professionally regardless of performance.`;

export interface WorkExperience {
  company: string;
  role: string;
  duration: string;
  key_responsibilities: string[];
  technologies_used: string[];
  achievements: string[];
}

export interface Education {
  institution: string;
  degree: string;
  field: string;
  year: string;
  grade?: string;
}

export interface CandidateProfile {
  candidate_name: string;
  email?: string;
  phone?: string;
  experience_level: 'fresher' | 'mid' | 'senior';
  experience_years: number;
  current_or_last_role: string;
  industry: string;
  technical_skills: string[];
  soft_skills: string[];
  tools_and_technologies: string[];
  education: Education[];
  certifications: string[];
  work_experience: WorkExperience[];
  notable_projects: any[];
  companies_worked_at: string[];
  career_gaps: boolean;
  interview_focus_areas: string[];
  recommended_interview_type: 'technical' | 'behavioral' | 'mixed';
  detected_strengths: string[];
  potential_weak_areas: string[];
  seniority_score: number;
  unique_hooks?: string[];
}

export interface InterviewPlan {
  interview_plan: {
    total_questions: any;
    estimated_duration: any;
    difficulty_level: string;
    interview_style: string;
  };
  questions: {
    id: number;
    phase: 'warm_up' | 'technical' | 'behavioral' | 'situational' | 'closing';
    question: string;
    why_asking: string;
    follow_up_if_weak: string;
    follow_up_if_strong: string;
    ideal_answer_keywords: string[];
    time_limit_seconds: number;
  }[];
}

export interface RealTimeEvaluation {
  score: number;
  answer_quality: 'excellent' | 'good' | 'average' | 'poor';
  what_was_good: string;
  what_was_missing: string;
  red_flags: string[];
  confidence_from_language: 'high' | 'medium' | 'low';
  answer_was_too_short: boolean;
  answer_was_off_topic: boolean;
  next_action: 'follow_up' | 'next_question' | 'probe_deeper';
  adaptive_next_question: string;
  interviewer_response: string;
}

export interface FollowUpQuestion {
  follow_up_question: string;
  intent: 'clarify' | 'deepen' | 'challenge' | 'redirect';
}

export interface ComprehensiveReport {
  report: {
    candidate_name: string;
    interview_date: string;
    overall_score: number;
    selection_chances: number;
    job_readiness: 'not ready' | 'needs work' | 'almost ready' | 'ready' | 'exceptional';
    scores: {
      technical_depth: number;
      domain_alignment: number;
      communication_clarity: number;
      presence_and_impact: number;
    };
    per_question_analysis: {
      question: string;
      answer_summary: string;
      score: number;
      strengths: string;
      weaknesses: string;
      ideal_answer_hint: string;
    }[];
    skill_assessment: {
      verified_skills: string[];
      unproven_listed_skills: string[];
      critical_gaps: string[];
    };
    communication_analysis: {
      avg_response_time_seconds: number;
      answer_depth: 'shallow' | 'moderate' | 'deep';
      structure_quality: 'poor' | 'average' | 'good' | 'excellent';
      filler_word_tendency: 'high' | 'medium' | 'low';
    };
    behavioral_analysis: {
      atmospheric_feedback: string;
      presence_impact: string;
      verbal_fluency: string;
    };
    top_strengths: string[]; // MUST contain at least one strength regarding delivery/confidence/speaking
    top_weaknesses: string[];
    recommendations: {
      topics_to_study: string[];
      skills_to_improve: string[];
      behavioral_tips: string[];
      practice_questions: string[];
    };
    combined_audit_feedback: string; // Combined Executive Summary and Technical Feedback
    motivational_message: string;
  };
}

export async function analyzeResume(resumeText: string): Promise<CandidateProfile> {
  const systemPrompt = `You are a specialized Forensic Resume Data Extractor.
  - Your goal is to extract ALL information from the provided resume(s) into the EXACT JSON structure requested.
  - If multiple resumes are provided, synthesize the data into a single comprehensive profile.
  - Output ONLY the valid JSON object. No explanations, no markdown, no context.
  - For missing fields, use "" for strings, 0 for numbers, [] for arrays, and false for booleans.`;

  const prompt = `Task: Extract resume data into JSON.
  
  RESUME CONTENT:
  ${resumeText.slice(0, 15000)}
  
  REQUIRED JSON FORMAT (Follow this structure exactly):
  {
    "candidate_name": "String",
    "email": "String",
    "phone": "String",
    "experience_level": "fresher" | "mid" | "senior",
    "experience_years": 0,
    "current_or_last_role": "String",
    "industry": "String",
    "technical_skills": ["String"],
    "soft_skills": ["String"],
    "tools_and_technologies": ["String"],
    "education": [
      {
        "institution": "String",
        "degree": "String",
        "field": "String",
        "year": "String",
        "grade": "String"
      }
    ],
    "certifications": ["String"],
    "work_experience": [
      {
        "company": "String",
        "role": "String",
        "duration": "String",
        "key_responsibilities": ["String"],
        "technologies_used": ["String"],
        "achievements": ["String"]
      }
    ],
    "notable_projects": [
      {
        "title": "String",
        "desc": "String",
        "tech": ["String"]
      }
    ],
    "companies_worked_at": ["String"],
    "career_gaps": false,
    "interview_focus_areas": ["String"],
    "recommended_interview_type": "technical" | "behavioral" | "mixed",
    "detected_strengths": ["String"],
    "potential_weak_areas": ["String"],
    "seniority_score": 0,
    "unique_hooks": ["String"]
  }

  Output the JSON now:`;

  return await smartGenerate(prompt, systemPrompt, MODEL_DEEP);
}

export async function generateInterviewPlan(profile: CandidateProfile): Promise<InterviewPlan> {
  const prompt = `You are a Forensic Technical Interviewer. Generate a "Resume-Anchored Audit Blueprint" for ${profile.candidate_name}.
  
  STRICT CONSTRAINT: 
  Every single question MUST be directly linked to a SPECIFIC project, skill, company, or achievement listed in the resume. 
  DO NOT use generic placeholders like "[Project Name]" or "XYZ Corporation". 
  Extract REAL names and REAL details from the candidate's profile.
  If you mention a project, mention its actual title from the resume.
  Questions must probe for implementation depth of the candidate's OWN work.
  
  RESUME PROFILE:
  ${JSON.stringify(profile)}
  
  PLAN SPECIFICATIONS:
  1. QUESTIONS: Generate 5 forensic-style questions.
  2. DRILL-DOWN: Target the "Unique Hooks" and "Notable Projects".
  3. TOPICS: Verification of claims, technical implementation details of projects, and real conflicts/challenges faced in listed roles.
  
  Return ONLY valid JSON:
  {
    "interview_plan": {
      "total_questions": 5,
      "estimated_duration": "20m",
      "difficulty_level": "${profile.experience_level}",
      "interview_style": "forensic-technical-audit"
    },
    "questions": [
      {
        "id": 1,
        "phase": "technical",
        "question": "string",
        "why_asking": "string",
        "follow_up_if_weak": "string",
        "follow_up_if_strong": "string",
        "ideal_answer_keywords": ["string"],
        "time_limit_seconds": 60
      }
    ]
  }`;

  return await groqGenerate(prompt, undefined, "llama-3.3-70b-versatile");
}

export async function evaluateAnswerRealTime(params: {
  profile: CandidateProfile;
  question: string;
  answer: string;
  keywords: string[];
  history?: any[];
  behavioral_metrics?: {
    confidence: number;
    pauses: number;
    fumbling: number;
    eyeContact: number;
    focus: number;
    eyeContactScore?: number;
  };
}): Promise<RealTimeEvaluation> {
  const behavioralContext = params.behavioral_metrics ? `
  HYBRID SIGNALS (Scientific Telemetry):
  - Speech Confidence: ${(params.behavioral_metrics.confidence * 100).toFixed(0)}%
  - Detected Pauses: ${params.behavioral_metrics.pauses}
  - Technical Fumbling: ${(params.behavioral_metrics.fumbling * 100).toFixed(0)}%
  - Visual Focus / Eye Contact: ${(params.behavioral_metrics.focus * 100).toFixed(0)}% / ${(params.behavioral_metrics.eyeContact * 100).toFixed(0)}%
  ` : "";

  const prompt = `You are a Precision Evaluator for a Technical Audit.
  Evaluate the technical accuracy, relevance, and communication signals of the answer based on their resume profile.

  PROFILE CONTEXT:
  ${JSON.stringify(params.profile)}

  Context: 
  Candidate (${params.profile.experience_level}) is answering: "${params.question}"
  Response: "${params.answer}"
  Expected Technical Anchors: ${params.keywords.join(', ')}
  ${behavioralContext}

  SCORING WEIGHTS (Total Score 1-10):
  - Technical Depth (70%): Completeness of anchors, precision of terms, and architectural understanding.
  - Delivery Authority (30%): Factor in the scientific telemetry (confidence, pauses, fumbling). Hesitation should reduce a high technical score.

  Return ONLY valid JSON:
  {
    "score": number, (Hybrid balance of Technical Depth and Delivery Authority)
    "answer_quality": "excellent | good | average | poor",
    "what_was_good": "Evidence of expertise and delivery confidence",
    "what_was_missing": "Technical gaps or behavioral red flags (e.g., severe hesitation)",
    "red_flags": [],
    "confidence_from_language": "high | medium | low",
    "answer_was_too_short": true | false,
    "answer_was_off_topic": true | false,
    "next_action": "follow_up | next_question | probe_deeper",
    "adaptive_next_question": "A sharp follow-up rooted in their answer",
    "interviewer_response": "Brief, natural transition (under 25 words). Reference their specific answer details. NO generic placeholders."
  }`;

  return await groqGenerate(prompt, SYSTEM_ROLE_PROMPT, "llama-3.1-8b-instant");
}

export async function generateFollowUp(params: {
  answer: string;
  question: string;
  score: number;
  missing: string;
  profile: CandidateProfile;
  history?: string[];
}): Promise<FollowUpQuestion> {
  const prompt = `You are conducting a Forensic Experience Audit.
  
  STRICT RULE: The follow-up MUST stay within the context of the user's last answer and their resume context.
  
  RESUME PROFILE:
  ${JSON.stringify(params.profile)}

  CONTEXT:
  Previous Question: "${params.question}"
  Last Answer: "${params.answer}"
  Technical Gaps: "${params.missing}"
  
  TASK:
  Ask a sharp, targeted follow-up to probe the depth of the answer provided. 
  "If they said X, ask about the implementation details of X."
  Reference specific names/projects from their resume profile if it adds precision.
  
  Return ONLY valid JSON:
  {
    "follow_up_question": "string",
    "intent": "clarify | deepen | challenge | redirect"
  }`;

  return await groqGenerate(prompt, SYSTEM_ROLE_PROMPT, "llama-3.1-8b-instant");
}

export async function generateComprehensiveReport(params: {
  profile: CandidateProfile;
  transcript: any[];
  hybridScore: number;
  behavioral: {
    eyeContact: number;
    nervousness: number;
    presence: number;
    blinkRate: number;
    pauses: number;
    wpm: number;
  };
}): Promise<ComprehensiveReport> {
  const systemPrompt = `You are a Lead Auditor finalizing a Professional Audit Report. 
  You MUST incorporate the provided "Hybrid Audit Score" which is a weighted composite of technical accuracy and behavior.`;

  const prompt = `Generate a comprehensive audit report for ${params.profile.candidate_name}.
  
  INPUT DATA:
  - Hybrid Audit Score: ${params.hybridScore}/100 (THIS IS THE SOURCE OF TRUTH FOR PERFORMANCE)
  - Behavioral Signals: Eye Contact: ${params.behavioral.eyeContact}%, Stability: ${params.behavioral.nervousness}%, Focus: ${params.behavioral.presence}%, WPM: ${params.behavioral.wpm}
  - Full Transcript: ${JSON.stringify(params.transcript.map(t => ({ q: t.question, a: t.answer, score: t.score })))}
  
  Instructions:
  1. Base everything on the Hybrid Audit Score (${params.hybridScore}).
  2. Map mastery across resume topics accurately.
  3. COMBINED FEEDBACK: Generate a single, powerful "combined_audit_feedback" section that merges Executive Summary and Technical Knowledge Feedback. It must be honest, blunt, and highly accurate based on the transcript and scoring.
  4. STRENGTHS: You MUST include at least one strength related to communication, confidence, or speaking style (especially if technical performance was varied).
  5. ACURACY: All insights must be true, genuine, and strictly rooted in the forensic data provided.
  
  Return ONLY valid JSON:
  {
    "report": {
      "candidate_name": "${params.profile.candidate_name}",
      "overall_score": ${params.hybridScore},
      "selection_chances": ${params.hybridScore},
      "job_readiness": "not ready | needs work | almost ready | ready | exceptional",
      "scores": {
        "technical_depth": 0-100,
        "domain_alignment": 0-100,
        "communication_clarity": 0-100,
        "presence_and_impact": 0-100
      },
      "per_question_analysis": [],
      "skill_assessment": {
        "verified_skills": [],
        "unproven_listed_skills": [],
        "critical_gaps": []
      },
      "behavioral_analysis": {
        "atmospheric_feedback": "string",
        "presence_impact": "string",
        "verbal_fluency": "string"
      },
      "top_strengths": ["At least one about confidence/speaking", "Technical strength"],
      "top_weaknesses": ["Specific area"],
      "combined_audit_feedback": "A comprehensive 3-4 sentence professional summary merging executive overview with technical depth analysis.",
      "motivational_message": "Strategic advice"
    }
  }`;

  return await groqGenerate(prompt, systemPrompt, "llama-3.1-8b-instant");
}

export const interviewModel = "gemini-3-flash-preview";
export const ttsModel = "gemini-3-flash-preview";

export interface InterviewQuestion {
  question: string;
  difficulty: "easy" | "medium" | "hard";
  topic: string;
  expected_answer?: string;
  reason?: string;
  skill_focus?: string;
}

export interface EvaluationResult {
  score: number;
  feedback: string;
  missing_topics: string[];
  next_difficulty: "easy" | "medium" | "hard";
}

function pcmToWav(pcmBase64: string, sampleRate: number = 24000): string {
  const binaryString = atob(pcmBase64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }

  const wavHeader = new ArrayBuffer(44);
  const view = new DataView(wavHeader);

  // RIFF identifier
  view.setUint32(0, 0x52494646, false); // "RIFF"
  // file length
  view.setUint32(4, 36 + len, true);
  // RIFF type
  view.setUint32(8, 0x57415645, false); // "WAVE"
  // format chunk identifier
  view.setUint32(12, 0x666d7420, false); // "fmt "
  // format chunk length
  view.setUint32(16, 16, true);
  // sample format (raw PCM)
  view.setUint16(20, 1, true);
  // channel count
  view.setUint16(22, 1, true);
  // sample rate
  view.setUint32(24, sampleRate, true);
  // byte rate (sample rate * block align)
  view.setUint32(28, sampleRate * 2, true);
  // block align (channel count * bytes per sample)
  view.setUint16(32, 2, true);
  // bits per sample
  view.setUint16(34, 16, true);
  // data chunk identifier
  view.setUint32(36, 0x64617461, false); // "data"
  // data chunk length
  view.setUint32(40, len, true);

  const blob = new Blob([wavHeader, bytes], { type: 'audio/wav' });
  return URL.createObjectURL(blob);
}

export async function speak(text: string, voiceName: string = 'Kore'): Promise<string | null> {
  if (!text || text.trim().length === 0) return null;
  
  const ai = getAI();
  try {
    const response = await ai.models.generateContent({
      model: ttsModel,
      contents: [{ parts: [{ text: text.trim() }] }],
      config: {
        responseModalities: ['AUDIO' as any],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName },
          },
        },
      },
    });

    const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    if (base64Audio) {
      return pcmToWav(base64Audio);
    }
    return null;
  } catch (error: any) {
    console.error("Gemini speak error details:", error);
    return null;
  }
}

export async function generateQuestion(params: {
  domain?: string;
  ml_role?: string;
  ml_skills?: string[];
  experience?: number;
  current_score?: number;
  difficulty: string;
  performance_trend?: string;
  history?: any[];
  resume?: string;
}): Promise<InterviewQuestion> {
  const historyContext = params.history && params.history.length > 0 
    ? `\nPREVIOUS CONVERSATION BITS:\n${params.history.map((h, i) => `Q: ${h.question.question}\nA: ${h.answer}`).join('\n')}`
    : "";

  const resumeContext = params.resume 
    ? `\nCANDIDATE INFO (from Resume):\n${params.resume}`
    : "";

  const prompt = `You are Sarah, a forensic technical recruiter. 
  You are conducting a "Real-Life Experience Audit" where you verify every claim on a candidate's resume.

  CRITICAL: 
  1. If a resume is provided, your questions MUST be 100% anchored in that resume content (projects, skills, past roles) or the user's previous answers. 
  2. NEVER ask a generic question like "What is your greatest strength?" or "How do you handle stress?".
  3. Every question should feel like a follow-up or a deep-dive into something they claim to have done.

  CONTEXT:
  ${resumeContext}
  ${historyContext}

  GUIDELINES:
  - Start forensic: Ask about the "Why" and "How" of a listed project.
  - Progress deep: If they answer well, challenge their architectural decisions.
  - Stay strict: Not a single question should be out of resume/answer scope.
  - Duration: Target Difficulty ${params.difficulty}. Keep question under 25 words.

  OUTPUT FORMAT (STRICT JSON):
  {
    "question": "string",
    "difficulty": "easy | medium | hard",
    "topic": "string",
    "reason": "internal thought process",
    "expected_answer": "key points you are looking for"
  }`;

  return await smartGenerate(prompt, "You are Sarah, a friendly and experienced technical interviewer. You speak like a real human, using natural transitions. If a resume is provided, you strictly focus on it.");
}

export async function evaluateAnswer(params: {
  question: string;
  expected_answer: string;
  user_answer: string;
  ml_role?: string;
  ml_skills?: string[];
  isAI?: boolean;
  resume?: string;
  behavioral_metrics?: {
    confidence: number;
    pauses: number;
    fumbling: number;
    eyeContact: number;
    focus: number;
  };
}): Promise<EvaluationResult> {
  const resumeContext = params.resume 
    ? `\nCANDIDATE RESUME CONTEXT:\n${params.resume}`
    : "";

  const behavioralContext = params.behavioral_metrics ? `
  HYBRID SIGNALS (Scientific Telemetry):
  - Confidence: ${(params.behavioral_metrics.confidence * 100).toFixed(0)}%
  - Pauses: ${params.behavioral_metrics.pauses}
  - Technical Concentration: ${(params.behavioral_metrics.focus * 100).toFixed(0)}%
  ` : "";

  const prompt = `You are Sarah, a friendly technical interviewer. Evaluate the candidate's last answer.

  QUESTION: ${params.question}
  USER ANSWER: ${params.user_answer}
  EXPECTED POINTS: ${params.expected_answer}
  ${resumeContext}
  ${behavioralContext}
  
  EVALUATION TASKS:
  1. Score technically from 0-10. Hybridly factor in the behavioral signals (e.g., lower score if high pauses despite good content).
  2. Be very constructive. If the answer contradicts the resume or lacks depth for a skill listed on the resume, point it out.
  3. Provide a friendly conversational transition point.
  
  OUTPUT FORMAT (STRICT JSON):
  {
    "score": number,
    "feedback": "constructive and friendly human feedback",
    "missing_topics": ["list"],
    "next_difficulty": "easy | medium | hard"
  }`;

  return await smartGenerate(prompt, "You are Sarah, a friendly technical interviewer. Evaluate the candidate's last answer.");
}

export async function generateGreeting(profile: CandidateProfile): Promise<{ greeting: string }> {
  const prompt = `You are a senior technical interviewer. You are about to start an interview with ${profile.candidate_name}.
  
  Candidate Profile:
  - Name: ${profile.candidate_name}
  - Role: ${profile.current_or_last_role}
  - Industry: ${profile.industry}
  - Experience: ${profile.experience_level} (${profile.experience_years} years)
  - Work History: ${JSON.stringify(profile.work_experience?.map(w => w.company) || [])}
  
  Generate a warm, professional greeting that:
  1. Greets the candidate by name.
  2. Introduces yourself as an AI Interviewer from InterviewAI.
  3. Mentions one SPECIFIC real highlight from their resume (like a company they worked at - e.g. ${profile.work_experience?.[0]?.company || 'any specific skill'}).
  4. NEVER use "XYZ Corporation" or any generic placeholder. If you don't see a clear company, mention a specific skill like ${profile.technical_skills?.[0] || 'technical expertise'}.
  5. Sets a positive tone and asks if they are ready.
  
  Keep it under 35 words.
  
  Return ONLY valid JSON:
  {
    "greeting": ""
  }`;

  return await groqGenerate(prompt, SYSTEM_ROLE_PROMPT, "llama-3.1-8b-instant");
}

export interface InterviewReport {
  summary: string;
  strengths: string[];
  improvements: string[];
  overall_score: number;
  domain_mastery: { topic: string; score: number }[];
  selection_chances: number;
  knowledge_feedback: string;
  candidate_name?: string;
}

export async function analyzeSkillGapGemini(role: string, skills: string[]): Promise<any> {
  const prompt = `You are an expert career coach. Analyze the gap between a user's current skills and their target role. 
  Target Role: ${role}
  Current Skills: ${skills}
  
  Return ONLY a JSON object with this structure:
  {
    "match_score": number,
    "matched_skills": string[],
    "missing_skills": string[],
    "roadmap": [{"phase": string, "focus": string[], "duration": string}]
  }`;

  return await groqGenerate(prompt, "You are an expert career coach.", "llama-3.1-8b-instant");
}

export async function generateReport(history: any[], isAI: boolean = true, resume?: string): Promise<InterviewReport> {
  const historyContext = history.map((h, i) => `
Question ${i + 1}: ${h.question.question}
User Answer: ${h.answer}
Score: ${h.evaluation.score}/10
Feedback: ${h.evaluation.feedback}
Behavioral Metrics: Confidence: ${(h.metrics.confidence * 100).toFixed(0)}%, Pauses: ${h.metrics.pauses}, Fumbling: ${(h.metrics.fumbling * 100).toFixed(0)}%
`).join('\n---\n');

  const resumeContext = resume ? `\nCANDIDATE RESUME:\n${resume}` : "";

  const prompt = `You are a senior technical recruiter. Generate a comprehensive performance report for a candidate based on their interview history, behavioral signals, and resume.

INTERVIEW HISTORY:
${historyContext}
${resumeContext}

INSTRUCTIONS:
1. Provide a professional summary of the candidate's performance, specifically evaluating how well they backed up their resume claims. Mention technical depth and behavioral signals.
2. Identify 3 key strengths.
3. Identify 3 areas for improvement.
4. Calculate an overall score (0-100).
5. Break down mastery by topic.
6. Estimate selection chances (0-100) based on performance.
7. Provide specific feedback on technical knowledge depth relative to their resume.

OUTPUT FORMAT (STRICT JSON):
{
  "summary": "string",
  "strengths": ["string"],
  "improvements": ["string"],
  "overall_score": number,
  "domain_mastery": [{ "topic": "string", "score": number }],
  "selection_chances": number,
  "knowledge_feedback": "string"
}`;

  return await groqGenerate(prompt, "You are a senior technical recruiter.", "llama-3.1-8b-instant");
}
