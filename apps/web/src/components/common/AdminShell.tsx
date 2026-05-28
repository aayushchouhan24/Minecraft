import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAppSelector } from '../../store/hooks';

export default function AdminShell({ children }: { children: React.ReactNode }) {
  const navigate = useNavigate();
  const { user, token } = useAppSelector((state) => state.auth);

  useEffect(() => {
    if (!token || !user) {
      navigate('/login', { replace: true });
    }
  }, [token, user, navigate]);

  if (!user || !token) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%' }}>
        <h1 className="pixel-title">Loading...</h1>
      </div>
    );
  }

  // Visual layout is now handled by BaseLayout in App.tsx
  return <>{children}</>;
}
