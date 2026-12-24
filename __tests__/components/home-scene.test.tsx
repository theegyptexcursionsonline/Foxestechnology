import { existsSync, statSync } from 'fs';
import path from 'path';
import { renderToString } from 'react-dom/server';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import HomeScene from '@/components/home-scene/HomeScene';
import ComingSoonPage from '@/app/coming-soon/page';

describe('home page scene', () => {
  it('is a picture and three plain sentences before any script runs', () => {
    const html = renderToString(<HomeScene paused={false} onPause={() => {}} />);
    expect(html).toContain('/home-scene/still.webp'); expect(html).toContain('alt=""'); expect(html).toContain('width="1440"'); expect(html).not.toContain('<canvas'); expect(html).toContain('Guests book on your own website.');
  });
  it('keeps every step usable where the scene does not run', () => {
    render(<HomeScene paused={false} onPause={() => {}} />);
    expect(screen.getByRole('button', { name: 'Book' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'Run the day' })); expect(screen.getByText('Every trip sits in one place for your team.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Answer' })); expect(screen.getByRole('button', { name: 'Answer' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByRole('button', { name: /pause/i })).not.toBeInTheDocument(); // nothing moves, so nothing to pause
  });
  it('puts the sign-up form before the scene in reading order', () => {
    const { container } = render(<ComingSoonPage />); const form = container.querySelector('form')!, scene = container.querySelector('[data-scene]')!;
    expect(form.compareDocumentPosition(scene) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
  it('stays inside its picture budget', () => {
    for (const [file, limit] of [['still.webp', 70], ['still-phone.webp', 35]] as const) { const p = path.resolve(__dirname, '../../public/home-scene', file); expect(existsSync(p)).toBe(true); expect(statSync(p).size).toBeLessThan(limit * 1024); }
  });
  it('says nothing the product does not do', () => {
    const { container } = render(<HomeScene paused={false} onPause={vi.fn()} />); expect(container.textContent).not.toMatch(/instant|guarantee|%|million|#1|\bAI\b/i);
  });
});
