

import React from 'react';
import { View, StyleSheet, ViewProps } from 'react-native';
import { CardStyle } from '../constants/theme';


type CardProps = ViewProps & {
  children?: React.ReactNode;
};

export function Card({ style, children, ...props }: CardProps) {
  return (
    <View style={[styles.card, style]} {...props}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    ...CardStyle,
  },
});
