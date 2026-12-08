import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { LauncherShell } from './LauncherShell';
import { MarkdownView } from './MarkdownView';
import { AuthProvider } from '../auth/AuthContext';
import { LauncherProvider } from '../launcher/LauncherContext';
import { PlatformProvider } from '../platform/context';
import type { PlatformCapabilities } from '../platform/types';
import { WebPlatformBridge } from '../platform/web-bridge';
import { RouterProvider } from '../router/Router';

class AndroidTestBridge extends WebPlatformBridge {
  override getCapabilities(): PlatformCapabilities {
    return {
      platform: 'android',
      isNative: true,
      canLaunchGame: true,
      canManageProfiles: true,
      canImportPackDirectly: true,
      canVerifySha256Locally: true,
      storageBackend: 'sqlite',
      runtimeLabel: 'Veinry Android',
    };
  }
}

describe('MarkdownView & Mobile Launcher Safe-Area', () => {
  it('renders GFM tables, details/summary with HTML formatting, citations, unboxed images, and larger code blocks', () => {
    const md = [
      '# Release Notes',
      '',
      'Uses the Bedrock Script API[^1] with <cite>Veinry Docs</cite> and <strong>inline HTML</strong>.',
      '',
      '![Hero Banner](https://cdn.veinry.com/brand/social/avatar-512x512.png)',
      '',
      '| Feature | Alignment | Status |',
      '| :--- | :---: | ---: |',
      '| Table Support | Center | **Ready** |',
      '| ~~Legacy~~ | `code` | <kbd>Ctrl</kbd> |',
      '',
      '<details>',
      '<summary><strong>Advanced</strong> <code>config.json</code> Setup</summary>',
      '',
      '> [!TIP]',
      '> Use `vein dev` for hot reload.',
      '',
      '> Bedrock scripting keeps packs modular.',
      '> — Veinry Engineering',
      '',
      '- [x] Compiled pack',
      '- [ ] Optional shader',
      '',
      '```json',
      '{',
      '  "format_version": 2',
      '}',
      '```',
      '',
      '</details>',
      '',
      '[^1]: Official documentation at https://learn.microsoft.com/minecraft/creator/',
    ].join('\n');

    const { container } = render(<MarkdownView content={md} />);

    // Table with alignment
    const table = screen.getByRole('table');
    expect(table).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Feature' })).toHaveClass('text-left');
    expect(screen.getByRole('columnheader', { name: 'Alignment' })).toHaveClass('text-center');
    expect(screen.getByRole('columnheader', { name: 'Status' })).toHaveClass('text-right');
    expect(screen.getByText('Ready').tagName).toBe('STRONG');
    expect(screen.getByText('Legacy').tagName).toBe('DEL');
    expect(screen.getByText('Ctrl').tagName).toBe('KBD');

    // Details / summary with inline HTML <strong> and <code>
    const details = container.querySelector('details');
    expect(details).not.toBeNull();
    const summary = details!.querySelector('summary')!;
    expect(summary.querySelector('strong')).toHaveTextContent('Advanced');
    expect(summary.querySelector('code')).toHaveTextContent('config.json');
    expect(screen.getByText('inline HTML').tagName).toBe('STRONG');

    // Citations ([^1] footnote + <cite> + blockquote attribution)
    expect(screen.getByText('Veinry Docs').tagName).toBe('CITE');
    expect(screen.getByRole('link', { name: '[1]' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Citations' })).toHaveTextContent(
      'Official documentation at',
    );
    expect(screen.getByText('Veinry Engineering').tagName).toBe('CITE');

    // Unboxed image (no .mc-slot or border box around img)
    const img = screen.getByAltText('Hero Banner');
    expect(img).toBeInTheDocument();
    expect(img.closest('.mc-slot')).toBeNull();
    expect(img.className).not.toContain('border-2');

    // Callout & task list
    expect(screen.getByText('Tip')).toBeInTheDocument();
    expect(screen.getByText('Compiled pack')).toBeInTheDocument();
    expect(screen.getByText('Optional shader')).toBeInTheDocument();

    // Enhanced code block header, larger text-sm body, & copy button
    expect(screen.getByText('JSON')).toBeInTheDocument();
    const pre = container.querySelector('pre');
    expect(pre).toHaveClass('text-sm');
    const copyBtn = screen.getByRole('button', { name: 'Copy code block' });
    fireEvent.click(copyBtn);
    expect(screen.getByText('Copied')).toBeInTheDocument();
  });

  it('applies top and bottom safe-area spacing classes on mobile LauncherShell', () => {
    const { container } = render(
      <PlatformProvider bridge={new AndroidTestBridge()}>
        <RouterProvider initialPath="/">
          <AuthProvider>
            <LauncherProvider>
              <LauncherShell>
                <div>Mobile Launcher Content</div>
              </LauncherShell>
            </LauncherProvider>
          </AuthProvider>
        </RouterProvider>
      </PlatformProvider>,
    );

    expect(container.querySelector('.launcher-mobile-top-gap')).not.toBeNull();
    expect(container.querySelector('.launcher-mobile-main-pad')).not.toBeNull();
    const mobileNav = screen.getByRole('navigation', { name: 'Mobile Navigation' });
    expect(mobileNav).toHaveClass('launcher-mobile-bottom-nav');
  });
});
