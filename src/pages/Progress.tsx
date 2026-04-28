import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { motion } from 'motion/react';
import { 
  LineChart, 
  Line, 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  Radar,
  AreaChart,
  Area
} from 'recharts';
import { 
  TrendingUp, 
  Award, 
  Target, 
  Zap, 
  Clock,
  AlertCircle,
  CheckCircle2,
  ChevronRight,
  Download,
  History as HistoryIcon,
  Activity,
  FileText,
  Search,
  Filter,
  BarChart2,
  X,
  TrendingDown,
  ArrowLeft,
  Sparkles,
  BrainCircuit
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { db } from '@/lib/firebase';
import { collection, query, where, orderBy, onSnapshot, limit, getDocs } from 'firebase/firestore';
import { useAuth } from '@/hooks/useAuth';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import Markdown from 'react-markdown';

export const Progress = () => {
  const { user, userData } = useAuth();
  const [searchParams] = useSearchParams();
  const [sessions, setSessions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterType, setFilterType] = useState<'all' | 'domain' | 'resume'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSession, setSelectedSession] = useState<any | null>(null);
  const [modalView, setModalView] = useState<'report' | 'analytics'>('report');

  useEffect(() => {
    if (!user) return;

    const q = query(
      collection(db, 'interview_sessions'),
      where('userId', '==', user.uid),
      orderBy('timestamp', 'desc'),
      limit(50)
    );

    const unsubscribe = onSnapshot(q, (querySnapshot) => {
      const sessionData = querySnapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      }));
      setSessions(sessionData);
      setLoading(false);
    }, (err) => {
      console.error("Firestore real-time error:", err);
      setLoading(false);
    });

    return () => unsubscribe();
  }, [user]);

  useEffect(() => {
    if (sessions.length > 0) {
      const sessionId = searchParams.get('session');
      if (sessionId) {
        const session = sessions.find(s => s.id === sessionId);
        if (session) {
          setSelectedSession(session);
          setModalView('analytics'); // Auto-show analytics when coming from navigation
        }
      }
    }
  }, [sessions, searchParams]);

  const downloadSessionPDF = (session: any) => {
    const report = session.report;
    if (!report) return;
    const doc = new jsPDF();
    
    doc.setFontSize(22);
    doc.text("Experience Audit Performance Report", 20, 20);
    
    doc.setFontSize(12);
    doc.text(`Type: ${session.type === 'resume' ? 'Experience Audit (Resume)' : 'Domain Specialist'}`, 20, 30);
    doc.text(`Domain/Profile: ${session.domain || session.resumeName || 'General'}`, 20, 35);
    doc.text(`Overall Score: ${report.overall_score}%`, 20, 40);
    doc.text(`Date: ${session.timestamp?.toDate().toLocaleDateString() || 'N/A'}`, 20, 45);
    
    doc.setFontSize(16);
    doc.text("Executive Summary", 20, 60);
    doc.setFontSize(10);
    const splitSummary = doc.splitTextToSize(report.summary, 170);
    doc.text(splitSummary, 20, 70);
    
    doc.setFontSize(16);
    doc.text("Strengths", 20, 95);
    doc.setFontSize(10);
    const strengths = report.strengths || report.top_strengths || [];
    if (strengths.length > 0) {
      strengths.forEach((s: string, i: number) => {
        doc.text(`• ${s}`, 25, 105 + (i * 7));
      });
    } else {
      doc.text("• None", 25, 105);
    }
    
    doc.setFontSize(16);
    doc.text("Development Areas", 20, 135);
    doc.setFontSize(10);
    const improvements = report.improvements || report.top_weaknesses || [];
    if (improvements.length > 0) {
      improvements.forEach((im: string, i: number) => {
        doc.text(`• ${im}`, 25, 145 + (i * 7));
      });
    } else {
      doc.text("• None", 25, 145);
    }

    const tableData = session.history.map((item: any, idx: number) => [
      `Q${idx + 1}`,
      item.question?.question || item.question,
      `${item.score || item.evaluation?.score || 0}/10`
    ]);

    autoTable(doc, {
      startY: 175,
      head: [['#', 'Question', 'Score']],
      body: tableData,
    });
    
    doc.save(`CrackIt_Audit_${session.id}.pdf`);
  };

  const downloadFullHistory = async () => {
    if (sessions.length === 0) return;
    
    const doc = new jsPDF();
    doc.setFontSize(22);
    doc.text("Complete Interview History & Analytics", 20, 20);
    
    const tableData = sessions.map(s => {
      const confidence = getMetricValue(s.metrics?.avgConfidence || s.metrics?.confidence || 0);
      return [
        s.timestamp?.toDate().toLocaleDateString() || 'N/A',
        s.type === 'resume' ? 'Experience Audit' : 'Domain Specialist',
        s.domain || s.resumeName || 'General',
        `${s.score}%`,
        Math.round(confidence) + '%'
      ];
    });

    autoTable(doc, {
      startY: 30,
      head: [['Date', 'Type', 'Module', 'Score', 'Confidence']],
      body: tableData,
    });

    doc.save("CrackIt_Full_History.pdf");
  };

  const [ledgerFilter, setLedgerFilter] = useState<'domain' | 'resume' | null>(null);

  const searchFilteredSessions = sessions.filter(s => 
    (s.domain || s.resumeName || '').toLowerCase().includes(searchQuery.toLowerCase())
  );

  const filteredSessions = searchFilteredSessions.filter(s => {
    const matchesType = filterType === 'all' || s.type === filterType;
    return matchesType;
  });

  const getMetricValue = (val: any) => {
    if (typeof val !== 'number' || isNaN(val)) return 0;
    return val > 1.1 ? Math.min(100, val) : Math.min(100, val * 100);
  };

  const chartData = filteredSessions.slice().reverse().map(s => {
    const confidenceValue = getMetricValue(s.metrics?.avgConfidence || s.metrics?.confidence || 0);
    return {
      name: s.timestamp?.toDate().toLocaleDateString('en-US', { weekday: 'short' }) || 'N/A',
      score: s.score,
      confidence: Math.round(confidenceValue)
    };
  });

  const ledgerSessions = searchFilteredSessions.filter(s => {
    return ledgerFilter !== null && s.type === ledgerFilter;
  });

  const validSessionsForStats = filteredSessions.filter(s => typeof s.score === 'number' && !isNaN(s.score));

  const avgScore = validSessionsForStats.length > 0 
    ? Math.round(validSessionsForStats.reduce((acc, s) => acc + s.score, 0) / validSessionsForStats.length)
    : (Number(userData?.readiness_score) || 0);

  const avgConfidence = validSessionsForStats.length > 0
    ? Math.round(validSessionsForStats.reduce((acc, s) => acc + getMetricValue(s.metrics?.avgConfidence || s.metrics?.confidence || 0), 0) / validSessionsForStats.length)
    : 0;

  const avgFluency = validSessionsForStats.length > 0
    ? Math.round(validSessionsForStats.reduce((acc, s) => acc + (100 - getMetricValue(s.metrics?.avgFumbling || s.metrics?.fumbling || 0)), 0) / validSessionsForStats.length)
    : 0;

  const stats = [
    { label: "Aggregate Mastery", value: `${avgScore}%`, sub: "Weighted technical accuracy", icon: Award, color: "text-indigo-400", bg: "bg-indigo-500/10" },
    { label: "Interview Sessions", value: filteredSessions.length, sub: "Total audits completed", icon: Clock, color: "text-emerald-400", bg: "bg-emerald-500/10" },
    { label: "Avg. Confidence", value: `${avgConfidence}%`, sub: "Behavioral stability", icon: Zap, color: "text-amber-400", bg: "bg-amber-500/10" },
    { label: "Verbal Fluency", value: `${avgFluency}%`, sub: "Filler word reduction", icon: Activity, color: "text-blue-400", bg: "bg-blue-500/10" },
  ];

  return (
    <div className="space-y-10">
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-6">
        <div className="space-y-2">
          <h1 className="text-4xl font-extrabold tracking-tight text-white uppercase">Analytics Hub</h1>
          <p className="text-slate-400 text-lg">Integrated data visualization for Domain & Experience audits.</p>
        </div>
      </header>

      {/* Top Stats */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {stats.map((stat, idx) => (
          <div key={idx} className="bg-slate-900/40 border border-slate-800/50 rounded-3xl p-6 space-y-4 backdrop-blur-md relative overflow-hidden group">
            <div className="flex items-center justify-between">
              <div className={cn("w-10 h-10 rounded-xl flex items-center justify-center ring-1 ring-white/5", stat.bg)}>
                <stat.icon className={stat.color} size={20} />
              </div>
            </div>
            <div>
              <p className="text-xs font-bold text-slate-500 uppercase tracking-widest mb-1">{stat.label}</p>
              <p className="text-2xl font-bold text-white tracking-tighter">{stat.value}</p>
              <p className="text-[10px] text-slate-600 font-medium mt-1 uppercase tracking-wider">{stat.sub}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Filters & Search */}
      <div className="flex flex-col md:flex-row gap-4 bg-slate-900/40 border border-slate-800/50 p-4 rounded-3xl backdrop-blur-md">
        <div className="flex-1 relative">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-500" size={18} />
          <input 
            type="text"
            placeholder="Search by module or company..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-slate-950/50 border border-slate-800 rounded-2xl py-2.5 pl-12 pr-4 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          />
        </div>
        <div className="flex bg-slate-950/50 p-1 rounded-2xl border border-slate-800">
          {(['all', 'domain', 'resume'] as const).map((type) => (
            <button
              key={type}
              onClick={() => setFilterType(type)}
              className={cn(
                "px-6 py-2 rounded-xl text-xs font-bold uppercase tracking-widest transition-all",
                filterType === type ? "bg-indigo-600 text-white shadow-lg" : "text-slate-500 hover:text-slate-300"
              )}
            >
              {type === 'all' ? 'All' : type === 'resume' ? 'Experience Audit' : 'Domain Specialist'}
            </button>
          ))}
        </div>
      </div>

      {/* Progress Trend & Skill Radar */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 bg-slate-900/40 border border-slate-800/50 rounded-3xl p-8 backdrop-blur-md">
          <div className="flex items-center justify-between mb-8">
            <div className="space-y-1">
              <h3 className="text-xl font-bold text-white tracking-tight">Performance Trajectory</h3>
              <p className="text-xs text-slate-500 font-medium uppercase tracking-wider">Correlation between technical accuracy and behavioral confidence</p>
            </div>
            <div className="flex items-center gap-6">
              <div className="flex items-center gap-2">
                <div className="w-3 h-3 rounded-full bg-indigo-500 shadow-[0_0_8px_rgba(99,102,241,0.5)]" />
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Technical Accuracy</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-3 h-3 rounded-full bg-amber-500 shadow-[0_0_8px_rgba(245,158,11,0.5)]" />
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Behavioral Confidence</span>
              </div>
            </div>
          </div>
          <div className="h-[400px] w-full relative">
            {filteredSessions.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData} margin={{ top: 10, right: 10, left: -10, bottom: 30 }}>
                  <defs>
                    <linearGradient id="colorScore" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#6366f1" stopOpacity={0.4}/>
                      <stop offset="95%" stopColor="#6366f1" stopOpacity={0}/>
                    </linearGradient>
                    <linearGradient id="colorConfidence" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.25}/>
                      <stop offset="95%" stopColor="#f59e0b" stopOpacity={0}/>
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} opacity={0.3} />
                  <XAxis 
                    dataKey="name" 
                    stroke="#64748b" 
                    fontSize={10} 
                    fontWeight="bold"
                    tickLine={false} 
                    axisLine={false} 
                    dy={15} 
                  />
                  <YAxis 
                    stroke="#64748b" 
                    fontSize={10} 
                    fontWeight="bold"
                    tickLine={false} 
                    axisLine={false} 
                    dx={-10} 
                    domain={[0, 100]}
                    ticks={[0, 25, 50, 75, 100]}
                  />
                  <Tooltip 
                    cursor={{ stroke: '#475569', strokeWidth: 2, strokeDasharray: '4 4' }}
                    contentStyle={{ 
                      backgroundColor: 'rgba(15, 23, 42, 0.95)', 
                      border: '1px solid rgba(51, 65, 85, 0.5)', 
                      borderRadius: '20px',
                      boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.5)',
                      backdropFilter: 'blur(16px)',
                      padding: '16px',
                      zIndex: 100
                    }}
                    itemStyle={{ fontSize: '11px', fontWeight: '800', textTransform: 'uppercase', letterSpacing: '0.08em' }}
                    labelStyle={{ color: '#94a3b8', fontSize: '10px', fontWeight: '900', marginBottom: '12px', textTransform: 'uppercase', letterSpacing: '0.1em' }}
                  />
                  <Area 
                    type="monotone" 
                    name="Technical Accuracy"
                    dataKey="score" 
                    stroke="#6366f1" 
                    strokeWidth={4} 
                    fillOpacity={1} 
                    fill="url(#colorScore)" 
                    animationDuration={2000}
                    activeDot={{ r: 6, fill: '#6366f1', stroke: '#fff', strokeWidth: 2 }}
                  />
                  <Area 
                    type="monotone" 
                    name="Behavioral Confidence"
                    dataKey="confidence" 
                    stroke="#f59e0b" 
                    strokeWidth={3} 
                    strokeDasharray="8 4"
                    fillOpacity={1} 
                    fill="url(#colorConfidence)" 
                    animationDuration={2000}
                    activeDot={{ r: 4, fill: '#f59e0b', stroke: '#fff', strokeWidth: 2 }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex flex-col items-center justify-center text-slate-500 font-medium space-y-4">
                <Activity size={48} className="opacity-20" />
                <p>No telemetry detected for current filters.</p>
              </div>
            )}
          </div>
        </div>

        <div className="space-y-8">
          <div className="bg-slate-900/40 border border-slate-800/50 rounded-3xl p-8 backdrop-blur-md">
            <h3 className="text-sm font-bold text-white mb-6 uppercase tracking-widest">Skill Equilibrium</h3>
            <div className="h-[250px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <RadarChart cx="50%" cy="50%" outerRadius="80%" data={[
                  { subject: 'Accuracy', A: avgScore, fullMark: 100 },
                  { subject: 'Confidence', A: avgConfidence, fullMark: 100 },
                  { subject: 'Fluency', A: avgFluency, fullMark: 100 },
                  { subject: 'Analytical', A: Math.round(filteredSessions.reduce((acc, s) => acc + getMetricValue(s.metrics?.avgFocus || s.metrics?.focus || 0), 0) / (filteredSessions.length || 1)), fullMark: 100 },
                  { subject: 'Presence', A: Math.round(filteredSessions.reduce((acc, s) => acc + getMetricValue(s.metrics?.avgEyeContact || s.metrics?.eyeContact || 0), 0) / (filteredSessions.length || 1)), fullMark: 100 },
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
            <div className="mt-6 flex flex-wrap gap-2">
              <div className="px-3 py-1 bg-indigo-500/10 border border-indigo-500/20 rounded-full text-[10px] font-bold text-indigo-400">
                {avgScore > 80 ? 'Technical Leader' : 'Advanced Practitioner'}
              </div>
              <div className="px-3 py-1 bg-amber-500/10 border border-amber-500/20 rounded-full text-[10px] font-bold text-amber-400">
                {avgConfidence > 75 ? 'Dynamic Communicator' : 'Steady Presenter'}
              </div>
            </div>
          </div>

          <div className="bg-slate-900/40 border border-slate-800/50 rounded-3xl p-6 backdrop-blur-md">
            <h3 className="text-[10px] font-black text-slate-500 mb-4 uppercase tracking-[0.2em]">Strategic Insights</h3>
            <div className="space-y-4">
              <div className="flex gap-3">
                <div className="w-8 h-8 rounded-lg bg-indigo-500/20 flex items-center justify-center shrink-0">
                  <TrendingUp size={14} className="text-indigo-400" />
                </div>
                <p className="text-[11px] text-slate-300 leading-relaxed font-medium">
                  {avgScore > 70 ? "Technical consistency is solid. Focus on behavioral nuance to enter the top 1% bracket." : "Focus on core fundamentals. Technical score variance suggests gaps in foundation."}
                </p>
              </div>
              <div className="flex gap-3">
                <div className="w-8 h-8 rounded-lg bg-amber-500/20 flex items-center justify-center shrink-0">
                  <Zap size={14} className="text-amber-400" />
                </div>
                <p className="text-[11px] text-slate-300 leading-relaxed font-medium">
                  Your confidence levels correlate {avgConfidence > avgScore ? "positively" : "narrowly"} with technical delivery.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Recent History Grid */}
      <div className="space-y-8">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <h3 className="text-xl font-bold text-white flex items-center gap-3">
            <HistoryIcon size={20} className="text-indigo-400" />
            Audit Ledger
          </h3>
          <div className="flex bg-slate-950/50 p-1.5 rounded-2xl border border-slate-800/60 backdrop-blur-sm">
            {(['resume', 'domain'] as const).map((type) => (
              <button
                key={type}
                onClick={() => setLedgerFilter(prev => prev === type ? null : type)}
                className={cn(
                  "px-5 py-2 rounded-xl text-[10px] font-black uppercase tracking-[0.15em] transition-all",
                  ledgerFilter === type ? "bg-indigo-600 text-white shadow-xl shadow-indigo-500/20" : "text-slate-500 hover:text-slate-300"
                )}
              >
                {type === 'resume' ? 'Experience' : 'Domain'}
              </button>
            ))}
          </div>
        </div>
        
        <div className="grid grid-cols-1 md:grid-cols-2 gap-10">
          {ledgerFilter === null ? (
            <div className="col-span-full py-20 flex flex-col items-center justify-center text-slate-500 space-y-4 bg-slate-900/20 border border-dashed border-slate-800 rounded-3xl">
              <HistoryIcon size={48} className="opacity-10" />
              <p className="font-bold uppercase tracking-[0.2em] text-xs">Select Experience or Domain to audit history</p>
            </div>
          ) : ledgerSessions.length > 0 ? (
            ledgerSessions.map((session, i) => (
              <motion.div 
                key={session.id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.05 }}
                className="flex flex-col p-8 bg-slate-900/40 border border-slate-800/50 rounded-3xl hover:bg-slate-800/50 transition-all group relative overflow-hidden"
              >
                <div className="absolute top-0 right-0 p-4">
                  <div className={cn(
                    "px-3 py-1.5 rounded-md text-[9px] font-bold uppercase tracking-wider",
                    session.type === 'resume' ? "bg-amber-500/10 text-amber-500 border border-amber-500/20" : "bg-indigo-500/10 text-indigo-500 border border-indigo-500/20"
                  )}>
                    {session.type === 'resume' ? 'Experience Audit' : 'Domain Specialist'}
                  </div>
                </div>
                <div className="flex items-center justify-between mb-6">
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-12 bg-slate-950 rounded-2xl flex items-center justify-center ring-1 ring-white/5 shadow-inner">
                      {session.type === 'resume' ? <FileText className="text-amber-400" size={24} /> : <Target className="text-indigo-400" size={24} />}
                    </div>
                    <div>
                      <button 
                        onClick={() => setSelectedSession(session)}
                        className="text-base font-bold text-white truncate max-w-[150px] hover:text-indigo-400 transition-colors text-left"
                      >
                        {session.domain || session.resumeName || 'General Interview'}
                      </button>
                      <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">
                        {session.timestamp?.toDate().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) || 'N/A'}
                      </p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-2xl font-black text-white tracking-tighter">{session.score}%</p>
                  </div>
                </div>
                
                <div className="grid grid-cols-2 gap-4 mb-6">
                  <div className="bg-slate-950/40 p-2 rounded-xl text-center border border-slate-800/30">
                    <p className="text-[8px] font-bold text-slate-500 uppercase mb-1">Confidence</p>
                    <p className="text-xs font-bold text-amber-400">{Math.round(getMetricValue(session.metrics?.avgConfidence || session.metrics?.confidence || 0))}%</p>
                  </div>
                  <div className="bg-slate-950/40 p-2 rounded-xl text-center border border-slate-800/30">
                    <p className="text-[8px] font-bold text-slate-500 uppercase mb-1">WPM</p>
                    <p className="text-xs font-bold text-blue-400">{session.stats?.wpm || '85'}</p>
                  </div>
                </div>
  
                <div className="flex gap-3">
                  <button 
                    onClick={() => {
                      setSelectedSession(session);
                      setModalView('report');
                    }}
                    className="flex-1 py-3 bg-slate-950 hover:bg-white hover:text-slate-950 border border-slate-800 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all flex items-center justify-center gap-2 group-hover:border-indigo-500/50"
                  >
                    <FileText size={14} />
                    Report
                  </button>
                  <button 
                    onClick={() => {
                      setSelectedSession(session);
                      setModalView('analytics');
                    }}
                    className="flex-1 py-3 bg-indigo-600/10 hover:bg-indigo-600 hover:text-white border border-indigo-500/30 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all flex items-center justify-center gap-2"
                  >
                    <BarChart2 size={14} />
                    Analytics
                  </button>
                </div>
              </motion.div>
            ))
          ) : (
            <div className="col-span-full py-20 flex flex-col items-center justify-center text-slate-500 space-y-4">
              <AlertCircle size={48} className="opacity-10" />
              <p className="font-bold uppercase tracking-[0.2em] text-xs">No records found for this category</p>
            </div>
          )}
        </div>
      </div>

      {/* Session Report Modal */}
      {selectedSession && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6">
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            onClick={() => setSelectedSession(null)}
            className="absolute inset-0 bg-slate-950/80 backdrop-blur-sm"
          />
          <motion.div 
            initial={{ opacity: 0, scale: 0.95, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-4xl max-h-[90vh] overflow-y-auto relative z-10 shadow-2xl custom-scrollbar"
          >
            <div className="sticky top-0 bg-slate-900/80 backdrop-blur-md border-b border-slate-800 p-6 flex items-center justify-between z-20">
              <div className="flex items-center gap-6">
                <button 
                  onClick={() => setModalView('report')}
                  className={cn(
                    "text-sm font-bold uppercase tracking-widest transition-all",
                    modalView === 'report' ? "text-indigo-400 border-b-2 border-indigo-400 pb-1" : "text-slate-500 hover:text-slate-300"
                  )}
                >
                  Report
                </button>
                <button 
                  onClick={() => setModalView('analytics')}
                  className={cn(
                    "text-sm font-bold uppercase tracking-widest transition-all",
                    modalView === 'analytics' ? "text-indigo-400 border-b-2 border-indigo-400 pb-1" : "text-slate-500 hover:text-slate-300"
                  )}
                >
                  Analytics
                </button>
              </div>
                <button 
                  onClick={() => {
                    if (modalView === 'analytics') {
                      setModalView('report');
                    } else {
                      setSelectedSession(null);
                    }
                  }}
                  className="p-2 hover:bg-slate-800 rounded-xl transition-colors text-slate-400 hover:text-white"
                  title={modalView === 'analytics' ? "Back to Report" : "Close"}
                >
                  {modalView === 'analytics' ? <ArrowLeft size={24} /> : <X size={24} />}
                </button>
            </div>

            <div className="p-8 space-y-10">
              {modalView === 'report' ? (
                <>
                  {/* Summary Section */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    <div className="bg-indigo-500/10 border border-indigo-500/20 p-6 rounded-2xl text-center">
                      <p className="text-slate-400 text-xs uppercase tracking-widest mb-2">Overall Score</p>
                      <p className="text-4xl font-bold text-indigo-400">{selectedSession.score}%</p>
                    </div>
                    <div className="bg-emerald-500/10 border border-emerald-500/20 p-6 rounded-2xl text-center">
                      <p className="text-slate-400 text-xs uppercase tracking-widest mb-2">Selection Probability Chance</p>
                      <p className="text-4xl font-bold text-emerald-400">{selectedSession.score}%</p>
                    </div>
                    <div className="bg-amber-500/10 border border-amber-500/20 p-6 rounded-2xl text-center">
                      <p className="text-slate-400 text-xs uppercase tracking-widest mb-2">Confidence</p>
                      <p className="text-4xl font-bold text-amber-400">
                        {Math.round(getMetricValue(selectedSession.metrics?.avgConfidence || selectedSession.metrics?.confidence || 0))}%
                      </p>
                    </div>
                  </div>

                  <div className="space-y-4">
                    <h3 className="text-xl font-bold text-white flex items-center gap-2">
                      <Sparkles size={20} className="text-indigo-400" />
                      Executive Summary
                    </h3>
                    <p className="text-slate-300 leading-relaxed italic">"{selectedSession.report?.summary || selectedSession.report?.final_verdict}"</p>
                    {selectedSession.report?.motivational_message && (
                      <p className="text-slate-400 text-sm italic mt-2">{selectedSession.report.motivational_message}</p>
                    )}
                  </div>

                  {selectedSession.report?.final_verdict && (
                    <div className="space-y-4">
                      <h3 className="text-xl font-bold text-white flex items-center gap-2">
                        <BrainCircuit size={20} className="text-indigo-400" />
                        Knowledge Feedback
                      </h3>
                      <p className="text-slate-300 leading-relaxed">{selectedSession.report.final_verdict}</p>
                    </div>
                  )}

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                    <div className="space-y-4">
                      <h4 className="text-sm font-bold text-emerald-400 uppercase tracking-widest">Strengths</h4>
                      <ul className="space-y-3">
                        {(selectedSession.report?.strengths || selectedSession.report?.top_strengths || []).length > 0 ? 
                          (selectedSession.report?.strengths || selectedSession.report?.top_strengths || []).map((s: string, i: number) => (
                          <li key={i} className="flex items-start gap-3 text-slate-300 text-sm">
                            <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 mt-1.5 shrink-0" />
                            {s}
                          </li>
                        )) : (
                          <li className="text-slate-500 text-sm italic">None</li>
                        )}
                      </ul>
                    </div>
                    <div className="space-y-4">
                      <h4 className="text-sm font-bold text-amber-400 uppercase tracking-widest">Improvements</h4>
                      <ul className="space-y-3">
                        {(selectedSession.report?.improvements || selectedSession.report?.top_weaknesses || []).length > 0 ?
                          (selectedSession.report?.improvements || selectedSession.report?.top_weaknesses || []).map((im: string, i: number) => (
                          <li key={i} className="flex items-start gap-3 text-slate-300 text-sm">
                            <div className="w-1.5 h-1.5 rounded-full bg-amber-500 mt-1.5 shrink-0" />
                            {im}
                          </li>
                        )) : (
                          <li className="text-slate-500 text-sm italic">None</li>
                        )}
                      </ul>
                    </div>
                  </div>

                  <div className="pt-8 border-t border-slate-800/50">
                    <div className="flex items-center justify-between mb-6">
                      <h4 className="text-lg font-bold text-white">Domain Mastery Index</h4>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      {selectedSession.report?.scores ? Object.entries(selectedSession.report.scores).map(([topic, score]: [string, any], i) => (
                        <div key={i} className="bg-slate-800/30 p-4 rounded-2xl border border-slate-700/30">
                          <p className="text-xs text-slate-400 mb-1 capitalize">{topic.replace(/_/g, ' ')}</p>
                          <p className="text-xl font-bold text-white">{score}%</p>
                          <div className="w-full h-1 bg-slate-700 rounded-full mt-2 overflow-hidden">
                            <div 
                              className="h-full bg-indigo-500" 
                              style={{ width: `${score}%` }}
                            />
                          </div>
                        </div>
                      )) : (
                        <div className="col-span-full p-4 bg-slate-800/20 rounded-xl border border-slate-800/50 text-center">
                          <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Mastery data mapped via trajectory analysis</p>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="space-y-6">
                    <div className="flex items-center justify-between">
                      <h3 className="text-lg font-bold text-white flex items-center gap-2">
                        <FileText size={20} className="text-indigo-400" />
                        Question Transcript
                      </h3>
                      <button 
                        onClick={() => setModalView('analytics')}
                        className="text-[10px] font-bold text-indigo-400 uppercase tracking-widest hover:text-indigo-300 transition-colors flex items-center gap-1"
                      >
                         <BarChart2 size={12} />
                         View Detailed Analytics
                      </button>
                    </div>
                    <div className="space-y-4">
                      {selectedSession.history?.map((item: any, idx: number) => (
                        <div key={idx} className="bg-slate-950/40 border border-slate-800/50 rounded-2xl p-5 space-y-3">
                          <div className="flex items-start justify-between gap-4">
                            <div className="space-y-1">
                              <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Question {idx + 1}</p>
                              <p className="text-sm font-bold text-white">{item.question}</p>
                            </div>
                            <span className="px-3 py-1 bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 rounded-lg text-[10px] font-bold">
                              {item.score}/10
                            </span>
                          </div>
                          <div className="p-4 bg-slate-900/50 rounded-xl border border-slate-800/30 font-medium">
                            <p className="text-[10px] font-bold text-indigo-400 uppercase tracking-widest mb-2">Internal Evaluation</p>
                            <div className="text-xs text-slate-300 leading-relaxed italic">
                              "{item.answer}"
                            </div>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4 pt-4 border-t border-slate-800/50">
                                <div>
                                  <p className="text-[9px] font-bold text-emerald-400 uppercase tracking-widest mb-1">Strengths</p>
                                  <p className="text-[11px] text-slate-400">{item.what_was_good || item.evaluation?.what_was_good}</p>
                                </div>
                                <div>
                                  <p className="text-[9px] font-bold text-amber-400 uppercase tracking-widest mb-1">Gaps</p>
                                  <p className="text-[11px] text-slate-400">{item.what_was_missing || item.evaluation?.what_was_missing}</p>
                                </div>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              ) : (
                <div className="space-y-10">
                   <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                    {/* Radar Chart for Session */}
                    <div className="bg-slate-950/40 border border-slate-800/50 rounded-2xl p-8 flex flex-col items-center">
                      <h4 className="text-sm font-bold text-white uppercase tracking-widest mb-6">Equilibrium Spectrum</h4>
                      <div className="h-[300px] w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <RadarChart cx="50%" cy="50%" outerRadius="80%" data={[
                            { subject: 'Accuracy', A: selectedSession.score, fullMark: 100 },
                            { subject: 'Confidence', A: Math.round(getMetricValue(selectedSession.metrics?.avgConfidence || selectedSession.metrics?.confidence || 0)), fullMark: 100 },
                            { subject: 'Fluency', A: Math.round(100 - getMetricValue(selectedSession.metrics?.avgFumbling || selectedSession.metrics?.fumbling || 0)), fullMark: 100 },
                            { subject: 'Analytical', A: Math.round(getMetricValue(selectedSession.metrics?.avgFocus || selectedSession.metrics?.focus || 0)), fullMark: 100 },
                            { subject: 'Presence', A: Math.round(getMetricValue(selectedSession.metrics?.avgEyeContact || selectedSession.metrics?.eyeContact || 0)), fullMark: 100 },
                          ]}>
                            <PolarGrid stroke="#334155" />
                            <PolarAngleAxis dataKey="subject" tick={{ fill: '#64748b', fontSize: 11, fontWeight: 'bold' }} />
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

                    <div className="grid grid-cols-1 gap-4">
                       <div className="bg-slate-950/40 border border-slate-800/50 rounded-2xl p-6 flex flex-col justify-center text-center space-y-2">
                          <p className="text-slate-500 text-[10px] font-bold uppercase tracking-widest">Vocal Authority</p>
                          <p className="text-4xl font-bold text-indigo-400">{Math.round(getMetricValue(selectedSession.metrics?.avgConfidence || selectedSession.metrics?.confidence || 0))}%</p>
                       </div>
                       <div className="bg-slate-950/40 border border-slate-800/50 rounded-2xl p-6 flex flex-col justify-center text-center space-y-2">
                          <p className="text-slate-500 text-[10px] font-bold uppercase tracking-widest">Thematic focus</p>
                          <p className="text-4xl font-bold text-emerald-400">{Math.round(getMetricValue(selectedSession.metrics?.focus || 0))}%</p>
                       </div>
                       <div className="bg-slate-950/40 border border-slate-800/50 rounded-2xl p-6 flex flex-col justify-center text-center space-y-2">
                          <p className="text-slate-500 text-[10px] font-bold uppercase tracking-widest">Visual Engagement</p>
                          <p className="text-4xl font-bold text-amber-400">{Math.round(getMetricValue(selectedSession.metrics?.eyeContact || 0))}%</p>
                       </div>
                       <div className="bg-slate-950/40 border border-slate-800/50 rounded-2xl p-6 flex flex-col justify-center text-center space-y-2">
                          <p className="text-slate-500 text-[10px] font-bold uppercase tracking-widest">Atomic Fluency</p>
                          <p className="text-4xl font-bold text-blue-400">{selectedSession.metrics?.wpm || '...'}</p>
                          <p className="text-[10px] text-slate-500 font-bold uppercase">Words Per Minute</p>
                       </div>
                    </div>
                  </div>

                  <div className="space-y-6">
                    <h4 className="text-sm font-bold text-white uppercase tracking-widest">Session Performance Trajectory</h4>
                    <div className="h-[250px] bg-slate-950/40 border border-slate-800/50 rounded-2xl p-6">
                       <ResponsiveContainer width="100%" height="100%">
                         <AreaChart data={selectedSession.history?.map((h: any, i: number) => ({
                           name: `Q${i+1}`,
                           score: h.score * 10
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
                </div>
              )}

              <div className="flex flex-col sm:flex-row gap-4 pt-6 border-t border-slate-800">
                <button 
                  onClick={() => downloadSessionPDF(selectedSession)}
                  className="flex-1 py-4 bg-indigo-600 hover:bg-indigo-500 text-white rounded-2xl font-bold transition-all flex items-center justify-center gap-2"
                >
                  <Download size={20} />
                  Download PDF Report
                </button>
                <button 
                  onClick={() => {
                    if (modalView === 'analytics') {
                      setModalView('report');
                    } else {
                      setSelectedSession(null);
                    }
                  }}
                  className="flex-1 py-4 bg-slate-800 hover:bg-slate-700 text-white rounded-2xl font-bold transition-all flex items-center justify-center gap-2"
                >
                  <BarChart2 size={20} />
                  {modalView === 'analytics' ? "Back to Report" : "Exit to Hub"}
                </button>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </div>
  );
};
