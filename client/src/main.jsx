import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './auth.jsx';
import Layout from './components/Layout.jsx';
import { ToastProvider } from './components/feedback.jsx';
import { Loading } from './components/ui.jsx';
import Dashboard from './pages/Dashboard.jsx';
import DataPage from './pages/DataPage.jsx';
import Login from './pages/Login.jsx';
import NotFound from './pages/NotFound.jsx';
import Reports from './pages/Reports.jsx';
import StudentDetail from './pages/StudentDetail.jsx';
import StudentForm from './pages/StudentForm.jsx';
import Students from './pages/Students.jsx';
import Subjects from './pages/Subjects.jsx';
import Users from './pages/Users.jsx';
import './styles.css';

document.documentElement.dataset.theme = localStorage.getItem('theme') || 'light';

/** Only render children for the given roles; otherwise send the user to their home page. */
function Only({ roles, children }) {
  const { user } = useAuth();
  if (!roles.includes(user.role)) return <Navigate to={user.role === 'student' ? `/students/${user.student_id}` : '/'} replace />;
  return children;
}

function App() {
  const { user } = useAuth();
  if (user === undefined) return <div style={{ minHeight: '100vh', display: 'grid' }}><Loading label="Starting…" /></div>;
  if (!user) return <Login />;

  const staff = ['admin', 'teacher'];
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Only roles={staff}><Dashboard /></Only>} />
        <Route path="students" element={<Only roles={staff}><Students /></Only>} />
        <Route path="students/new" element={<Only roles={['admin']}><StudentForm /></Only>} />
        <Route path="students/:id" element={<StudentDetail />} />
        <Route path="students/:id/edit" element={<Only roles={['admin']}><StudentForm /></Only>} />
        <Route path="subjects" element={<Only roles={staff}><Subjects /></Only>} />
        <Route path="reports" element={<Only roles={staff}><Reports /></Only>} />
        <Route path="data" element={<Only roles={['admin']}><DataPage /></Only>} />
        <Route path="users" element={<Only roles={['admin']}><Users /></Only>} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <App />
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  </StrictMode>,
);
