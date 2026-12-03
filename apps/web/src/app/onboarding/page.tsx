import type { Metadata } from 'next';
import { OnboardingWizard } from '../../components/settings';

export const metadata: Metadata = {
  title: 'Thiết lập ban đầu – Angiday',
  description:
    'Chọn món kiêng, giờ ăn, điểm neo vị trí và chu kỳ tránh lặp trong 4 bước ngắn.',
};

export default function OnboardingPage() {
  return <OnboardingWizard />;
}
