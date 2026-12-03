import { notFound } from 'next/navigation';
import { DesignShowcase } from '../../components/design/design-showcase';

export default function DesignSystemPage() {
  if (process.env.NODE_ENV === 'production') {
    notFound();
  }

  return <DesignShowcase />;
}
