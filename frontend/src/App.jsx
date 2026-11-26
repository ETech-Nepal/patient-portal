import { useAuth } from './auth.jsx';
import { Login } from './pages/Login.jsx';
import { Dashboard } from './pages/Dashboard.jsx';

export function App() {
  const { session } = useAuth();
  return session?.token ? <Dashboard /> : <Login />;
}
