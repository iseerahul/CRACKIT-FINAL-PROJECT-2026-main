import React, { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import { 
  Sparkles, 
  ArrowRight, 
  CheckCircle2, 
  Zap, 
  ShieldCheck, 
  Users,
  Target,
  Award,
  BrainCircuit,
  TrendingUp,
  ChevronRight
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { db } from '@/lib/firebase';
import { collection, query, where, orderBy, onSnapshot, limit } from 'firebase/firestore';
import { cn } from '@/lib/utils';

const StatCard = React.memo(({ stat }: { stat: any }) => (
  <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 relative overflow-hidden group hover:border-indigo-500/50 transition-all cursor-default">
    <div className="absolute top-0 right-0 p-4 opacity-10 group-hover:scale-110 transition-transform">
      <stat.icon size={48} />
    </div>
    <div className="relative z-10 space-y-4">
      <div className={cn("w-12 h-12 rounded-2xl flex items-center justify-center ring-1 ring-white/5 shadow-inner", stat.bg)}>
        <stat.icon size={24} className={stat.color} />
      </div>
      <div>
        <div className="flex items-end gap-2 mb-1">
          <p className="text-3xl font-black text-white tracking-tighter italic">{stat.value}</p>
          {stat.trend && <p className="text-[10px] font-black text-emerald-400 mb-1.5">{stat.trend}</p>}
        </div>
        <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest">{stat.label}</p>
      </div>
    </div>
  </div>
));

export const Dashboard = () => {
  const { user, userData } = useAuth();
  const [recentSessions, setRecentSessions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;

    const q = query(
      collection(db, 'interview_sessions'),
      where('userId', '==', user.uid),
      orderBy('timestamp', 'desc'),
      limit(5)
    );

    const unsubscribe = onSnapshot(q, (querySnapshot) => {
      const sessions = querySnapshot.docs.map(doc => doc.data());
      setRecentSessions(sessions);
      setLoading(false);
    }, (err) => {
      console.error("Dashboard real-time error:", err);
      setLoading(false);
    });

    return () => unsubscribe();
  }, [user]);

  const validSessions = recentSessions.filter(s => typeof s.score === 'number' && !isNaN(s.score));

  const avgScore = validSessions.length > 0 
    ? Math.round(validSessions.reduce((acc, s) => acc + s.score, 0) / validSessions.length)
    : (Number(userData?.readiness_score) || 0);

  const avgConfidence = validSessions.length > 0
    ? Math.round(validSessions.reduce((acc, s) => acc + (typeof s.metrics?.confidence === 'number' ? s.metrics.confidence : 0), 0) / validSessions.length * 100)
    : 0;

  const calculatedReadiness = validSessions.length > 0
    ? Math.min(100, Math.round((Number(avgScore) || 0) * 0.7 + (Number(avgConfidence) || 0) * 0.3))
    : 0;

  // Ensure Readiness Index NEVER decreases from the saved profile score
  const readinessScore = Math.max(calculatedReadiness, Number(userData?.readiness_score) || 0);

  const streak = userData?.streak || 0;
  const cycleProgress = streak > 0 ? (streak % 7 === 0 ? 7 : streak % 7) : 0;
  const progressPercent = Math.round((cycleProgress / 7) * 100);

  return (
    <div className="space-y-10">
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="space-y-2">
          <h1 className="text-4xl font-bold tracking-tight text-white">
            {recentSessions.length === 0 ? "Welcome to Crack-It," : "Welcome back,"} <span className="text-indigo-400">{userData?.full_name || user?.displayName || user?.email?.split('@')[0] || 'User'}</span>!
          </h1>
          <p className="text-slate-400 text-lg">
            {recentSessions.length === 0 
              ? "Start your first interview session to calibrate your readiness score." 
              : "Your interview readiness is looking strong today."}
          </p>
        </div>
      </header>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-white/5 border border-white/10 rounded-3xl p-8 space-y-6 relative overflow-hidden group hover:border-[#FCFF00]/20 transition-all duration-500">
          <div className="absolute top-0 right-0 w-32 h-32 bg-[#FCFF00]/5 blur-3xl pointer-events-none group-hover:bg-[#FCFF00]/10 transition-all" />
          <div className="flex items-center justify-between">
            <div className="p-3 bg-[#FCFF00]/10 rounded-2xl border border-[#FCFF00]/20">
              <Target className="text-[#FCFF00]" size={24} />
            </div>
            <div className="flex items-center gap-1.5 px-2 py-1 bg-emerald-500/10 border border-emerald-500/20 rounded-full">
              <TrendingUp size={10} className="text-emerald-400" />
              <span className="text-[9px] font-bold uppercase text-emerald-400">Operational</span>
            </div>
          </div>
          <div className="space-y-1">
            <p className="text-[10px] font-bold text-white/40 uppercase tracking-[0.2em]">Readiness Index</p>
            <div className="flex items-baseline gap-2">
              <p className="text-5xl font-bold text-white">{readinessScore}%</p>
              <div className="px-2 py-0.5 bg-white/5 rounded text-[10px] font-bold text-white/40">Current</div>
            </div>
          </div>
          <div className="space-y-3">
            <div className="h-1.5 bg-white/5 rounded-full overflow-hidden">
              <motion.div 
                className="h-full bg-gradient-to-r from-[#FCFF00] to-yellow-500"
                initial={{ width: 0 }}
                animate={{ width: `${readinessScore}%` }}
                transition={{ duration: 1.5, ease: "circOut" }}
              />
            </div>
            <div className="flex justify-between items-center px-1">
              <span className="text-[10px] font-bold text-white/30 uppercase tracking-widest">Confidence: {avgConfidence}%</span>
              <span className="text-[10px] font-bold text-white/30 uppercase tracking-widest">Tech: {avgScore}%</span>
            </div>
          </div>
        </div>

        <div className="bg-white/5 border border-white/10 rounded-3xl p-8 space-y-6 relative overflow-hidden group hover:border-blue-500/20 transition-all duration-500">
          <div className="absolute top-0 right-0 w-32 h-32 bg-blue-500/5 blur-3xl pointer-events-none group-hover:bg-blue-500/10 transition-all" />
          <div className="flex items-center justify-between">
            <div className="p-3 bg-blue-500/10 rounded-2xl border border-blue-500/20">
              <Zap className="text-blue-400" size={24} />
            </div>
            <div className="flex items-center gap-1.5 px-2 py-1 bg-blue-500/10 border border-blue-500/20 rounded-full">
              <div className="w-1.5 h-1.5 rounded-full bg-blue-400 animate-pulse" />
              <span className="text-[9px] font-bold uppercase text-blue-400">Active Track</span>
            </div>
          </div>
          <div className="space-y-1">
            <p className="text-[10px] font-bold text-white/40 uppercase tracking-[0.2em]">Training Streak</p>
            <div className="flex items-baseline gap-2">
              <p className="text-5xl font-bold text-white">{streak}</p>
              <span className="text-xl font-bold text-white/30 uppercase tracking-tighter">Days</span>
            </div>
          </div>
          <div className="flex gap-1.5 pt-2">
            {[...Array(7)].map((_, i) => (
              <div 
                key={i} 
                className={cn(
                  "h-2 w-full rounded-full transition-all duration-500", 
                  i < cycleProgress
                    ? "bg-blue-500 shadow-[0_0_10px_rgba(59,130,246,0.5)]" 
                    : "bg-white/5"
                )} 
              />
            ))}
          </div>
          <p className="text-[9px] font-bold text-white/30 uppercase tracking-[0.1em]">Current Cycle Progress: {progressPercent}%</p>
        </div>

        {/* Telemetry Moved to Top Stats */}
        <div className="bg-white/5 border border-white/10 rounded-3xl p-8 space-y-6 relative overflow-hidden group hover:border-emerald-500/20 transition-all duration-500">
          <div className="absolute top-0 right-0 w-32 h-32 bg-emerald-500/5 blur-3xl pointer-events-none group-hover:bg-emerald-500/10 transition-all" />
          <div className="flex items-center justify-between">
            <div className="p-3 bg-emerald-500/10 rounded-2xl border border-emerald-500/20">
              <TrendingUp className="text-emerald-400" size={24} />
            </div>
            <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-emerald-400">System Telemetry</span>
          </div>
          
          <div className="space-y-4">
            {recentSessions.slice(0, 2).map((session, i) => (
              <div key={i} className="flex items-center gap-3">
                <div className="w-8 h-8 bg-[#FCFF00]/10 rounded-lg flex items-center justify-center border border-[#FCFF00]/10">
                  <Zap className="text-[#FCFF00]" size={14} />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-[11px] font-bold text-white truncate">{session.domain}</p>
                  <p className="text-[9px] font-bold uppercase text-white/30 tracking-tight">
                    {session.score}% ACCURACY
                  </p>
                </div>
              </div>
            ))}
            {recentSessions.length === 0 && (
              <div className="flex flex-col items-center justify-center py-4 space-y-3 opacity-30">
                <Target size={24} className="text-white" />
                <p className="text-[9px] font-bold uppercase tracking-widest">No Signals Detected</p>
              </div>
            )}
          </div>

          <Link 
            to="/progress"
            className="flex items-center justify-between w-full p-4 bg-white/5 rounded-2xl border border-white/5 hover:border-white/20 transition-all group/btn"
          >
            <span className="text-[9px] font-bold uppercase tracking-[0.2em] text-white/40 group-hover/btn:text-white transition-colors">Access Logs</span>
            <ChevronRight size={14} className="text-white/20 group-hover/btn:text-white transition-colors" />
          </Link>
        </div>
      </div>

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 gap-8">
        {/* Strategic Modules */}
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <h3 className="text-xl font-bold uppercase tracking-tight text-white flex items-center gap-3">
              <Sparkles size={24} className="text-[#FCFF00]" />
              Strategic Modules
            </h3>
            <div className="h-px flex-1 bg-white/5 mx-6" />
          </div>
          
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[
              { 
                title: "Domain Specialist", 
                desc: "Technical screening precisely calibrated for your industry specialization.",
                icon: Target,
                color: "text-indigo-400",
                bg: "bg-indigo-500/10",
                border: "border-indigo-500/20",
                path: "/interview/domain",
                tag: "HIGH IMPACT"
              },
              { 
                title: "Experience Audit", 
                desc: "Algorithmic interrogation based on your professional trajectory.",
                icon: Award,
                color: "text-emerald-400",
                bg: "bg-emerald-500/10",
                border: "border-emerald-500/20",
                path: "/interview/resume",
                tag: "VERBAL FOCUS"
              }
            ].map((action, idx) => (
              <Link 
                key={idx} 
                to={action.path}
                className={cn(
                  "group relative p-8 bg-white/5 border rounded-3xl transition-all duration-300 overflow-hidden",
                  action.border,
                  "hover:bg-white/[0.07] hover:border-white/30"
                )}
              >
                <div className="absolute top-0 right-0 p-2">
                  <span className={cn("text-[9px] font-bold tracking-widest px-2 py-0.5 rounded", action.bg, action.color)}>
                    {action.tag}
                  </span>
                </div>
                <div className={cn("w-14 h-14 rounded-2xl flex items-center justify-center ring-1 ring-white/10 mb-6 transition-transform group-hover:scale-110 duration-500", action.bg)}>
                  <action.icon className={action.color} size={28} />
                </div>
                <div className="space-y-2">
                  <h4 className="text-xl font-bold uppercase tracking-tight text-white group-hover:text-[#FCFF00] transition-colors">{action.title}</h4>
                  <p className="text-sm text-white/50 leading-relaxed">{action.desc}</p>
                </div>
                <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.2em] text-white/40 group-hover:text-white pt-6 transition-all">
                  Initialize Session
                  <ArrowRight size={14} className="group-hover:translate-x-1 transition-transform" />
                </div>
              </Link>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
