import React from 'react';
import { SettingsModule as SettingsModuleInner } from './SettingsModule';
import { SettingsProvider } from './SettingsStore';

export function SettingsModule() {
  return React.createElement(
    SettingsProvider,
    null,
    React.createElement(SettingsModuleInner)
  );
}
