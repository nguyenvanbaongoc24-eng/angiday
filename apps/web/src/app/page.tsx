import { cookies } from 'next/headers';
import { HomeScreen } from '../components/home';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const cookieStore = await cookies();
  const isAuthenticated = cookieStore
    .getAll()
    .some((c) => c.name.startsWith('sb-') && c.name.includes('auth-token'));
  return <HomeScreen isAuthenticated={isAuthenticated} />;
}
