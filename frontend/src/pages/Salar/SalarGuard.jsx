import { Navigate } from 'react-router-dom';
import { isUnlocked } from '../../lib/salarApi';

// Sans code saisi, on revient à la porte (/34L4R).
export default function SalarGuard({ children }) {
  return isUnlocked() ? children : <Navigate to="/34L4R" replace />;
}
