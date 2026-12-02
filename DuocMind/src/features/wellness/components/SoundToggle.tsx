import React from 'react';
import { StyleSheet } from 'react-native';

import { SpeakerIcon } from '@/shared/components/Icons';
import { ScalePress } from '@/shared/components/ScalePress';
import { resourceColors } from './resourceStyles';

const { border, ivory } = resourceColors;

interface Props {
  enabled: boolean;
  onChange: (enabled: boolean) => void;
}

/** Botón de bocina para encender o apagar el sonido de la respiración. */
export function SoundToggle({ enabled, onChange }: Props) {
  return (
    <ScalePress
      style={styles.button}
      onPress={() => onChange(!enabled)}
      accessibilityRole="switch"
      accessibilityLabel="Sonido de la respiración"
      accessibilityState={{ checked: enabled }}
    >
      <SpeakerIcon muted={!enabled} />
    </ScalePress>
  );
}

const styles = StyleSheet.create({
  button: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: ivory,
    borderWidth: 1,
    borderColor: border,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
