import { Navigate } from 'react-router-dom';
import AppLayout from '@/components/app/AppLayout';
import { useMyOrgs } from '@/hooks/useOrgs';
import OrgsHome from './OrgsHome';
import { LoadingRows } from './shared';

/**
 * `/orgs`: opens the organization you joined first, straight on its dashboard. Only someone in no organization sees
 * the list, where they can create or join one. The list is also kept at `/orgs/all`.
 */
export default function OrgsEntry() {
  const mine = useMyOrgs();
  if (mine.loading) return <AppLayout title="Organizations"><LoadingRows rows={3} /></AppLayout>;
  if (!mine.error && mine.data.length > 0) {
    const first = mine.data.reduce((a, b) => (b.joinedAt < a.joinedAt ? b : a));
    return <Navigate to={`/orgs/${first.org.id}`} replace />;
  }
  return <OrgsHome />;
}
