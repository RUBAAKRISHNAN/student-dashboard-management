import { Compass } from 'lucide-react';
import { Link } from 'react-router-dom';

export default function NotFound() {
  return (
    <div className="card">
      <div className="center-state">
        <div className="stat-icon tone-brand"><Compass size={30} /></div>
        <h3>Page not found</h3>
        <p style={{ margin: 0 }}>The page you are looking for does not exist.</p>
        <Link to="/" className="btn btn-primary">Go to Dashboard</Link>
      </div>
    </div>
  );
}
