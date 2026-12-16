import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Link, MemoryRouter, Route, Routes } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { HelpPopover } from '../../components/ui/overlay/help-popover';
import { Card } from '../../components/ui/surfaces/layout-primitives';

describe('HelpPopover', () => {
  it('membuka panel dengan aria-expanded lalu menutup lewat Esc dan klik di luar', async () => {
    const user = userEvent.setup();
    render(
      <div>
        <HelpPopover label="Tarif sesi">
          <p>Tarif dihitung per sesi sesuai kelas anak.</p>
        </HelpPopover>
        <button type="button">Area luar</button>
      </div>,
    );

    const trigger = screen.getByRole('button', { name: 'Bantuan: Tarif sesi' });
    expect(trigger).toHaveAttribute('type', 'button');
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(trigger).not.toHaveAttribute('aria-haspopup');

    await user.click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    expect(await screen.findByText('Tarif dihitung per sesi sesuai kelas anak.')).toBeInTheDocument();

    await user.keyboard('{Escape}');
    await waitFor(() => expect(trigger).toHaveAttribute('aria-expanded', 'false'));
    await waitFor(() => expect(screen.queryByText('Tarif dihitung per sesi sesuai kelas anak.')).not.toBeInTheDocument());

    await user.click(trigger);
    expect(await screen.findByText('Tarif dihitung per sesi sesuai kelas anak.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Area luar' }));
    await waitFor(() => expect(trigger).toHaveAttribute('aria-expanded', 'false'));
  });

  it('tidak men-submit form saat berada di dalam <form>', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn((event: { preventDefault: () => void }) => event.preventDefault());
    render(
      <form onSubmit={onSubmit}>
        <HelpPopover label="Panduan form">
          <p>Penjelasan pengisian.</p>
        </HelpPopover>
        <button type="submit">Kirim</button>
      </form>,
    );

    const trigger = screen.getByRole('button', { name: 'Bantuan: Panduan form' });
    expect(trigger).toHaveAttribute('type', 'button');
    await user.click(trigger);
    expect(await screen.findByText('Penjelasan pengisian.')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('tidak memicu navigasi stretched-link ketika tombol bantuan diklik', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <Routes>
          <Route
            path="/dashboard"
            element={
              <div className="relative">
                <Link to="/honor" className="after:absolute after:inset-0">
                  Pendapatan bersih
                </Link>
                <HelpPopover label="Pendapatan bersih" className="relative z-10">
                  <p>Estimasi honor bersih dari sesi valid.</p>
                </HelpPopover>
              </div>
            }
          />
          <Route path="/honor" element={<h1>Halaman Honor</h1>} />
        </Routes>
      </MemoryRouter>,
    );

    await user.click(screen.getByRole('button', { name: 'Bantuan: Pendapatan bersih' }));
    expect(await screen.findByText('Estimasi honor bersih dari sesi valid.')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Halaman Honor' })).not.toBeInTheDocument();
  });

  it('Card dengan slot help menjaga nama aksesibel heading tetap murni', async () => {
    const user = userEvent.setup();
    render(
      <Card
        title="Data akun"
        help={
          <HelpPopover label="Data akun">
            <p>Dikelola oleh Admin.</p>
          </HelpPopover>
        }
      >
        <p>Isi kartu</p>
      </Card>,
    );

    const heading = screen.getByRole('heading', { name: 'Data akun', level: 2 });
    expect(heading).toHaveTextContent('Data akun');
    await user.click(screen.getByRole('button', { name: 'Bantuan: Data akun' }));
    expect(await screen.findByText('Dikelola oleh Admin.')).toBeInTheDocument();
  });
});
