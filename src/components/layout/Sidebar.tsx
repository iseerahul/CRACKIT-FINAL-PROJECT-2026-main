import React from 'react';
import { NavLink } from 'react-router-dom';
import { 
  LayoutDashboard, 
  Mic2, 
  Target, 
  BarChart3, 
  User,
  Settings, 
  LogOut,
  BrainCircuit,
  X
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useSidebar } from '@/context/SidebarContext';

const navItems = [
  { icon: LayoutDashboard, label: 'Dashboard', path: '/' },
  { icon: Mic2, label: 'Domain Specialist', path: '/interview/domain' },
  { icon: BrainCircuit, label: 'Experience Audit', path: '/interview/resume' },
  { icon: Target, label: 'Skill Gap', path: '/skill-gap' },
  { icon: BarChart3, label: 'Progress', path: '/progress' },
  { icon: User, label: 'Profile', path: '/profile' },
];

export const Sidebar = () => {
  const { isOpen, close } = useSidebar();

  return (
    <>
      {/* Mobile Backdrop */}
      {isOpen && (
        <div 
          className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm z-50 lg:hidden"
          onClick={close}
        />
      )}

      <aside className={cn(
        "fixed inset-y-0 left-0 w-72 flex flex-col bg-slate-900 shadow-2xl z-50 transition-all duration-300 transform lg:static lg:bg-slate-900/50 lg:backdrop-blur-xl lg:border-r lg:border-slate-800/50 p-6",
        isOpen ? "translate-x-0" : "-translate-x-full lg:-ml-72 lg:opacity-0"
      )}>
        <div className="flex items-center justify-between gap-3 px-2 mb-12">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-indigo-600 rounded-xl flex items-center justify-center shadow-lg shadow-indigo-500/20 ring-1 ring-indigo-400/30">
              <BrainCircuit className="text-white" size={24} />
            </div>
            <span className="text-xl font-bold tracking-tight bg-clip-text text-transparent bg-gradient-to-r from-white to-slate-400">
              Crack-It
            </span>
          </div>
          <button 
            onClick={close}
            className="p-2 text-slate-400 hover:bg-slate-800 rounded-lg transition-colors"
          >
            <X size={20} />
          </button>
        </div>

        <nav className="flex-1 space-y-1.5">
          {navItems.map((item) => (
            <NavLink
              key={item.path}
              to={item.path}
              className={({ isActive }) => cn(
                "flex items-center gap-3 px-4 py-3 rounded-xl transition-all duration-200 group",
                isActive 
                  ? "bg-indigo-500/10 text-indigo-400 font-medium ring-1 ring-indigo-500/20" 
                  : "text-slate-400 hover:bg-slate-800/50 hover:text-slate-200"
              )}
            >
              <item.icon size={20} className={cn("transition-transform group-hover:scale-110")} />
              <span>{item.label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="pt-6 mt-6 border-t border-slate-800/50 space-y-1.5">
          <NavLink 
            to="/profile"
            className={({ isActive }) => cn(
              "w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all",
              isActive 
                ? "bg-indigo-500/10 text-indigo-400 font-medium ring-1 ring-indigo-500/20" 
                : "text-slate-400 hover:bg-slate-800/50 hover:text-slate-200"
            )}
          >
            <Settings size={20} />
            <span>Settings</span>
          </NavLink>
          <button className="w-full flex items-center gap-3 px-4 py-3 rounded-xl text-red-400/80 hover:bg-red-500/10 hover:text-red-400 transition-all">
            <LogOut size={20} />
            <span>Logout</span>
          </button>
        </div>
      </aside>
    </>
  );
};
