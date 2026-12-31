import React from 'react';
import {
  AbsoluteFill,
  Audio,
  Easing,
  Img,
  Sequence,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
} from 'remotion';
import { loadFont } from '@remotion/google-fonts/BeVietnamPro';
import {
  ASSETS,
  BPM,
  Block,
  FPS,
  MUTED,
  RED,
  SCENES,
  SONG_SECONDS,
  SONG_START,
  Scene as SceneCfg,
  TITLE,
  TOTAL_SECONDS,
  VOICES,
  WHITE,
  YELLOW,
} from './config';

const { fontFamily } = loadFont('normal', {
  weights: ['800', '900'],
  subsets: ['vietnamese', 'latin'],
});

const BEAT = 60 / BPM;

// ---------- Khối chữ ----------
const Tokens: React.FC<{ block: Block }> = ({ block }) => {
  const frame = useCurrentFrame();
  const { size, ghost, tokens } = block;
  return (
    <div
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        justifyContent: 'center',
        columnGap: size * 0.28,
        rowGap: size * 0.1,
        maxWidth: 940,
        fontFamily,
        fontWeight: 800,
        fontSize: size,
        lineHeight: 1.18,
        textAlign: 'center',
      }}
    >
      {tokens.map((k, i) => {
        const f = frame - Math.round(k.at * FPS);
        const on = f >= 0;
        const s = spring({
          frame: Math.max(f, 0),
          fps: FPS,
          config: { damping: 13, stiffness: 160, mass: 0.6 },
        });
        const opacity = on ? Math.min(1, s * 1.6) : ghost ? 0.2 : 0;
        const ty = ghost ? 0 : on ? (1 - s) * 34 : 34;
        const sc = on ? interpolate(s, [0, 1], [ghost ? 1.16 : 0.9, 1]) : 1;
        const color = k.c ?? WHITE;
        return (
          <span
            key={i}
            style={{
              display: 'inline-block',
              color,
              opacity: on || ghost ? Math.max(opacity, ghost ? 0.2 : 0) : 0,
              transform: `translateY(${ty}px) scale(${sc})`,
              textShadow: k.c
                ? `0 0 34px ${color}88, 0 4px 18px rgba(0,0,0,.6)`
                : '0 4px 18px rgba(0,0,0,.7)',
            }}
          >
            {k.t}
          </span>
        );
      })}
    </div>
  );
};

