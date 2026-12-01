import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MotionConfig } from 'motion/react';
import { HeaderSlotContext } from '../../components/layout/header/header-slot';
import { ConfirmDialog } from '../../components/ui/overlay/dialog';
import { DockedSidePanel } from '../../components/ui/overlay/side-panel';

afterEach(() => {
  localStorage.removeItem('mumtaz:side-panel-width');
});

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

describe('DockedSidePanel resize', () => {
  function renderDockedInSlot() {
    const slot = document.createElement('div');
    document.body.appendChild(slot);
    const utils = render(
      <MotionConfig reducedMotion="always">
        <HeaderSlotContext.Provider value={{ title: null, actions: null, rightPanel: slot }}>
          <DockedSidePanel title="Ringkasan tutor sesi ini" closeLabel="Tutup" onClose={vi.fn()}>
            <p>Isi ringkasan</p>
          </DockedSidePanel>
        </HeaderSlotContext.Provider>
      </MotionConfig>,
    );
    return {
      ...utils,
      slot,
      cleanupSlot: () => {
        slot.remove();
      },
    };
  }

  it('supports drag-to-resize, keyboard arrows, expand preset button, and double-click reset', () => {
    Object.defineProperty(window, 'innerWidth', { value: 1440, configurable: true });
    const { cleanupSlot } = renderDockedInSlot();

    try {
      const panel = screen.getByRole('complementary', { name: 'Ringkasan tutor sesi ini' });
      const separator = screen.getByRole('separator', { name: 'Ubah lebar panel' });

      // Seret tepi kiri 120px ke kiri → panel melebar dari default 384px menjadi 504px.
      fireEvent.pointerDown(separator, { button: 0, clientX: 1000 });
      fireEvent.pointerMove(window, { clientX: 880 });
      fireEvent.pointerUp(window);
      expect(panel.style.width).toBe('504px');
      expect(localStorage.getItem('mumtaz:side-panel-width')).toBe('504');

      // Keyboard ArrowLeft memperlebar +24px → 528px.
      fireEvent.keyDown(separator, { key: 'ArrowLeft' });
      expect(panel.style.width).toBe('528px');

      // Klik ganda pada separator mereset ke lebar bawaan.
      fireEvent.doubleClick(separator);
      expect(panel.style.width).toBe('');
      expect(localStorage.getItem('mumtaz:side-panel-width')).toBeNull();

      // Tombol Perlebar panel melompat ke preset lebar (560px) lalu bisa dikembalikan.
      fireEvent.click(screen.getByRole('button', { name: 'Perlebar panel' }));
      expect(panel.style.width).toBe('560px');

      fireEvent.click(screen.getByRole('button', { name: 'Kembalikan lebar panel' }));
      expect(panel.style.width).toBe('');
    } finally {
      cleanupSlot();
    }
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
