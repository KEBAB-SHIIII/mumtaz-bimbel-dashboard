import { cleanup, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { Role } from '@mumtaz/contracts';
import { AuthIllustration } from '../../features/auth/auth-illustration';
import { renderApp, useFakeBackend } from '../render';

describe('AuthIllustration per role', () => {
  it('merender ilustrasi WebP dekoratif yang berbeda untuk admin, tutor, dan parent', () => {
    const roles: Role[] = ['admin', 'tutor', 'parent'];
    const srcs: string[] = [];

    for (const role of roles) {
      const { container, unmount } = render(<AuthIllustration role={role} className="w-full" />);
      const img = container.querySelector('img');
      expect(img).not.toBeNull();
      expect(img).toHaveAttribute('alt', '');
      expect(img).toHaveAttribute('aria-hidden', 'true');
      expect(img).toHaveAttribute('width', '960');
      expect(img).toHaveAttribute('height', '880');
      expect(img).toHaveAttribute('fetchpriority', 'high');
      expect(img).not.toHaveAttribute('loading', 'lazy');

      const src = img?.getAttribute('src') ?? '';
      expect(src).toMatch(/\.webp($|\?)/);
      srcs.push(src);
      unmount();
    }

    expect(new Set(srcs).size).toBe(3);
  });

  it('setiap halaman login memakai ilustrasi khusus role, tema warna tetap, dan logo Bimbel Mumtaz tetap di panel', async () => {
    useFakeBackend();

    const cases: Array<{ route: string; heading: string; expectAdminTheme: boolean }> = [
      { route: '/login/admin', heading: 'Selamat Datang, Admin!', expectAdminTheme: true },
      { route: '/login/tutor', heading: 'Selamat Datang, Tutor!', expectAdminTheme: false },
      { route: '/login/orang-tua', heading: 'Selamat Datang, Ayah & Bunda!', expectAdminTheme: false },
    ];

    const panelIllustrationSrcs: string[] = [];

    for (const item of cases) {
      const { container } = renderApp(item.route);
      await screen.findByRole('heading', { name: item.heading });

      const main = container.querySelector('main');
      expect(main).toHaveClass('theme-landing', 'min-h-dvh', 'lg:h-dvh', 'lg:overflow-hidden');
      if (item.expectAdminTheme) {
        expect(main).toHaveClass('theme-landing-admin');
      } else {
        expect(main).not.toHaveClass('theme-landing-admin');
      }

      const aside = container.querySelector('aside');
      expect(aside).not.toBeNull();
      expect(aside).toHaveClass('min-h-0');

      const logo = aside?.querySelector('img[src="/logo-mumtaz.png"]');
      expect(logo).not.toBeNull();

      const illustration = aside?.querySelector('img[aria-hidden="true"]');
      expect(illustration).not.toBeNull();
      expect(illustration).toHaveClass('max-h-full');
      const src = illustration?.getAttribute('src') ?? '';
      expect(src).toMatch(/\.webp($|\?)/);
      panelIllustrationSrcs.push(src);

      cleanup();
    }

    expect(new Set(panelIllustrationSrcs).size).toBe(3);
  });
});
