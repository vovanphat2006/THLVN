import React from 'react';
import { Composition } from 'remotion';
import { MainComposition } from './Video';
import { FPS, TOTAL_SECONDS } from './config';

export const RemotionRoot: React.FC = () => (
  <Composition
    id="MainVideo"
    component={MainComposition}
    durationInFrames={TOTAL_SECONDS * FPS}
    fps={FPS}
    width={1080}
    height={1920}
  />
);
