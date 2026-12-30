'use client';

// React / Next.js mount for the glyph3d engine.
// Copy engine/glyph3d.js, engine/shapes.js and engine/land.js next to this file
// (or into lib/glyph3d/) and fix the import path.

import { useEffect, useRef } from 'react';
import { mount } from './glyph3d.js';

type Options = Partial<{
  shape: string;
  formula: string;
  recipe: string; // a shuffled sign set when signs is 'shuffle'
  signs: 'orbit' | 'shuffle' | 'dots' | 'rings' | 'squares' | 'letters' | 'binary';
  letters: string;
  grid: 'hex' | 'square';
  cell: number;
  palette: 'bone' | 'context' | 'ember' | 'chroma' | 'riso' | 'nature' | 'violet' | 'paper' | 'custom';
  colors: string; // 'shadow,light' when palette is 'custom'
  ground: string; // background hex; set it to the page's background
  glow: number;
  spin: number;
  bright: number;
  levels: number;
  variation: number;
  zoom: number;
  hover: boolean;
  intro: boolean;
  seed: number;
}>;

export function GlyphFigure({ className, label, ...options }: Options & { className?: string; label?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const fig = useRef<ReturnType<typeof mount> | null>(null);
  const key = JSON.stringify(options);

  useEffect(() => {
    if (!canvas.current) return;
    try {
      fig.current = mount(canvas.current, options);
    } catch {
      fig.current = null; // no WebGL2: the canvas stays empty, the page still works
    }
    return () => fig.current?.destroy();
    // mount once; later changes go through set()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    fig.current?.set(options);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return (
    <canvas
      ref={canvas}
      className={className}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      style={{ display: 'block', width: '100%', height: '100%' }}
    />
  );
}
