import { BarChart3, Columns3, LogOut } from "lucide-react";
import { lazy, Suspense } from "react";
import { Navigate, NavLink, Outlet, Route, Routes } from "react-router-dom";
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
  if (!user) return <Navigate to="/login" replace />;
  return (
    <div className="flex h-dvh flex-col md:flex-row">
      <nav className="flex shrink-0 items-center gap-1 border-b border-line bg-white p-3 md:w-52 md:flex-col md:items-stretch md:border-r md:border-b-0">
        <p className="mr-auto font-display text-lg font-bold md:mr-0 md:mb-4">Placement Tracker</p>
        {links.map(({ to, label, icon: Icon }) => (
          <NavLink key={to} to={to} end className={({ isActive }) =>
            `flex items-center gap-2 rounded-md px-3 py-2 text-sm font-semibold ${isActive ? "bg-ground text-accent" : "text-muted"}`}>
            <Icon size={18} /><span className="max-sm:sr-only">{label}</span>
          </NavLink>
        ))}
        <div className="md:mt-auto">
          <p className="truncate px-3 text-sm text-muted max-md:hidden">{user.name}</p>
          <button onClick={() => logout().catch(() => window.alert("Could not sign out. Try again."))}
            className="flex items-center gap-2 px-3 py-2 text-sm font-semibold text-muted">
            <LogOut size={18} /><span className="max-sm:sr-only">Sign out</span>
          </button>
        </div>
      </nav>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <header className="flex justify-end border-b border-line bg-white px-4 py-2">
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
