'use client';

import * as React from 'react';
import { Smartphone } from 'lucide-react';
import {
  InstallGuide,
  NotificationPermissionCard,
  type NotificationPermissionState,
  type PwaInstallState,
} from '../pwa';
import { SegmentedControl, type SegmentedOption } from '../ui';

type ScenarioId = 'ios-safari' | 'installed' | 'android' | 'denied';

const SCENARIO_OPTIONS: SegmentedOption<ScenarioId>[] = [
  { value: 'ios-safari', label: 'iOS Safari' },
  { value: 'installed', label: 'Đã cài (Standalone)' },
  { value: 'android', label: 'Android' },
  { value: 'denied', label: 'Chặn thông báo' },
];

export function PwaShowcase() {
  const [scenario, setScenario] = React.useState<ScenarioId>('ios-safari');

  const installOverride: PwaInstallState =
    scenario === 'ios-safari'
      ? 'ios-safari'
      : scenario === 'installed'
        ? 'installed'
        : scenario === 'android'
          ? 'android-installable'
          : 'installed';

  const notifOverride: NotificationPermissionState =
    scenario === 'denied' ? 'denied' : 'default';

  const requireIosInstall = scenario === 'ios-safari';

  return (
    <section
      id="pwa-section"
      aria-labelledby="sec-pwa"
      className="space-y-4 border-t border-line pt-8"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.14em] text-accent">
            <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
            A2.2 · PWA shell &amp; hướng dẫn cài đặt
          </p>
          <h2
            id="sec-pwa"
            className="font-display text-xl font-bold tracking-tight text-fg"
          >
            Hướng dẫn cài đặt &amp; xin quyền thông báo
          </h2>
          <p className="text-sm text-muted">
            Mô phỏng các trạng thái nhận diện thiết bị: iOS Safari, đã cài Standalone, Android prompt và trạng thái chặn thông báo.
          </p>
        </div>

        <SegmentedControl
          ariaLabel="Chọn kịch bản PWA"
          options={SCENARIO_OPTIONS}
          value={scenario}
          onChange={setScenario}
        />
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <InstallGuide
          overrideState={installOverride}
          simulatePromptReady={scenario === 'android'}
        />
        <NotificationPermissionCard
          overridePermission={notifOverride}
          overrideRequireIosInstall={requireIosInstall}
        />
      </div>
    </section>
  );
}
