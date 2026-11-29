import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { MotionConfig } from 'motion/react';
import { ConfirmDialog } from '../../components/ui/overlay/dialog';
import { DockedSidePanel } from '../../components/ui/overlay/side-panel';

describe('DockedSidePanel guards', () => {
  it('does not call onClose when Escape event was already defaultPrevented by inner Combobox', () => {
    const onClose = vi.fn();
    render(
      <MotionConfig reducedMotion="always">
        <DockedSidePanel title="Revisi sesi" closeLabel="Tutup" onClose={onClose}>
          <input aria-label="Cari murid" />
        </DockedSidePanel>
      </MotionConfig>,
    );

    const prevented = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    prevented.preventDefault();
    document.dispatchEvent(prevented);
    expect(onClose).not.toHaveBeenCalled();

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('blocks close button and Escape when closeDisabled is true', () => {
    const onClose = vi.fn();
    render(
      <MotionConfig reducedMotion="always">
        <DockedSidePanel title="Revisi sesi" closeLabel="Tutup" closeDisabled onClose={onClose}>
          <p>Mengirim…</p>
        </DockedSidePanel>
      </MotionConfig>,
    );

    expect(screen.getByRole('button', { name: 'Tutup' })).toBeDisabled();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).not.toHaveBeenCalled();
  });
});

describe('ConfirmDialog cancelLabel', () => {
  it('renders custom cancelLabel when provided', () => {
    render(
      <ConfirmDialog
        open
        onClose={vi.fn()}
        onConfirm={vi.fn()}
        title="Buang perubahan revisi?"
        description="Perubahan yang belum dikirim akan hilang."
        cancelLabel="Lanjutkan edit"
        confirmLabel="Buang perubahan"
        tone="danger"
      />,
    );

    expect(screen.getByRole('button', { name: 'Lanjutkan edit' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Buang perubahan' })).toBeInTheDocument();
  });
});
