import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ExpandableText } from '../../features/parent/expandable-text';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('ExpandableText (kartu portal Orang Tua)', () => {
  it('tidak menampilkan tombol lihat selengkapnya jika teks muat tanpa terpotong', () => {
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(48);
    vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(48);

    render(<ExpandableText text="Catatan singkat yang muat dalam 2 baris." lines={3} label="Catatan tutor" />);

    expect(screen.getByText('Catatan singkat yang muat dalam 2 baris.')).toHaveClass('line-clamp-3');
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('menampilkan tautan bergaris bawah saat terpotong, lalu membuka dan meringkas teks penuh secara inline', async () => {
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(60);
    vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(120);

    const user = userEvent.setup();
    const note =
      'Untuk bahasa inggris Delisha sangat baik dalam memahami kosakata, sedangkan bahasa indonesia masih perlu latihan menyusun kalimat.';

    const { container } = render(
      <ExpandableText text={note} lines={3} label="Catatan tutor" toggleClassName="text-ink-blue" />,
    );

    const paragraph = screen.getByText(note);
    expect(paragraph).toHaveClass('line-clamp-3');

    const toggle = screen.getByRole('button', { name: 'Lihat selengkapnya Catatan tutor' });
    expect(toggle).toHaveTextContent('Lihat selengkapnya');
    expect(toggle).toHaveClass('underline', 'text-ink-blue');
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(toggle).toHaveAttribute('aria-controls', paragraph.id);
    expect(container.querySelector('svg')).toBeNull();

    await user.click(toggle);
    expect(paragraph).not.toHaveClass('line-clamp-3');
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(toggle).toHaveTextContent('Tampilkan lebih ringkas');

    await user.click(toggle);
    expect(paragraph).toHaveClass('line-clamp-3');
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(toggle).toHaveTextContent('Lihat selengkapnya');
  });
});
