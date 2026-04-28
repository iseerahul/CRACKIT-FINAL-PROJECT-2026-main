import React, { useState, useEffect } from 'react';
import { db, auth } from '@/lib/firebase';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { useAuth } from '@/hooks/useAuth';
import { motion, AnimatePresence } from 'motion/react';
import { 
  User, 
  Mail, 
  Briefcase, 
  Camera, 
  Save, 
  Loader2, 
  CheckCircle2,
  AlertCircle
} from 'lucide-react';
import { cn } from '@/lib/utils';

export const Profile = () => {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error', text: string } | null>(null);
  
  const [profile, setProfile] = useState({
    full_name: '',
    avatar_url: '',
    professional_summary: ''
  });

  useEffect(() => {
    if (user) {
      getProfile();
    }
  }, [user]);

  async function getProfile() {
    try {
      setLoading(true);
      if (!user) return;

      const docRef = doc(db, 'users', user.uid);
      const docSnap = await getDoc(docRef);

      if (docSnap.exists()) {
        const data = docSnap.data();
        setProfile({
          full_name: data.full_name || '',
          avatar_url: data.avatar_url || '',
          professional_summary: data.professional_summary || ''
        });
      }
    } catch (error: any) {
      console.error('Error loading user data!', error.message);
    } finally {
      setLoading(false);
    }
  }

  async function updateProfile(e: React.FormEvent) {
    e.preventDefault();
    try {
      setSaving(true);
      setMessage(null);
      if (!user) return;

      const updates = {
        ...profile,
        updated_at: new Date().toISOString(),
      };

      await setDoc(doc(db, 'users', user.uid), updates, { merge: true });

      setMessage({ type: 'success', text: 'Profile updated successfully!' });
    } catch (error: any) {
      setMessage({ type: 'error', text: error.message });
    } finally {
      setSaving(false);
    }
  }

  const completionPercentage = (() => {
    const fields = [profile.full_name, profile.professional_summary, profile.avatar_url];
    const filled = fields.filter(f => f && f.length > 0).length;
    return Math.round((filled / fields.length) * 100);
  })();

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px] space-y-4">
        <Loader2 className="w-10 h-10 text-[#FCFF00] animate-spin" />
        <p className="text-[10px] font-bold text-white/30 uppercase tracking-[0.2em]">Synchronizing Profile...</p>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto space-y-12">
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-6 border-b border-white/10 pb-8">
        <div className="space-y-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 bg-indigo-500/10 border border-indigo-500/20 rounded-full">
            <User className="text-indigo-400" size={14} />
            <span className="text-[10px] font-bold text-indigo-400 uppercase tracking-[0.2em]">Candidate Profile</span>
          </div>
          <h1 className="text-4xl font-bold text-white">
            Personal Intelligence
          </h1>
          <p className="text-white/60 text-sm max-w-xl font-light tracking-wide">
            Manage your professional presence. This data calibrates our system to provide 
            more accurate, industry-specific interview simulations.
          </p>
        </div>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Column: Card */}
        <div className="lg:col-span-4 space-y-6">
          <div className="bg-white/5 border border-white/10 rounded-3xl p-8 flex flex-col items-center text-center space-y-8 relative overflow-hidden group">
            <div className="absolute top-0 right-0 w-32 h-32 bg-indigo-500/5 blur-3xl pointer-events-none group-hover:bg-indigo-500/10 transition-all duration-700" />
            
            <div className="relative group/avatar">
              <div className="w-40 h-40 bg-gradient-to-br from-indigo-500 to-purple-600 rounded-3xl flex items-center justify-center text-white text-5xl font-bold shadow-2xl ring-1 ring-white/10 overflow-hidden transform group-hover/avatar:rotate-3 transition-transform duration-500">
                {profile.avatar_url ? (
                  <img src={profile.avatar_url} alt="Avatar" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                ) : (
                  profile.full_name?.charAt(0) || user?.email?.charAt(0).toUpperCase()
                )}
              </div>
              <div className="absolute -bottom-2 -right-2 p-3 bg-[#FCFF00] rounded-2xl text-black shadow-xl ring-4 ring-[#0A0A0A] group-hover/avatar:scale-110 transition-transform">
                <Camera size={20} />
              </div>
            </div>

            <div className="space-y-2">
              <h2 className="text-2xl font-bold uppercase tracking-tight text-white">
                {profile.full_name || 'Designation Awaited'}
              </h2>
              <p className="text-xs font-bold text-white/30 uppercase tracking-[0.15em]">{user?.email}</p>
            </div>

            <div className="w-full pt-8 border-t border-white/5 space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/40">Integrity Score</span>
                <span className="text-xs font-bold text-[#FCFF00]">{completionPercentage}%</span>
              </div>
              <div className="h-2 bg-white/5 rounded-full overflow-hidden">
                <motion.div 
                  className="h-full bg-gradient-to-r from-indigo-500 to-[#FCFF00]" 
                  initial={{ width: 0 }}
                  animate={{ width: `${completionPercentage}%` }}
                  transition={{ duration: 1.5, ease: "circOut" }}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Form */}
        <div className="lg:col-span-8">
          <form onSubmit={updateProfile} className="bg-white/5 border border-white/10 rounded-3xl p-8 md:p-10 space-y-10 relative overflow-hidden">
            <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-indigo-500 via-[#FCFF00] to-emerald-500" />
            
            <AnimatePresence mode="wait">
              {message && (
                <motion.div 
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  className={cn(
                    "p-4 rounded-2xl flex items-center gap-4 text-xs font-bold uppercase tracking-widest border",
                    message.type === 'success' ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20" : "bg-red-500/10 text-red-400 border-red-500/20"
                  )}
                >
                  {message.type === 'success' ? <CheckCircle2 size={18} /> : <AlertCircle size={18} />}
                  {message.text}
                </motion.div>
              )}
            </AnimatePresence>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
              <div className="space-y-3">
                <label className="text-[10px] font-bold text-white/40 uppercase tracking-[0.2em] px-1">
                  Full Designation
                </label>
                <div className="relative group">
                  <User className="absolute left-4 top-1/2 -translate-y-1/2 text-white/20 group-focus-within:text-[#FCFF00] transition-colors" size={18} />
                  <input 
                    type="text" 
                    value={profile.full_name}
                    onChange={(e) => setProfile({ ...profile, full_name: e.target.value })}
                    placeholder="e.g. Senior Systems Engineer"
                    className="w-full bg-white/5 border border-white/10 rounded-2xl pl-12 pr-6 py-4 text-white focus:outline-none focus:border-[#FCFF00] transition-all"
                  />
                </div>
              </div>

              <div className="space-y-3">
                <label className="text-[10px] font-bold text-white/40 uppercase tracking-[0.2em] px-1">
                  Authentication Node
                </label>
                <div className="relative">
                  <Mail className="absolute left-4 top-1/2 -translate-y-1/2 text-white/10" size={18} />
                  <input 
                    type="email" 
                    value={user?.email || ''}
                    disabled
                    className="w-full bg-white/[0.02] border border-white/5 rounded-2xl pl-12 pr-6 py-4 text-white/30 cursor-not-allowed"
                  />
                </div>
              </div>

              <div className="md:col-span-2 space-y-3">
                <label className="text-[10px] font-bold text-white/40 uppercase tracking-[0.2em] px-1">
                  Avatar Endpoints (URL)
                </label>
                <div className="relative group">
                  <Camera className="absolute left-4 top-4 text-white/20 group-focus-within:text-[#FCFF00] transition-colors" size={18} />
                  <input 
                    type="text" 
                    value={profile.avatar_url}
                    onChange={(e) => setProfile({ ...profile, avatar_url: e.target.value })}
                    placeholder="https://assets.cloud.com/user-avatar.jpg"
                    className="w-full bg-white/5 border border-white/10 rounded-2xl pl-12 pr-6 py-4 text-white focus:outline-none focus:border-[#FCFF00] transition-all text-xs"
                  />
                </div>
              </div>

              <div className="md:col-span-2 space-y-3">
                <label className="text-[10px] font-bold text-white/40 uppercase tracking-[0.2em] px-1">
                  Professional Trajectory Summary
                </label>
                <div className="relative group">
                  <Briefcase className="absolute left-4 top-4 text-white/20 group-focus-within:text-[#FCFF00] transition-colors" size={18} />
                  <textarea 
                    value={profile.professional_summary}
                    onChange={(e) => setProfile({ ...profile, professional_summary: e.target.value })}
                    placeholder="Outline your professional experience, key achievements, and career objectives..."
                    className="w-full bg-white/5 border border-white/10 rounded-2xl pl-12 pr-6 py-4 text-white focus:outline-none focus:border-[#FCFF00] transition-all min-h-[160px] resize-none leading-relaxed"
                  />
                </div>
              </div>
            </div>

            <div className="pt-6 border-t border-white/5 flex flex-col md:flex-row items-center justify-between gap-6">
              <p className="text-[9px] font-bold text-white/30 uppercase tracking-widest max-w-xs text-center md:text-left">
                Finalizing these parameters will update your profile across the entire system.
              </p>
              <button 
                type="submit"
                disabled={saving}
                className="group w-full md:w-auto px-10 py-5 bg-white text-black font-bold uppercase text-xs rounded-full hover:bg-[#FCFF00] shadow-[0_10px_30px_rgba(255,255,255,0.1)] active:scale-95 transition-all flex items-center justify-center gap-3 disabled:opacity-50"
              >
                {saving ? (
                  <Loader2 className="w-4 h-4 animate-spin text-black" />
                ) : (
                  <>
                    Commit Changes
                    <Save size={18} className="group-hover:scale-110 transition-transform" />
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
