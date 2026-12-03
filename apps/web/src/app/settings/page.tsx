import type { Metadata } from 'next';
import { SettingsScreen } from '../../components/settings';

export const metadata: Metadata = {
  title: 'Cài đặt – Angiday',
  description:
    'Chỉnh giờ ăn, món kiêng, chu kỳ tránh lặp, ngưỡng sao quán và điểm neo vị trí.',
};

export default function SettingsPage() {
  return <SettingsScreen />;
}
