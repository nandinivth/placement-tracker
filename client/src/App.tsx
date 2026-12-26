import { BarChart3, Columns3, LogOut } from "lucide-react";
import { lazy, Suspense } from "react";
import { Navigate, NavLink, Outlet, Route, Routes, useLocation } from "react-router-dom";
import { KanbanBoard } from "./components/KanbanBoard";
import { NotificationBell } from "./components/NotificationBell";
import { useAuth } from "./context/AuthContext";
import LoginPage from "./pages/LoginPage";
import RegisterPage from "./pages/RegisterPage";

const DashboardPage = lazy(() => import("./pages/DashboardPage"));

const links = [
  { to: "/", label: "Board", icon: Columns3 },
  { to: "/dashboard", label: "Dashboard", icon: BarChart3 },
];

function Layout() {
  const { user, logout } = useAuth();
  const { pathname } = useLocation();
  if (!user) return <Navigate to="/login" replace />;
  return (
    <div className="flex h-dvh flex-col md:flex-row">
      <nav className="flex shrink-0 items-center gap-1 bg-navy p-3 text-white md:w-56 md:flex-col md:items-stretch">
        <p className="mr-auto text-lg font-bold md:mr-0 md:mb-3 md:border-b md:border-white/15 md:px-3 md:pb-4">Placement Tracker</p>
        {links.map(({ to, label, icon: Icon }) => (
          <NavLink key={to} to={to} end className={({ isActive }) =>
            `flex items-center gap-2 rounded px-3 py-2 text-sm font-semibold ${isActive ? "bg-white/10 text-[#FFA586]" : "text-slate-300 hover:bg-white/10"}`}>
            <Icon size={18} /><span className="max-sm:sr-only">{label}</span>
          </NavLink>
        ))}
        <div className="md:mt-auto">
          <p className="truncate px-3 text-sm text-slate-300 max-md:hidden">{user.name}</p>
          <button onClick={() => logout().catch(() => window.alert("Could not sign out. Try again."))}
            className="flex items-center gap-2 px-3 py-2 text-sm font-semibold text-slate-300">
            <LogOut size={18} /><span className="max-sm:sr-only">Sign out</span>
          </button>
        </div>
      </nav>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between border-b border-line bg-white px-5 py-2">
          <h1 className="text-xl font-bold">{pathname === "/dashboard" ? "Dashboard" : "Application board"}</h1>
          <NotificationBell />
        </header>
        <main className="min-h-0 flex-1 overflow-auto">
          <Suspense fallback={<p className="p-6 text-muted">Loading…</p>}><Outlet /></Suspense>
        </main>
      </div>
    </div>
  );
}

export default function App() {
  const { user, loading } = useAuth();
  if (loading) return <p className="p-6 text-muted">Loading…</p>;
  return (
    <Routes>
      <Route path="/login" element={user ? <Navigate to="/" replace /> : <LoginPage />} />
      <Route path="/register" element={user ? <Navigate to="/" replace /> : <RegisterPage />} />
      <Route element={<Layout />}>
        <Route index element={<KanbanBoard />} />
        <Route path="dashboard" element={<DashboardPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
