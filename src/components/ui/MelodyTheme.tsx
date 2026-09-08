import type { ReactNode } from 'react';
import { Theme } from '@astryxdesign/core/theme';
import { melodyTheme } from '../../themes/melody.js';
import '../../themes/melody.css';

type MelodyThemeProps = {
  children: ReactNode;
};

export function MelodyTheme({ children }: MelodyThemeProps) {
  return (
    <Theme theme={melodyTheme} mode="dark">
      {children}
    </Theme>
  );
}
