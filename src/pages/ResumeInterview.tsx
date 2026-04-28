import * as pdfjsLib from 'pdfjs-dist';
import pdfWorker from 'pdfjs-dist/build/pdf.worker.mjs?url';

if (typeof window !== 'undefined') {
  pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorker;
}

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';
import { 
  AreaChart, 
  Area, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  Radar
} from 'recharts';
import { 
  Upload, 
  Play, 
  Send, 
  X, 
  CheckCircle2, 
  AlertCircle, 
  Timer,
  BarChart2,
  BrainCircuit,
  User,
  ArrowLeft,
  Sparkles,
  Mic,
  MicOff,
  StopCircle,
  MessageSquare,
  Video,
  ShieldCheck,
  TrendingUp,
  FileText,
  Target,
  Award,
  Zap
} from 'lucide-react';
import { CameraPreview } from '@/components/interview/CameraPreview';
import { 
  analyzeResume, 
  generateInterviewPlan, 
  evaluateAnswerRealTime, 
  generateFollowUp, 
  generateComprehensiveReport,
  generateGreeting,
  CandidateProfile,
  InterviewPlan,
  RealTimeEvaluation,
  ComprehensiveReport,
  InterviewQuestion, 
  InterviewReport 
} from '@/lib/gemini';
import { cn } from '@/lib/utils';
import Markdown from 'react-markdown';
import { db, auth } from '@/lib/firebase';
import { collection, addDoc, serverTimestamp } from 'firebase/firestore';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { useAuth } from '@/hooks/useAuth';
import { calculateHybridScore, validateUniqueQuestion, calculateRelevance } from '@/lib/scoring';
import { updateTrainingStreak } from '@/lib/user';

interface ChatMessage {
  role: 'ai' | 'user';
  content: string;
  timestamp: Date;
}

