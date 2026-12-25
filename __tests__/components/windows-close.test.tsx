import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import Header from '@/components/Header';
import ExitIntentModal from '@/components/ExitIntentModal';

const escape = () => fireEvent.keyDown(window, { key: 'Escape' });

describe('windows that open over a page', () => {
  it('the phone menu is announced, says whether it is open, and closes with Escape', async () => {
    render(<Header />);
    const button = screen.getByRole('button', { name: 'Toggle menu' });
    expect(button).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(button);
    expect(screen.getByRole('dialog', { name: 'Menu' })).toBeInTheDocument();
    expect(button).toHaveAttribute('aria-expanded', 'true');
    escape();
    expect(button).toHaveAttribute('aria-expanded', 'false');
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Menu' })).toBeNull());
  });

  it('search closes with Escape too', async () => {
    render(<Header />);
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    expect(screen.getByRole('dialog', { name: 'Search' })).toBeInTheDocument();
    escape();
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Search' })).toBeNull());
  });

  it('the "before you go" window can be sent away from the keyboard', () => {
    const onClose = vi.fn();
    render(<ExitIntentModal isOpen onClose={onClose} />);
    expect(screen.getByRole('dialog', { name: 'Before you go' })).toBeInTheDocument();
    escape();
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
