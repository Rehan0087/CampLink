import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import Navbar from './components/Navbar';
import Layout from './components/Layout';
import Home from './pages/Home';
import Login from './pages/Login';
import Register from './pages/Register';
import CreateActivity from './pages/CreateActivity';
import ActivityDetails from './pages/ActivityDetails';
import Teams from './pages/Teams';
import Calendar from './pages/Calendar';
import Notifications from './pages/Notifications';
import Channels from './pages/Channels';
import Profile from './pages/Profile';
import Friends from './pages/Friends';
import MyActivities from './pages/MyActivities';
import ForYou from './pages/ForYou';
import Availability from './pages/Availability';
import Admin from './pages/Admin';
import Onboarding from './pages/Onboarding';
import { AnimatePresence, motion } from 'framer-motion';

// Protected Route Wrapper
import { useAuth } from './context/AuthContext';
const ProtectedRoute = ({ children }) => {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" />;
  return children;
};

const AdminRoute = ({ children }) => {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" />;
  if (user.role !== 'admin') return <Navigate to="/" />;
  return children;
};

const PageWrapper = ({ children }) => (
  <motion.div
    initial={{ opacity: 0, y: 8 }}
    animate={{ opacity: 1, y: 0 }}
    exit={{ opacity: 0, y: -8 }}
    transition={{ duration: 0.2, ease: "easeOut" }}
    className="w-full"
  >
    {children}
  </motion.div>
);

const AppShell = () => {
  const location = useLocation();
  const hideNavbar = location.pathname === '/login' || location.pathname === '/register';

  return (
    <div className="app-shell selection:bg-[var(--c-primary)] selection:text-[var(--bg-primary)]">
      {!hideNavbar && <Navbar />}
      <AnimatePresence mode="wait">
        <Routes location={location} key={location.pathname}>
          {/* Full Width Pages */}
          <Route path="/" element={<PageWrapper><Home /></PageWrapper>} />
          <Route path="/onboarding" element={<PageWrapper><Onboarding /></PageWrapper>} />
          <Route path="/activities/:id" element={<PageWrapper><ActivityDetails /></PageWrapper>} />
          <Route path="/login" element={<PageWrapper><Login /></PageWrapper>} />
          <Route path="/register" element={<PageWrapper><Register /></PageWrapper>} />

          {/* Pages with Container Layout */}
          <Route element={<Layout />}>
            <Route path="/calendar" element={<ProtectedRoute><PageWrapper><Calendar /></PageWrapper></ProtectedRoute>} />
            <Route path="/availability" element={<ProtectedRoute><PageWrapper><Availability /></PageWrapper></ProtectedRoute>} />
            <Route path="/for-you" element={<ProtectedRoute><PageWrapper><ForYou /></PageWrapper></ProtectedRoute>} />
            <Route path="/channels" element={<ProtectedRoute><PageWrapper><Channels /></PageWrapper></ProtectedRoute>} />
            <Route path="/notifications" element={<ProtectedRoute><PageWrapper><Notifications /></PageWrapper></ProtectedRoute>} />
            <Route path="/activities/:id/teams" element={<ProtectedRoute><PageWrapper><Teams /></PageWrapper></ProtectedRoute>} />
            <Route path="/create" element={
              <ProtectedRoute>
                <PageWrapper><CreateActivity /></PageWrapper>
              </ProtectedRoute>
            } />
            <Route path="/profile" element={<ProtectedRoute><PageWrapper><Profile /></PageWrapper></ProtectedRoute>} />
            <Route path="/friends" element={<ProtectedRoute><PageWrapper><Friends /></PageWrapper></ProtectedRoute>} />
            <Route path="/my-activities" element={<ProtectedRoute><PageWrapper><MyActivities /></PageWrapper></ProtectedRoute>} />
            <Route path="/admin" element={<AdminRoute><PageWrapper><Admin /></PageWrapper></AdminRoute>} />
          </Route>
        </Routes>
      </AnimatePresence>
    </div>
  );
};

function App() {
  return (
    <AuthProvider>
      <Router>
        <AppShell />
      </Router>
    </AuthProvider>
  );
}

export default App;