export const ResumeInterview = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [manualText, setManualText] = useState("");
  const [showManualInput, setShowManualInput] = useState(false);
  const [isStarted, setIsStarted] = useState(false);
  const [isFinished, setIsFinished] = useState(false);
  const [resumeText, setResumeText] = useState("");
  const [resumeName, setResumeName] = useState("");
  const [chat, setChat] = useState<ChatMessage[]>([]);
  const [currentQuestion, setCurrentQuestion] = useState<InterviewQuestion | null>(null);
  const [userAnswer, setUserAnswer] = useState("");
  const [isEvaluating, setIsEvaluating] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [history, setHistory] = useState<any[]>([]);
  const [metrics, setMetrics] = useState({ 
    confidence: 0, 
    pauses: 0, 
    fumbling: 0, 
    isUserDetected: false,
    focus: 0,
    eyeContact: 0
  });
  const [aggregateMetrics, setAggregateMetrics] = useState<{
    confidence: number[];
    pauses: number;
    fumbling: number[];
    focus: number[];
    eyeContact: number[];
  }>({ confidence: [], pauses: 0, fumbling: [], focus: [], eyeContact: [] });
  const [isListening, setIsListening] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState("");
  const [isSoundDetected, setIsSoundDetected] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<InterviewReport | null>(null);
  const [showLocalAnalytics, setShowLocalAnalytics] = useState(false);
  const [isQuestionAsked, setIsQuestionAsked] = useState(false);
  const [isThinking, setIsThinking] = useState(false);
  const [askedQuestions, setAskedQuestions] = useState<string[]>([]);
  
  // New state for advanced flow
  const [candidateProfile, setCandidateProfile] = useState<CandidateProfile | null>(null);
  const [interviewPlan, setInterviewPlan] = useState<InterviewPlan | null>(null);
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [isFollowUp, setIsFollowUp] = useState(false);
  const [currentQuestionData, setCurrentQuestionData] = useState<any>(null);
  const [detailedHistory, setDetailedHistory] = useState<any[]>([]);

  const recognitionRef = useRef<any>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const silenceTimerRef = useRef<NodeJS.Timeout | null>(null);
  const isListeningRef = useRef(false);
  const userAnswerRef = useRef("");
  const interimTranscriptRef = useRef("");
  const isEndingRef = useRef(false);
  const isProcessingRef = useRef(false);

  // Local metrics calculation
  const calculateLocalMetrics = (history: any[]) => {
    const wordCount = history.reduce((acc, h) => acc + h.answer.split(/\s+/).length, 0);
    // Use actual history length for more accurate time estimate (assuming ~45s per exchange)
    const totalTime = history.length * 45; 
    const wpm = Math.round(wordCount / (totalTime / 60));
    
    // Aggregate AI-detected technical scores for relevance pillar
    const avgAIScore = history.reduce((acc, h) => acc + (h.score || 0), 0) / Math.max(1, history.length);
    const relevanceScore = Math.min(100, Math.round(avgAIScore * 10));

    return { wpm, relevanceScore, wordCount };
  };

  useEffect(() => {
    // Pre-load voices
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      window.speechSynthesis.getVoices();
      const handleVoicesChanged = () => window.speechSynthesis.getVoices();
      window.speechSynthesis.addEventListener('voiceschanged', handleVoicesChanged);
      return () => window.speechSynthesis.removeEventListener('voiceschanged', handleVoicesChanged);
    }
  }, []);

  // Auto-scroll chat
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chat, interimTranscript, userAnswer]);

  // Clean up on unmount
  useEffect(() => {
    return () => {
      stopAI();
      if (recognitionRef.current) {
        recognitionRef.current.stop();
      }
      if (silenceTimerRef.current) {
        clearTimeout(silenceTimerRef.current);
      }
    };
  }, []);

  const stopAI = () => {
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.src = "";
    }
  };

  const resetSilenceTimer = () => {
    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current);
    }
    
    const combinedContent = (userAnswerRef.current + " " + interimTranscriptRef.current).trim();
    
    // Only auto-submit if there is meaningful content
    if (combinedContent.length > 10) {
      silenceTimerRef.current = setTimeout(() => {
        if (recognitionRef.current && isListeningRef.current) {
          // Additional safety: don't auto-submit if content is very likely just fillers
          const wordCount = combinedContent.split(/\s+/).length;
          if (wordCount < 4) {
            console.log("Auto-submit skipped: content too short.");
            return;
          }
          
          console.log("Auto-submitting due to silence...");
          handleSubmit();
        }
      }, 5000); // 5 seconds of silence after speaking triggers submit
    }
  };

  const handleResumeUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      setResumeName(files.length > 1 ? `${files.length} resumes uploaded` : files[0].name);
      setError(null);
      setIsGenerating(true);
      
      try {
        let combinedText = "";

        for (const file of Array.from(files)) {
          console.log("Starting resume parse for:", file.name, "Type:", file.type);
          let fileText = "";

          if (file.type === "application/pdf") {
            const arrayBuffer = await file.arrayBuffer();
            const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
            
            for (let i = 1; i <= pdf.numPages; i++) {
              try {
                const page = await pdf.getPage(i);
                const textContent = await page.getTextContent();
                
                const pageText = textContent.items
                  .map((item: any) => item.str || '')
                  .join(' ');
                
                fileText += pageText + "\n";
              } catch (pageErr) {
                console.error(`Error parsing page ${i} of ${file.name}:`, pageErr);
              }
            }
          } else {
            fileText = await file.text();
          }
          
          // Normalize text: remove non-printable characters and extra whitespace
          const normalized = fileText
            .replace(/[^\x20-\x7E\s]/g, '') // Keep basic ASCII, whitespace, and printable
            .replace(/\s+/g, ' ')
            .trim();

          combinedText += `--- RESUME START: ${file.name} ---\n${normalized}\n--- RESUME END ---\n\n`;
        }

        const cleanText = combinedText.trim().slice(0, 30000); 
        
        if (cleanText.length < 50) {
          throw new Error("No significant text content could be extracted. Please ensure the files are not protected.");
        }

        setResumeText(cleanText);
        
        // Pre-analyze resume context
        const profile = await analyzeResume(cleanText);
        setCandidateProfile(profile);
        console.log("Forensic pre-analysis complete for multi-resume context");
        
      } catch (err: any) {
        console.error("Critical error parsing resumes:", err);
        setError(err.message || "Failed to parse the resumes.");
      } finally {
        setIsGenerating(false);
      }
    }
  };

  const handleManualSubmit = async () => {
    if (manualText.length < 100) {
      setError("Please paste a more detailed resume (at least 100 characters).");
      return;
    }
    
    setIsGenerating(true);
    setError(null);
    try {
      const cleanText = manualText.trim().slice(0, 20000);
      setResumeText(cleanText);
      setResumeName("Pasted Resume");
      
      const profile = await analyzeResume(cleanText);
      setCandidateProfile(profile);
      console.log("Forensic analysis complete for pasted text");
      setShowManualInput(false);
    } catch (err: any) {
      console.error("Error analyzing pasted text:", err);
      setError(err.message || "Failed to analyze the pasted resume.");
    } finally {
      setIsGenerating(false);
    }
  };

  const handleMetricsUpdate = useCallback((newMetrics: any) => {
    setMetrics(prev => ({ ...prev, ...newMetrics }));
    
    if (isQuestionAsked) {
      setAggregateMetrics(prev => ({
        ...prev,
        confidence: [...prev.confidence, newMetrics.confidence || 0],
        fumbling: [...prev.fumbling, newMetrics.fumbling || 0],
        focus: [...prev.focus, newMetrics.focus || 0],
        eyeContact: [...prev.eyeContact, newMetrics.eyeContact || 0],
        pauses: newMetrics.pauses || prev.pauses
      }));
    }
  }, [isQuestionAsked]);

  const handleSpeak = (text: string, isFiller: boolean = false): Promise<void> => {
    return new Promise((resolve) => {
      // Add to chat immediately for AI response visual - Record everything spoken
      setChat(prev => [...prev, { role: 'ai', content: text, timestamp: new Date() }]);
      
      setIsQuestionAsked(false);

      // Stop existing speech
      if (typeof window !== 'undefined' && window.speechSynthesis) {
        window.speechSynthesis.cancel();
        
        const utterance = new SpeechSynthesisUtterance(text);
        
        // Select the clearest possible voice from the system
        const voices = window.speechSynthesis.getVoices();
        const preferredVoice = [...voices].sort((a, b) => {
          const getQuality = (v: SpeechSynthesisVoice) => {
            const n = v.name.toLowerCase();
            if (n.includes('google') && (n.includes('us english') || n.includes('uk english'))) return 100;
            if (n.includes('premium') || n.includes('natural')) return 90;
            if (n.includes('samantha') || n.includes('hazel')) return 80;
            if (n.includes('zira') || n.includes('female')) return 70;
            if (v.lang.startsWith('en')) return 50;
            return 0;
          };
          return getQuality(b) - getQuality(a);
        }).find(v => v.lang.startsWith('en')) || voices[0];

        if (preferredVoice) {
          utterance.voice = preferredVoice;
        }
        
        // Standardize parameters for maximum clarity
        utterance.rate = 1.0; 
        utterance.pitch = 1.0;
        utterance.volume = 1.0;
        
        utterance.onend = () => {
          if (!isFiller) {
            setIsQuestionAsked(true);
            startListening();
          }
          resolve();
        };

        utterance.onerror = (e) => {
          console.error("Speech error:", e);
          resolve();
        };

        window.speechSynthesis.speak(utterance);
      } else {
        // Final fallback if no TTS available
        if (!isFiller) {
          setIsQuestionAsked(true);
          setTimeout(() => {
            startListening();
            resolve();
          }, 1000);
        } else {
          resolve();
        }
      }
    });
  };

  const startInterview = async () => {
    if (!resumeText) {
      setError("Please upload your resume first.");
      return;
    }

    setIsStarted(true);
    setIsThinking(true);
    setError(null);
    
    try {
      // Step 1: Analyze Resume (If not already pre-analyzed)
      let profile = candidateProfile;
      if (!profile) {
        profile = await analyzeResume(resumeText);
        setCandidateProfile(profile);
      }

      // Step 2: Generate Interview Plan (Silent for user)
      const plan = await generateInterviewPlan(profile);
      setInterviewPlan(plan);
      
      // Step 3: Start with Greeting
      const greetingData = await generateGreeting(profile);
      
      // Step 4: Start with first question
      const firstQ = plan.questions[0];
      setCurrentQuestionIndex(0);
      setCurrentQuestionData(firstQ);
      
      const legacyQ: InterviewQuestion = {
        question: firstQ.question,
        difficulty: plan.interview_plan.difficulty_level as any,
        topic: firstQ.phase,
        expected_answer: firstQ.ideal_answer_keywords.join(', ')
      };
      
      setCurrentQuestion(legacyQ);
      setAskedQuestions([firstQ.question]);
      
      // Combine greeting and first question for a realistic start
      handleSpeak(greetingData.greeting + " Let's begin. " + firstQ.question);
    } catch (err: any) {
      console.error("Start interview error:", err);
      setError(err.message || "Failed to start interview.");
      setIsStarted(false);
    } finally {
      setIsThinking(false);
      setIsGenerating(false);
    }
  };

  const stopListening = () => {
    isListeningRef.current = false;
    if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch (e) {}
    }
    setIsListening(false);
    setInterimTranscript("");
  };

  const startListening = () => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    
    if (!SpeechRecognition) {
      setError("Speech recognition is not supported in this browser.");
      return;
    }

    if (isListeningRef.current) return;

    isListeningRef.current = true;
    stopAI(); // Stop AI if it's speaking when we start listening

    const recognition = new SpeechRecognition();
    recognitionRef.current = recognition;
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = navigator.language || 'en-US';

    recognition.onstart = () => {
      console.log("Speech recognition started with language:", recognition.lang);
      setIsListening(true);
      setInterimTranscript("");
      resetSilenceTimer();
    };

    recognition.onresult = (event: any) => {
      console.log("Speech recognition result received", event);
      setIsSoundDetected(true);
      
      let final = '';
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; ++i) {
        const transcript = event.results[i][0].transcript;
        if (event.results[i].isFinal) {
          final += transcript;
        } else {
          interim += transcript;
        }
      }
      
      if (final) {
        console.log("Final transcript segment:", final);
        userAnswerRef.current += (userAnswerRef.current ? ' ' : '') + final;
        setUserAnswer(userAnswerRef.current);
        interimTranscriptRef.current = "";
        setInterimTranscript("");
      } else {
        interimTranscriptRef.current = interim;
        setInterimTranscript(interim);
      }

      resetSilenceTimer();
      // Reset sound detection after a delay
      setTimeout(() => setIsSoundDetected(false), 1000);
    };

    recognition.onerror = (event: any) => {
      if (event.error === 'no-speech') {
        // No-speech is a common "noise" error when the user is thinking.
        // We handle it silently as onend will trigger the restart if isListeningRef is true.
        return;
      }
      
      console.error("Speech recognition error:", event.error);
      
      if (event.error === 'not-allowed') {
        setError("Microphone access denied. Please check your browser permissions.");
        isListeningRef.current = false;
        setIsListening(false);
      } else if (event.error === 'network') {
        setError("Network error during speech recognition. Please check your connection.");
        isListeningRef.current = false;
        setIsListening(false);
      } else {
        // For other fatal errors
        isListeningRef.current = false;
        setIsListening(false);
      }
      
      setInterimTranscript("");
      if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
    };

    recognition.onend = () => {
      console.log("Speech recognition ended. Intended state:", isListeningRef.current);
      
      // If we are still supposed to be listening, and this is still the active instance,
      // restart with a small delay to avoid busy-loops
      if (isListeningRef.current && recognitionRef.current === recognition) {
        setTimeout(() => {
          if (isListeningRef.current && recognitionRef.current === recognition) {
            console.log("Restarting speech recognition...");
            try {
              recognition.start();
            } catch (err: any) {
              // Gracefully handle "already started" or similar errors
              if (err?.message?.includes('already started')) {
                return;
              }
              console.error("Failed to restart speech recognition:", err);
              setIsListening(false);
              isListeningRef.current = false;
            }
          }
        }, 400); // Slightly longer timeout
      } else if (!isListeningRef.current) {
        setIsListening(false);
        setInterimTranscript("");
        if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
      }
    };
    
    try {
      recognition.start();
    } catch (err) {
      console.error("Failed to start speech recognition:", err);
      setError("Failed to start microphone. Please refresh and try again.");
      isListeningRef.current = false;
    }
  };

  const toggleListening = () => {
    if (isListening) {
      stopListening();
    } else {
      startListening();
    }
  };

  const handleSubmit = async () => {
    if (isProcessingRef.current || isEvaluating || isThinking) return;
    
    const currentAnswer = (userAnswerRef.current + " " + interimTranscriptRef.current).trim();
    if (!currentAnswer || !candidateProfile || !currentQuestionData) return;
    
    isProcessingRef.current = true;
    stopAI();
    stopListening();
    
    setChat(prev => [...prev, { role: 'user', content: currentAnswer, timestamp: new Date() }]);
    setUserAnswer("");
    userAnswerRef.current = "";
    interimTranscriptRef.current = "";
    setInterimTranscript("");

    setIsEvaluating(true);
    setIsThinking(true);
    
  try {
    // Real-time evaluation
    const evaluation = await evaluateAnswerRealTime({
      profile: candidateProfile,
      question: currentQuestionData.question,
      answer: currentAnswer,
      keywords: currentQuestionData.ideal_answer_keywords || [],
      history: detailedHistory,
      behavioral_metrics: { ...metrics }
    });
    
    const historyEntry = {
      question: currentQuestionData.question,
      answer: currentAnswer,
      score: evaluation.score,
      what_was_good: evaluation.what_was_good,
      what_was_missing: evaluation.what_was_missing,
      phase: currentQuestionData.phase,
      metrics: { ...metrics }
    };
    
    const updatedDetailedHistory = [...detailedHistory, historyEntry];
    setDetailedHistory(updatedDetailedHistory);

    // Combine transition and next question to avoid overlapping/repeating issues
    let combinedSpeech = "";
    if (evaluation.interviewer_response) {
      combinedSpeech += evaluation.interviewer_response + " ";
    }

    // Decide next step
    if ((evaluation.next_action === 'follow_up' || evaluation.next_action === 'probe_deeper') && !isFollowUp) {
      const followUp = await generateFollowUp({
        answer: currentAnswer,
        question: currentQuestionData.question,
        score: evaluation.score,
        missing: evaluation.what_was_missing || "details",
        profile: candidateProfile!,
        history: askedQuestions
      });
      
      setIsFollowUp(true);
      const nextQData = {
        ...currentQuestionData,
        question: followUp.follow_up_question,
        phase: 'follow_up'
      };
      setCurrentQuestionData(nextQData);
      setCurrentQuestion({
        question: followUp.follow_up_question,
        difficulty: 'medium',
        topic: 'follow_up'
      });
      setAskedQuestions(prev => [...prev, followUp.follow_up_question]);
        
        combinedSpeech += followUp.follow_up_question;
        await handleSpeak(combinedSpeech);
      } else {
        const nextIndex = currentQuestionIndex + 1;
        setIsFollowUp(false);
        
        if (nextIndex < (interviewPlan?.questions.length || 0)) {
          setCurrentQuestionIndex(nextIndex);
          const nextQ = interviewPlan!.questions[nextIndex];
          setCurrentQuestionData(nextQ);
          setCurrentQuestion({
            question: nextQ.question,
            difficulty: 'medium',
            topic: nextQ.phase
          });
          setAskedQuestions(prev => [...prev, nextQ.question]);
          
          combinedSpeech += nextQ.question;
          await handleSpeak(combinedSpeech);
        } else {
          // If there's a final response, speak it before finishing
          if (combinedSpeech.trim()) {
            await handleSpeak(combinedSpeech, true);
          }
          await finishInterview(updatedDetailedHistory);
        }
      }
    } catch (err: any) {
      console.error("Handle submit error:", err);
      setError(err.message || "Failed to process answer.");
    } finally {
      setIsEvaluating(false);
      setIsThinking(false);
      isProcessingRef.current = false;
    }
  };

  const finishInterview = async (finalDetailedHistory: any[]) => {
    isEndingRef.current = true;
    isListeningRef.current = false;
    stopAI();
    stopListening();
    
    setIsGenerating(true);
    setIsThinking(true);

    try {
      const safeAvg = (arr: number[]) => {
        const valid = arr.filter(v => typeof v === 'number' && !isNaN(v));
        return valid.length > 0 ? valid.reduce((a, b) => a + b, 0) / valid.length : 0;
      };

      const avgFocus = safeAvg(aggregateMetrics.focus);
      const avgEyeContact = safeAvg(aggregateMetrics.eyeContact);
      const avgConfidence = safeAvg(aggregateMetrics.confidence);
      const avgNervousness = safeAvg(aggregateMetrics.fumbling);
      
      // Calculate a realistic blink rate (normal is 15-20, increases with nervousness/stress)
      const calculatedBlinkRate = Math.round(15 + (avgNervousness * 25));

      // 1. Calculate Algorithmic Metrics (DETERMINISTIC)
      const localMetrics = calculateLocalMetrics(finalDetailedHistory);
      const avgTechnicalScore = finalDetailedHistory.reduce((acc, h) => acc + (h.score || 0), 0) / Math.max(1, finalDetailedHistory.length);
      
      // Count actual sentences for structural check
      const totalSentences = finalDetailedHistory.reduce((acc, h) => acc + h.answer.split(/[.!?]+/).length, 0);
      
      const fillerWords = ['um', 'uh', 'like', 'actually', 'basically'];
      const totalFillers = finalDetailedHistory.reduce((acc, h) => {
        const text = h.answer.toLowerCase();
        return acc + fillerWords.reduce((sum, word) => sum + (text.split(word).length - 1), 0);
      }, 0);

      const hybridMetrics = {
        wpm: localMetrics.wpm,
        relevanceScore: localMetrics.relevanceScore,
        confidence: avgConfidence,
        focus: avgFocus,
        eyeContact: avgEyeContact,
        technicalAccuracy: avgTechnicalScore,
        fillerWordCount: totalFillers,
        sentenceCount: totalSentences
      };

      const finalHybridScore = calculateHybridScore(hybridMetrics);

      // 2. Generate Comprehensive Report (AI + DATA GUIDED)
      const reportData = await generateComprehensiveReport({
        profile: candidateProfile!,
        transcript: finalDetailedHistory,
        hybridScore: finalHybridScore,
        behavioral: {
          eyeContact: Math.round(avgEyeContact * 100),
          nervousness: Math.round(avgNervousness * 100),
          presence: Math.round(avgFocus * 100),
          blinkRate: calculatedBlinkRate,
          pauses: aggregateMetrics.pauses,
          wpm: localMetrics.wpm
        }
      });
      
      if (!reportData || !reportData.report) {
        throw new Error("Invalid report data structure received");
      }

      // 3. Map to final structure using Hybrid Score as owner
      const legacyReport: InterviewReport = {
        summary: reportData.report.combined_audit_feedback || "",
        overall_score: finalHybridScore, // Using our calculated hybrid score
        selection_chances: finalHybridScore,
        strengths: reportData.report.top_strengths || [],
        improvements: reportData.report.top_weaknesses || [],
        domain_mastery: Object.entries(reportData.report.scores || {}).map(([topic, score]) => ({ 
          topic: topic.replace(/_/g, ' '), 
          score: (score as number) || 0 
        })),
        knowledge_feedback: reportData.report.motivational_message || "Assessment completed.",
        candidate_name: reportData.report.candidate_name
      };

      setReport(legacyReport);
      
      if (user) {
        await addDoc(collection(db, 'interview_sessions'), {
          userId: user.uid,
          type: 'resume',
          resumeName,
          score: finalHybridScore,
          history: finalDetailedHistory,
          report: reportData.report,
          metrics: {
            ...hybridMetrics,
            avgNervousness,
            totalPauses: aggregateMetrics.pauses
          },
          timestamp: serverTimestamp()
        });

        await updateTrainingStreak(user.uid);
      }
      
      setIsFinished(true);
    } catch (err) {
      console.error("Finish error:", err);
      setError("Failed to generate report.");
      setIsFinished(true);
    } finally {
      setIsGenerating(false);
      setIsThinking(false);
    }
  };

  const downloadReport = () => {
    if (!report) return;
    
    const doc = new jsPDF();
    const pageWidth = doc.internal.pageSize.getWidth();
    
    // Header
    doc.setFillColor(79, 70, 229); // Indigo-600
    doc.rect(0, 0, pageWidth, 40, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(24);
    doc.text('Interview Performance Report', 20, 25);
    
    doc.setTextColor(0, 0, 0);
    doc.setFontSize(12);
    doc.text(`Candidate: ${candidateProfile?.candidate_name || report.candidate_name || user?.displayName || 'Candidate'}`, 20, 50);
    doc.text(`Date: ${new Date().toLocaleDateString()}`, 20, 57);
    doc.text(`Interview Type: Experience Audit (Groq Intelligence)`, 20, 64);
    
    // Combined Feedback
    doc.setFontSize(16);
    doc.text('Audit Assessment & Feedback', 20, 80);
    doc.setFontSize(10);
    const splitSummary = doc.splitTextToSize(report.summary, pageWidth - 40);
    doc.text(splitSummary, 20, 87);
    
    let yPos = 87 + (splitSummary.length * 5) + 10;
    
    // Knowledge/Next Steps
    doc.setFontSize(14);
    doc.text('Auditor Verdict & Strategic Advice', 20, yPos);
    yPos += 7;
    doc.setFontSize(9);
    const splitKnowledge = doc.splitTextToSize(report.knowledge_feedback, pageWidth - 40);
    doc.text(splitKnowledge, 20, yPos);

    yPos += (splitKnowledge.length * 5) + 10;

    // Scores
    doc.setFontSize(16);
    doc.text('Performance Scores', 20, yPos);
    yPos += 7;
    
    autoTable(doc, {
      startY: yPos,
      head: [['Metric', 'Score']],
      body: [
        ['Overall Score', `${report.overall_score}%`],
        ['Selection Chances', `${report.selection_chances}%`],
        ...(report.domain_mastery || []).map(dm => [dm.topic, `${dm.score}%`])
      ],
      theme: 'striped',
      headStyles: { fillColor: [79, 70, 229] }
    });
    
    yPos = (doc as any).lastAutoTable.finalY + 15;
    
    // Strengths
    doc.setFontSize(16);
    doc.text('Key Strengths', 20, yPos);
    yPos += 7;
    doc.setFontSize(10);
    const strengths = report.strengths || [];
    if (strengths.length > 0) {
      strengths.forEach(s => {
        doc.text(`• ${s}`, 25, yPos);
        yPos += 5;
      });
    } else {
      doc.text('• None', 25, yPos);
      yPos += 5;
    }

    yPos += 5;
    // Improvements
    doc.setFontSize(16);
    doc.text('Areas for Improvement', 20, yPos);
    yPos += 7;
    doc.setFontSize(10);
    const improvements = report.improvements || [];
    if (improvements.length > 0) {
      improvements.forEach(im => {
        doc.text(`• ${im}`, 25, yPos);
        yPos += 5;
      });
    } else {
      doc.text('• None', 25, yPos);
      yPos += 5;
    }

    yPos += 10;
    // Telemetry Logs
    doc.setFontSize(16);
    doc.text('System Telemetry & Atmospheric Logs', 20, yPos);
    yPos += 7;
    
    const validConf = aggregateMetrics.confidence.filter(v => typeof v === 'number' && !isNaN(v));
    const avgConf = validConf.length > 0 ? validConf.reduce((a, b) => a + b, 0) / validConf.length : 0;
    
    const validEye = aggregateMetrics.eyeContact.filter(v => typeof v === 'number' && !isNaN(v));
    const avgEye = validEye.length > 0 ? validEye.reduce((a, b) => a + b, 0) / validEye.length : 0;

    const validFocus = aggregateMetrics.focus.filter(v => typeof v === 'number' && !isNaN(v));
    const avgFocus = validFocus.length > 0 ? validFocus.reduce((a, b) => a + b, 0) / validFocus.length : 0;

    autoTable(doc, {
      startY: yPos,
      head: [['Sensor Log', 'Audit Reading']],
      body: [
        ['Vocal Confidence Index', `${(avgConf * 100).toFixed(1)}%`],
        ['Visual Eye Contact Telemetry', `${(avgEye * 100).toFixed(1)}%`],
        ['Presence & Focus Centering', `${(avgFocus * 100).toFixed(1)}%`],
        ['Atmospheric Gap Analysis (Pauses)', `${aggregateMetrics.pauses} detections`]
      ],
      theme: 'grid',
      headStyles: { fillColor: [51, 65, 85] }
    });
    
    doc.save(`Experience_Audit_Report_${new Date().getTime()}.pdf`);
  };

  const handleExit = () => {
    isEndingRef.current = true;
    isListeningRef.current = false;
    stopAI();
    stopListening();
    
    // Kill all active hooks and listeners
    if (recognitionRef.current) {
      recognitionRef.current.onend = null;
      recognitionRef.current.stop();
      recognitionRef.current = null;
    }
    if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
    
    navigate('/');
  };

  if (isFinished) {
    return (
      <div className="max-w-4xl mx-auto space-y-8 pb-20">
        <header className="text-center space-y-4">
          <div className="w-20 h-20 bg-emerald-500/10 rounded-full flex items-center justify-center mx-auto ring-1 ring-emerald-500/20">
            <CheckCircle2 className="text-emerald-500" size={40} />
          </div>
          <h1 className="text-4xl font-bold text-white">Interview Report</h1>
          <p className="text-slate-400">Based on your resume and interview performance.</p>
        </header>

        {report && (
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-slate-900/50 border border-slate-800/50 rounded-3xl p-8 space-y-8 backdrop-blur-md"
          >
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="bg-indigo-500/10 border border-indigo-500/20 p-6 rounded-2xl text-center">
                <p className="text-slate-400 text-xs uppercase tracking-widest mb-2">Overall Score</p>
                <p className="text-4xl font-bold text-indigo-400">{report.overall_score}%</p>
              </div>
              <div className="bg-emerald-500/10 border border-emerald-500/20 p-6 rounded-2xl text-center">
                <p className="text-slate-400 text-xs uppercase tracking-widest mb-2">Selection Probability Chance</p>
                <p className="text-4xl font-bold text-emerald-400">{report.selection_chances}%</p>
              </div>
              <div className="bg-amber-500/10 border border-amber-500/20 p-6 rounded-2xl text-center">
                <p className="text-slate-400 text-xs uppercase tracking-widest mb-2">Confidence</p>
                <p className="text-4xl font-bold text-amber-400">
                  {(() => {
                    const valid = aggregateMetrics.confidence.filter(v => typeof v === 'number' && !isNaN(v));
                    const avg = valid.length > 0 ? valid.reduce((a, b) => a + b, 0) / valid.length : 0;
                    return (avg * 100).toFixed(0);
                  })()}%
                </p>
              </div>
            </div>

            <div className="space-y-4">
              <h3 className="text-xl font-bold text-white flex items-center gap-2">
                <Sparkles size={20} className="text-indigo-400" />
                Audit Assessment & Forensic Feedback
              </h3>
              <div className="bg-slate-800/30 p-6 rounded-2xl border border-slate-700/30">
                <p className="text-slate-300 leading-relaxed font-medium italic">"{report.summary}"</p>
                <div className="mt-4 pt-4 border-t border-slate-700/30">
                  <p className="text-indigo-400 text-xs font-bold uppercase tracking-widest">Next Career Move Strategy</p>
                  <p className="text-slate-400 text-sm leading-relaxed mt-2">{report.knowledge_feedback}</p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
              <div className="space-y-4">
                <h4 className="text-sm font-bold text-emerald-400 uppercase tracking-widest flex items-center gap-2">
                  <Award size={16} />
                  Strengths
                </h4>
                <ul className="space-y-3">
                  {(report.strengths || []).length > 0 ? (report.strengths || []).map((s, i) => (
                    <li key={i} className="flex items-start gap-3 text-slate-300 text-sm bg-emerald-500/5 p-3 rounded-xl border border-emerald-500/10 hover:border-emerald-500/20 transition-all">
                      <CheckCircle2 size={14} className="text-emerald-500 shrink-0 mt-0.5" />
                      {s}
                    </li>
                  )) : (
                    <li className="text-slate-500 text-sm italic flex items-center gap-3">
                      <Zap size={14} className="text-slate-600" />
                      None Detected
                    </li>
                  )}
                </ul>
              </div>
              <div className="space-y-4">
                <h4 className="text-sm font-bold text-amber-400 uppercase tracking-widest flex items-center gap-2">
                  <Target size={16} />
                  Improvements
                </h4>
                <ul className="space-y-3">
                  {(report.improvements || []).length > 0 ? (report.improvements || []).map((im, i) => (
                    <li key={i} className="flex items-start gap-3 text-slate-300 text-sm bg-amber-500/5 p-3 rounded-xl border border-amber-500/10 hover:border-amber-500/20 transition-all">
                      <div className="w-1.5 h-1.5 rounded-full bg-amber-500 mt-1.5 shrink-0" />
                      {im}
                    </li>
                  )) : (
                    <li className="text-slate-500 text-sm italic flex items-center gap-3">
                      <Zap size={14} className="text-slate-600" />
                      None Identified
                    </li>
                  )}
                </ul>
              </div>
            </div>

            <div className="pt-8 border-t border-slate-800/50">
              <div className="flex items-center justify-between mb-6">
                <h4 className="text-lg font-bold text-white">Domain Mastery Index</h4>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {report.domain_mastery.map((dm, i) => (
                  <div key={i} className="bg-slate-800/30 p-4 rounded-2xl border border-slate-700/30">
                    <p className="text-xs text-slate-400 mb-1">{dm.topic}</p>
                    <p className="text-xl font-bold text-white">{dm.score}%</p>
                    <div className="w-full h-1 bg-slate-700 rounded-full mt-2 overflow-hidden">
                      <div 
                        className="h-full bg-indigo-500" 
                        style={{ width: `${dm.score}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-4">
              <button 
                onClick={downloadReport}
                className="flex-1 py-4 bg-indigo-600 hover:bg-indigo-500 text-white rounded-2xl font-bold transition-all flex items-center justify-center gap-2"
              >
                <Upload size={20} className="rotate-180" />
                Download PDF Report
              </button>
              <button 
                onClick={() => setShowLocalAnalytics(true)}
                className="flex-1 py-4 bg-slate-800 hover:bg-slate-700 text-white rounded-2xl font-bold transition-all flex items-center justify-center gap-2"
              >
                <BarChart2 size={20} />
                View Analytics
              </button>
            </div>
            
            <button 
              onClick={handleExit}
              className="w-full py-4 bg-slate-900 border border-slate-800 hover:bg-slate-800 text-slate-400 rounded-2xl font-bold transition-all"
            >
              Exit to Dashboard
            </button>
          </motion.div>
        )}

        {/* Local Analytics Modal View */}
        {showLocalAnalytics && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 overflow-hidden">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              onClick={() => setShowLocalAnalytics(false)}
              className="absolute inset-0 bg-slate-950/80 backdrop-blur-md"
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-5xl max-h-[90vh] overflow-y-auto relative z-10 shadow-2xl custom-scrollbar"
            >
              <div className="sticky top-0 bg-slate-900/80 backdrop-blur-md border-b border-slate-800 p-6 flex items-center justify-between z-20">
                <div className="flex items-center gap-3">
                  <BarChart2 className="text-indigo-400" size={24} />
                  <h3 className="text-xl font-bold text-white">Experience Audit Analytics</h3>
                </div>
                <button 
                  onClick={() => setShowLocalAnalytics(false)}
                  className="p-2 hover:bg-slate-800 rounded-xl transition-colors text-slate-400 hover:text-white"
                >
                  <X size={24} />
                </button>
              </div>

              <div className="p-8 space-y-8">
                <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
                  <div className="bg-slate-950/40 p-6 rounded-2xl border border-slate-800/50">
                    <p className="text-xs font-bold text-slate-500 uppercase mb-1">Vocal Authority</p>
                    <p className="text-3xl font-bold text-indigo-400">
                      {(aggregateMetrics.confidence.reduce((a, b) => a + b, 0) / Math.max(1, aggregateMetrics.confidence.length) * 100).toFixed(0)}%
                    </p>
                  </div>
                  <div className="bg-slate-950/40 p-6 rounded-2xl border border-slate-800/50">
                    <p className="text-xs font-bold text-slate-500 uppercase mb-1">Structural Accuracy</p>
                    <p className="text-3xl font-bold text-emerald-400">{report?.overall_score}%</p>
                  </div>
                  <div className="bg-slate-950/40 p-6 rounded-2xl border border-slate-800/50">
                    <p className="text-xs font-bold text-slate-500 uppercase mb-1">Eye Tracking</p>
                    <p className="text-3xl font-bold text-amber-400">
                      {(aggregateMetrics.eyeContact.reduce((a, b) => a + b, 0) / Math.max(1, aggregateMetrics.eyeContact.length) * 100).toFixed(0)}%
                    </p>
                  </div>
                  <div className="bg-slate-950/40 p-6 rounded-2xl border border-slate-800/50">
                    <p className="text-xs font-bold text-slate-500 uppercase mb-1">Focus Balance</p>
                    <p className="text-3xl font-bold text-blue-400">
                      {(aggregateMetrics.focus.reduce((a, b) => a + b, 0) / Math.max(1, aggregateMetrics.focus.length) * 100).toFixed(0)}%
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                  <div className="lg:col-span-2 space-y-6">
                    <h4 className="text-sm font-bold text-white uppercase tracking-widest">Question Mastery Trajectory</h4>
                    <div className="h-[300px] bg-slate-950/40 border border-slate-800/50 rounded-2xl p-6">
                       <ResponsiveContainer width="100%" height="100%">
                         <AreaChart data={detailedHistory.map((h, i) => ({
                           name: `Q${i+1}`,
                           score: (h.score || 0) * 10
                         }))}>
                           <defs>
                             <linearGradient id="colorScoreModal" x1="0" y1="0" x2="0" y2="1">
                               <stop offset="5%" stopColor="#6366f1" stopOpacity={0.3}/>
                               <stop offset="95%" stopColor="#6366f1" stopOpacity={0}/>
                             </linearGradient>
                           </defs>
                           <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
                           <XAxis dataKey="name" stroke="#64748b" fontSize={10} axisLine={false} tickLine={false} />
                           <YAxis stroke="#64748b" fontSize={10} axisLine={false} tickLine={false} />
                           <Tooltip 
                             contentStyle={{ backgroundColor: '#0f172a', border: '1px solid #1e293b', borderRadius: '12px' }}
                             itemStyle={{ color: '#818cf8', fontSize: '12px' }}
                           />
                           <Area type="monotone" dataKey="score" stroke="#6366f1" fillOpacity={1} fill="url(#colorScoreModal)" strokeWidth={2} />
                         </AreaChart>
                       </ResponsiveContainer>
                    </div>
                  </div>

                  <div className="bg-slate-950/40 border border-slate-800/50 rounded-2xl p-8 flex flex-col items-center justify-center">
                    <h4 className="text-xs font-bold text-white uppercase tracking-widest mb-6">Equilibrium Spectrum</h4>
                    <div className="h-[250px] w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <RadarChart cx="50%" cy="50%" outerRadius="80%" data={[
                          { subject: 'Accuracy', A: report?.overall_score || 0, fullMark: 100 },
                          { subject: 'Confidence', A: (aggregateMetrics.confidence.reduce((a, b) => a + b, 0) / Math.max(1, aggregateMetrics.confidence.length) * 100), fullMark: 100 },
                          { subject: 'Focus', A: (aggregateMetrics.focus.reduce((a, b) => a + b, 0) / Math.max(1, aggregateMetrics.focus.length) * 100), fullMark: 100 },
                          { subject: 'Presence', A: (aggregateMetrics.eyeContact.reduce((a, b) => a + b, 0) / Math.max(1, aggregateMetrics.eyeContact.length) * 100), fullMark: 100 },
                        ]}>
                          <PolarGrid stroke="#334155" />
                          <PolarAngleAxis dataKey="subject" tick={{ fill: '#64748b', fontSize: 10, fontWeight: 'bold' }} />
                          <Radar
                            name="Skills"
                            dataKey="A"
                            stroke="#6366f1"
                            fill="#6366f1"
                            fillOpacity={0.6}
                          />
                        </RadarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                </div>

                <div className="bg-slate-950/40 p-8 rounded-3xl border border-slate-800/50">
                  <h4 className="text-sm font-bold text-white mb-6 uppercase tracking-widest">Transcript Detail & Micro-Feedback</h4>
                  <div className="space-y-6">
                    {detailedHistory.map((item, idx) => (
                      <div key={idx} className="bg-slate-900/50 border border-slate-800/30 rounded-2xl p-6 space-y-4">
                        <div className="flex items-center justify-between">
                          <span className="px-3 py-1 bg-indigo-500/10 text-indigo-400 rounded-lg text-[10px] font-bold uppercase tracking-wider">Question {idx + 1} • {item.phase}</span>
                          <span className="text-xl font-bold text-white">{item.score}/10</span>
                        </div>
                        <p className="text-sm font-bold text-white mb-2">{item.question}</p>
                        <div className="p-4 bg-slate-950/30 rounded-xl mb-4">
                          <p className="text-xs text-slate-300 leading-relaxed italic">"{item.answer}"</p>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                          <div className="space-y-2">
                            <p className="text-[10px] font-bold text-emerald-400 uppercase tracking-widest">Technical Strengths</p>
                            <p className="text-xs text-slate-400">{item.what_was_good}</p>
                          </div>
                          <div className="space-y-2">
                            <p className="text-[10px] font-bold text-amber-400 uppercase tracking-widest">Development Gaps</p>
                            <p className="text-xs text-slate-400">{item.what_was_missing}</p>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="flex gap-4">
                  <button 
                    onClick={() => setShowLocalAnalytics(false)}
                    className="flex-1 py-4 bg-indigo-600 hover:bg-indigo-500 text-white rounded-2xl font-bold transition-all flex items-center justify-center gap-2"
                  >
                    <ArrowLeft size={18} />
                    Back to Report
                  </button>
                  <button 
                    onClick={downloadReport}
                    className="px-8 py-4 bg-slate-800 hover:bg-slate-700 text-white rounded-2xl font-bold transition-all"
                  >
                    Download Audit PDF
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <button 
            onClick={handleExit}
            className="p-2 hover:bg-slate-800 rounded-xl text-slate-400 transition-colors"
          >
            <ArrowLeft size={24} />
          </button>
          <div>
            <h1 className="text-2xl font-bold text-white">
              {candidateProfile?.candidate_name ? `Audit: ${candidateProfile.candidate_name}` : "Experience Audit"}
            </h1>
            <p className="text-slate-400 text-sm">AI-powered technical assessment based on your profile</p>
          </div>
        </div>
      </div>

      {!isStarted ? (
        <div className="flex flex-col items-center justify-center pt-10 max-w-2xl mx-auto text-center">
          <div className="space-y-8 w-full">
            <div className="space-y-4">
              <h2 className="text-4xl font-bold text-white leading-tight">
                Ready to test your <span className="text-indigo-400">expertise?</span>
              </h2>
              <p className="text-slate-400 text-lg leading-relaxed">
                Upload your resume and our AI will generate a personalized technical interview to challenge your specific skills and experience.
              </p>
            </div>

            <div className="space-y-4">
              {showManualInput ? (
                <div className="space-y-4 animate-in fade-in slide-in-from-top-4 duration-500">
                  <textarea
                    value={manualText}
                    onChange={(e) => setManualText(e.target.value)}
                    placeholder="Paste your resume text here..."
                    className="w-full h-48 bg-slate-900/80 border border-slate-700 rounded-2xl p-4 text-white focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-all outline-none resize-none"
                  />
                  <div className="flex gap-4">
                    <button
                      onClick={handleManualSubmit}
                      disabled={isGenerating || manualText.length < 100}
                      className="flex-1 py-4 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 disabled:hover:bg-indigo-600 text-white rounded-2xl font-bold transition-all"
                    >
                      {isGenerating ? "Analyzing..." : "Analyze Pasted Text"}
                    </button>
                    <button
                      onClick={() => setShowManualInput(false)}
                      className="px-6 py-4 bg-slate-800 hover:bg-slate-700 text-white rounded-2xl font-bold transition-all"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="relative group">
                    <input 
                      type="file" 
                      accept=".txt,.pdf"
                      multiple
                      onChange={handleResumeUpload}
                      className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
                    />
                    <div className={cn(
                      "p-8 border-2 border-dashed rounded-3xl transition-all flex flex-col items-center justify-center gap-4",
                      resumeName ? "border-indigo-500/50 bg-indigo-500/5" : "border-slate-800 hover:border-slate-700 bg-slate-900/50"
                    )}>
                      <div className="w-16 h-16 bg-slate-800 rounded-2xl flex items-center justify-center group-hover:scale-110 transition-transform">
                        <Upload className={resumeName ? "text-indigo-400" : "text-slate-400"} size={32} />
                      </div>
                      <div className="text-center">
                        <p className="text-white font-bold">{resumeName || "Upload Resume"}</p>
                        <p className="text-slate-500 text-sm mt-1">Supports PDF or TXT files</p>
                      </div>
                    </div>
                  </div>
                  
                  <div className="flex items-center gap-4 py-2">
                    <div className="h-px bg-slate-800 flex-1" />
                    <span className="text-slate-600 text-xs font-bold uppercase tracking-widest">OR</span>
                    <div className="h-px bg-slate-800 flex-1" />
                  </div>
                  
                  <button
                    onClick={() => setShowManualInput(true)}
                    className="w-full py-4 bg-slate-900/50 border border-slate-800 hover:border-indigo-500/30 text-slate-400 hover:text-white rounded-2xl font-bold transition-all flex items-center justify-center gap-2"
                  >
                    <Sparkles size={18} className="text-indigo-400" />
                    Paste Resume Text Manually
                  </button>
                </>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 text-left py-6">
              <div className="bg-slate-900 border border-slate-800 p-5 rounded-2xl space-y-2 hover:border-amber-500/30 transition-all group">
                <div className="w-8 h-8 bg-amber-500/10 rounded-lg flex items-center justify-center group-hover:scale-110 transition-transform">
                  <BrainCircuit className="text-amber-400" size={16} />
                </div>
                <h4 className="text-white text-sm font-bold">1. Strategic Planning</h4>
                <p className="text-slate-500 text-[10px] leading-relaxed">
                  A custom "Question Blueprint" is generated to interrogate specific achievements from your resume.
                </p>
              </div>
              <div className="bg-slate-900 border border-slate-800 p-5 rounded-2xl space-y-2 hover:border-emerald-500/30 transition-all group">
                <div className="w-8 h-8 bg-emerald-500/10 rounded-lg flex items-center justify-center group-hover:scale-110 transition-transform">
                  <Video className="text-emerald-400" size={16} />
                </div>
                <h4 className="text-white text-sm font-bold">2. Sensor Fusion</h4>
                <p className="text-slate-500 text-[10px] leading-relaxed">
                  Real-time telemetry measuring Focus, Eye Contact, and vocal "Gap Analysis" via pixel sensors.
                </p>
              </div>
              <div className="bg-slate-900 border border-slate-800 p-5 rounded-2xl space-y-2 hover:border-indigo-500/30 transition-all group">
                <div className="w-8 h-8 bg-indigo-500/10 rounded-lg flex items-center justify-center group-hover:scale-110 transition-transform">
                  <Sparkles className="text-indigo-400" size={16} />
                </div>
                <h4 className="text-white text-sm font-bold">3. Evaluation Logic</h4>
                <p className="text-slate-500 text-[10px] leading-relaxed">
                  Hybrid scoring (70% Technical / 30% Behavioral) ensures a rigorous industry-standard assessment.
                </p>
              </div>
            </div>

            <div className="space-y-4">
              {candidateProfile && !isGenerating && (
                <motion.div 
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="bg-slate-900 border border-indigo-500/30 p-6 rounded-3xl text-left space-y-4 shadow-xl shadow-indigo-500/5"
                >
                  <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                    <h4 className="text-white font-bold flex items-center gap-2 italic">
                      <ShieldCheck size={16} className="text-indigo-400" />
                      Extracted Profile Signals
                    </h4>
                    <span className="px-2 py-0.5 bg-indigo-500/10 text-indigo-400 text-[10px] font-black uppercase tracking-widest rounded leading-none">
                      Verified
                    </span>
                  </div>
                  
                  <div className="grid grid-cols-2 gap-x-8 gap-y-4">
                    <div>
                      <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-1">Candidate</p>
                      <p className="text-sm font-bold text-white truncate">{candidateProfile.candidate_name}</p>
                    </div>
                    <div>
                      <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-1">Target Persona</p>
                      <p className="text-sm font-bold text-white truncate capitalize">{candidateProfile.experience_level} • {candidateProfile.industry}</p>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Skill Anchors Found</p>
                    <div className="flex flex-wrap gap-1.5">
                      {candidateProfile.technical_skills.slice(0, 8).map((skill, i) => (
                        <span key={i} className="px-2 py-1 bg-slate-800 text-slate-300 rounded text-[10px] font-medium border border-slate-700/50">
                          {skill}
                        </span>
                      ))}
                      {candidateProfile.technical_skills.length > 8 && (
                        <span className="px-2 py-1 bg-slate-800/50 text-slate-500 rounded text-[10px] font-medium italic">
                          +{candidateProfile.technical_skills.length - 8} more
                        </span>
                      )}
                    </div>
                  </div>

                  {candidateProfile.work_experience && candidateProfile.work_experience.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Historical Trajectory</p>
                      <div className="space-y-2">
                        {candidateProfile.work_experience.slice(0, 2).map((exp, i) => (
                          <div key={i} className="flex items-start gap-4 p-2 bg-white/5 rounded-xl border border-white/5">
                             <div className="w-8 h-8 rounded-lg bg-indigo-500/10 flex items-center justify-center shrink-0">
                               <Award className="text-indigo-400" size={14} />
                             </div>
                             <div>
                               <p className="text-xs font-bold text-white leading-none mb-1">{exp.role}</p>
                               <p className="text-[10px] text-slate-400 leading-none">{exp.company} • {exp.duration}</p>
                             </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  
                  <div className="pt-2">
                    <p className="text-[10px] font-bold text-indigo-400 uppercase tracking-widest flex items-center gap-1.5">
                      <Zap size={10} fill="currentColor" />
                      Auditor Note:
                    </p>
                    <p className="text-[11px] text-slate-400 mt-1 italic">
                      "{candidateProfile.unique_hooks?.[0] || `Focusing on ${candidateProfile.current_or_last_role} experience.`}"
                    </p>
                  </div>
                </motion.div>
              )}

              {error && (
                <div className="p-4 bg-red-500/10 border border-red-500/20 rounded-2xl flex items-center gap-3 text-red-400 text-sm">
                  <AlertCircle size={18} />
                  {error}
                </div>
              )}

              <button 
                onClick={startInterview}
                disabled={isGenerating || !resumeText}
                className="w-full py-4 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 disabled:hover:bg-indigo-600 text-white rounded-2xl font-bold text-lg shadow-lg shadow-indigo-500/20 transition-all flex items-center justify-center gap-3"
              >
                {isGenerating ? (
                  <div className="w-6 h-6 border-2 border-white/20 border-t-white rounded-full animate-spin" />
                ) : (
                  <>
                    <Play size={20} fill="currentColor" />
                    Initiate Experience Audit
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 h-[calc(100vh-200px)]">
          {/* Left: Chat & Controls */}
          <div className="lg:col-span-8 flex flex-col bg-slate-900/50 border border-slate-800/50 rounded-3xl overflow-hidden backdrop-blur-md">
            <div className="flex-1 overflow-y-auto p-6 space-y-6 custom-scrollbar">
              {/* UI symbols removed for ultra-clean interface */}


              <AnimatePresence initial={false}>
                {chat.map((msg, i) => (
                  <motion.div
                    key={i}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className={cn(
                      "flex gap-4",
                      msg.role === 'user' ? "flex-row-reverse" : ""
                    )}
                  >
                    <div className={cn(
                      "w-10 h-10 rounded-xl flex items-center justify-center shrink-0",
                      msg.role === 'ai' ? "bg-indigo-500/20 text-indigo-400" : "bg-slate-800 text-slate-400"
                    )}>
                      {msg.role === 'ai' ? <BrainCircuit size={20} /> : <User size={20} />}
                    </div>
                    <div className={cn(
                      "max-w-[80%] p-4 rounded-2xl text-sm leading-relaxed",
                      msg.role === 'ai' ? "bg-slate-800/50 text-slate-200" : "bg-indigo-600 text-white"
                    )}>
                      <Markdown>{msg.content}</Markdown>
                    </div>
                  </motion.div>
                ))}
                
                {/* AI thinking indicator removed for clean UI */}
                
                {(interimTranscript || userAnswer) && isListening && (
                  <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="flex gap-4 flex-row-reverse"
                  >
                    <div className="w-10 h-10 rounded-xl bg-slate-800 text-slate-400 flex items-center justify-center shrink-0">
                      <User size={20} />
                    </div>
                    <div className="max-w-[80%] p-4 rounded-2xl text-sm leading-relaxed bg-indigo-600/30 text-white border border-indigo-500/30 relative">
                      {userAnswer} {interimTranscript}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
              <div ref={chatEndRef} />
            </div>

            <div className="p-6 border-t border-slate-800/50 bg-slate-900/80 space-y-4">
              <div className="flex flex-col items-center gap-4">
                <div className="flex flex-col gap-4 w-full">
                  <div className="flex gap-4 w-full">
                    <button 
                      onClick={toggleListening}
                      className={cn(
                        "flex-1 h-16 rounded-2xl flex items-center justify-center gap-3 transition-all font-bold text-lg relative overflow-hidden",
                        isListening 
                          ? "bg-red-500 text-white shadow-lg shadow-red-500/20" 
                          : "bg-indigo-600 text-white hover:bg-indigo-500 shadow-lg shadow-indigo-500/20"
                      )}
                    >
                      {isListening && isSoundDetected && (
                        <motion.div 
                          initial={{ scale: 0.8, opacity: 0 }}
                          animate={{ scale: 1.5, opacity: 0.3 }}
                          transition={{ repeat: Infinity, duration: 1 }}
                          className="absolute inset-0 bg-white rounded-full"
                        />
                      )}
                      {isListening ? (
                        <>
                          <MicOff size={24} />
                          Stop Listening
                        </>
                      ) : (
                        <>
                          <Mic size={24} />
                          Start Speaking
                        </>
                      )}
                    </button>
                    
                    {(userAnswer || interimTranscript) && isListening && (
                      <button 
                        onClick={handleSubmit}
                        disabled={isEvaluating}
                        className="px-8 h-16 bg-emerald-600 hover:bg-emerald-500 text-white rounded-2xl font-bold transition-all flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/20 disabled:opacity-50"
                      >
                        <Send size={20} />
                        Submit
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-4 pt-4 border-t border-slate-800/50">
                <button 
                  onClick={() => finishInterview(detailedHistory)}
                  className="flex-1 py-4 bg-emerald-600 hover:bg-emerald-500 text-white rounded-2xl font-bold transition-all flex items-center justify-center gap-3 shadow-lg shadow-emerald-500/20"
                >
                  <CheckCircle2 size={20} />
                  End Session & Report
                </button>
                <button 
                  onClick={handleExit}
                  className="flex-1 py-4 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-2xl font-bold transition-all flex items-center justify-center gap-3 border border-slate-700"
                >
                  <X size={20} />
                  Exit to Dashboard
                </button>
              </div>
            </div>
          </div>

          {/* Right: Camera & Metrics */}
          <div className="lg:col-span-4 space-y-6">
            <CameraPreview 
              isActive={isStarted && !isFinished} 
              onMetricsUpdate={handleMetricsUpdate}
            />

            <div className="bg-slate-900/50 border border-slate-800/50 rounded-3xl p-6 space-y-6 backdrop-blur-md">
              <h3 className="text-white font-bold flex items-center gap-2">
                <BarChart2 size={18} className="text-indigo-400" />
                System Telemetry Analysis
              </h3>
              
              <div className="space-y-4">
                <div className="space-y-2">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-400">Confidence Level</span>
                    <span className="text-indigo-400 font-bold">{(metrics.confidence * 100).toFixed(0)}%</span>
                  </div>
                  <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
                    <motion.div 
                      className="h-full bg-indigo-500"
                      initial={{ width: 0 }}
                      animate={{ width: `${metrics.confidence * 100}%` }}
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-400">Eye Contact</span>
                    <span className="text-emerald-400 font-bold">{(metrics.eyeContact * 100).toFixed(0)}%</span>
                  </div>
                  <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
                    <motion.div 
                      className="h-full bg-emerald-500"
                      initial={{ width: 0 }}
                      animate={{ width: `${metrics.eyeContact * 100}%` }}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4 pt-2">
                  <div className="bg-slate-800/50 p-3 rounded-2xl border border-slate-700/30">
                    <p className="text-[10px] text-slate-500 uppercase tracking-wider mb-1">Focus</p>
                    <p className="text-xl font-bold text-white">{(metrics.focus * 100).toFixed(0)}%</p>
                  </div>
                  <div className="bg-slate-800/50 p-3 rounded-2xl border border-slate-700/30">
                    <p className="text-[10px] text-slate-500 uppercase tracking-wider mb-1">Status</p>
                    <p className="text-xs font-bold text-emerald-400">{metrics.isUserDetected ? 'Detected' : 'Searching...'}</p>
                  </div>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-800/50">
                <div className="flex items-center gap-3 text-slate-400 text-xs italic">
                  <ShieldCheck size={14} className="text-indigo-400 shrink-0" />
                  Real-time vision metrics are calibrating your confidence and focus.
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