// ---------- Chuyển cảnh: chồng mờ + trượt + blur ----------
const SceneWrap: React.FC<{
  range: readonly [number, number];
  children: React.ReactNode;
  style?: React.CSSProperties;
}> = ({ range, children, style }) => {
  const frame = useCurrentFrame();
  const a = range[0] * FPS;
  const b = range[1] * FPS;
  const X = 9;
  if (frame < a - X - 1 || frame > b + X + 1) return null;
  const ease = Easing.inOut(Easing.cubic);
  const inP = interpolate(frame, [a - X, a + X], [0, 1], {
    easing: ease,
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const outP = interpolate(frame, [b - X, b + X], [0, 1], {
    easing: ease,
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const first = range[0] === 0;
  const opacity = (first ? 1 : inP) * (1 - outP);
  const ty = (first ? 0 : (1 - inP) * 46) - outP * 34;
  const blur = (first ? 0 : (1 - inP) * 14) + outP * 12;
  const sc = (first ? 1 : 0.97 + 0.03 * inP) + outP * 0.02;
  return (
    <AbsoluteFill
      style={{
        opacity,
        transform: `translateY(${ty}px) scale(${sc})`,
        filter: blur > 0.1 ? `blur(${blur}px)` : undefined,
        alignItems: 'center',
        ...style,
      }}
    >
      {children}
    </AbsoluteFill>
  );
};

const Chip: React.FC<{ label: string; sub: string; at: number }> = ({ label, sub, at }) => {
  const frame = useCurrentFrame();
  const s = spring({
    frame: Math.max(frame - at * FPS, 0),
    fps: FPS,
    config: { damping: 15, stiffness: 120 },
  });
  return (
    <div
      style={{
        opacity: s,
        transform: `translateY(${(1 - s) * 24}px)`,
        textAlign: 'center',
        fontFamily,
      }}
    >
      <div
        style={{
          display: 'inline-block',
          background: YELLOW,
          color: '#0a0a0f',
          fontWeight: 900,
          fontSize: 34,
          letterSpacing: 3,
          padding: '8px 26px',
          borderRadius: 999,
        }}
      >
        {label}
      </div>
      <div style={{ marginTop: 16, color: MUTED, fontWeight: 800, fontSize: 36 }}>{sub}</div>
    </div>
  );
};

const CtaButton: React.FC<{ label: string; at: number }> = ({ label, at }) => {
  const frame = useCurrentFrame();
  const s = spring({
    frame: Math.max(frame - at * FPS, 0),
    fps: FPS,
    config: { damping: 11, stiffness: 140 },
  });
  const beat = 1 + 0.04 * Math.sin((frame / FPS) * Math.PI * 2 * (BPM / 60));
  return (
    <div
      style={{
        marginTop: 40,
        opacity: s,
        transform: `scale(${s * beat})`,
        background: RED,
        color: '#fff',
        fontFamily,
        fontWeight: 900,
        fontSize: 48,
        letterSpacing: 4,
        padding: '16px 64px',
        borderRadius: 999,
        boxShadow: '0 0 60px rgba(255,59,59,.55)',
      }}
    >
      {label}
    </div>
  );
};

const TopProgress: React.FC<{ frame: number }> = ({ frame }) => {
  const total = TOTAL_SECONDS * FPS;
  const marks = SCENES.slice(1).map((s) => s.range[0]);
  return (
    <div
      style={{
        position: 'absolute',
        top: 0,
        left: 0,
        width: '100%',
        height: 14,
        background: 'rgba(255,255,255,.14)',
        zIndex: 10,
      }}
    >
      <div
        style={{
          width: `${(frame / total) * 100}%`,
          height: '100%',
          background: `linear-gradient(90deg, ${YELLOW}, ${RED})`,
          boxShadow: `0 0 24px ${RED}aa`,
        }}
      />
      {marks.map((m) => (
        <div
          key={m}
          style={{
            position: 'absolute',
            top: 0,
            left: `${(m / TOTAL_SECONDS) * 100}%`,
            width: 4,
            height: '100%',
            background: '#05060a',
          }}
        />
      ))}
    </div>
  );
};

const SceneBody: React.FC<{ scene: SceneCfg }> = ({ scene }) => (
  <SceneWrap
    range={scene.range}
    style={
      scene.layout === 'hook'
        ? { justifyContent: 'flex-end', paddingBottom: 330 }
        : { top: scene.top ?? 1090 }
    }
  >
    {scene.chip && <Chip {...scene.chip} />}
    {scene.blocks.map((b, i) => (
      <React.Fragment key={i}>
        {(b.gapBefore ?? 0) > 0 && <div style={{ height: b.gapBefore }} />}
        <Tokens block={b} />
      </React.Fragment>
    ))}
    {scene.button && <CtaButton {...scene.button} />}
  </SceneWrap>
);

// ---------- Composition chính ----------
export const MainComposition: React.FC = () => {
  const frame = useCurrentFrame();
  const t = frame / FPS;

  // Ảnh: toàn màn hình (hook) -> thẻ nhỏ phía trên
  const p = interpolate(frame, [78, 105], [0, 1], {
    easing: Easing.inOut(Easing.cubic),
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const left = interpolate(p, [0, 1], [0, 90]);
  const top = interpolate(p, [0, 1], [0, 120]);
  const w = interpolate(p, [0, 1], [1080, 900]);
  const h = interpolate(p, [0, 1], [1920, 900]);
  const radius = interpolate(p, [0, 1], [0, 52]);
  const dim = interpolate(p, [0, 1], [0.72, 0.18]);

  // Nhịp theo BPM
  const inSong = t >= SONG_START && t <= SONG_START + SONG_SECONDS;
  const phase = ((((t - SONG_START) / BEAT) % 1) + 1) % 1;
  const pulse = inSong ? Math.exp(-phase * 5) : 0;
  const kenBurns = interpolate(frame, [0, TOTAL_SECONDS * FPS], [1.04, 1.16]);

  return (
    <AbsoluteFill
      style={{
        background: 'radial-gradient(circle at 50% 8%, #1b2140 0%, #0a0c16 45%, #05060a 100%)',
        fontFamily,
      }}
    >
      <div
        style={{
          position: 'absolute',
          left,
          top,
          width: w,
          height: h,
          borderRadius: radius,
          overflow: 'hidden',
          transform: `scale(${1 + pulse * 0.018 * p})`,
          boxShadow: `0 30px 90px rgba(0,0,0,.65), 0 0 ${40 + pulse * 60}px rgba(255,212,0,${
            0.08 + pulse * 0.22
          })`,
        }}
      >
        <Img
          src={staticFile(ASSETS.portrait)}
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            objectPosition: 'center 28%',
            transform: `scale(${kenBurns})`,
          }}
        />
        <AbsoluteFill style={{ background: `rgba(5,6,10,${dim})` }} />
        <AbsoluteFill
          style={{
            background: 'linear-gradient(180deg, rgba(5,6,10,0) 55%, rgba(5,6,10,.85) 100%)',
            opacity: p,
          }}
        />
      </div>

      <div
        style={{
          position: 'absolute',
          top: 62,
          width: '100%',
          textAlign: 'center',
          color: WHITE,
          opacity: p,
          fontWeight: 900,
          fontSize: 34,
          letterSpacing: 8,
        }}
      >
        {TITLE[0]}
        <span style={{ color: YELLOW }}>{TITLE[1]}</span>
      </div>

      {SCENES.map((s, i) => (
        <SceneBody key={i} scene={s} />
      ))}

      <TopProgress frame={frame} />

      {VOICES.map((v) => (
        <Sequence key={v.file} from={Math.round(v.at * FPS)}>
          <Audio src={staticFile(v.file)} volume={1} />
        </Sequence>
      ))}
      <Sequence from={SONG_START * FPS}>
        <Audio
          src={staticFile(ASSETS.song)}
          volume={(f) =>
            interpolate(f, [0, 8, SONG_SECONDS * FPS - 50, SONG_SECONDS * FPS], [0, 1, 1, 0], {
              extrapolateLeft: 'clamp',
              extrapolateRight: 'clamp',
            })
          }
        />
      </Sequence>
    </AbsoluteFill>
  );
};
