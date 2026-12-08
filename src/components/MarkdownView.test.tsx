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
  it('renders GFM tables, details/summary blocks, code blocks with copy, callouts, task lists, and inline styles', () => {
    const md = [
      '# Release Notes',
      '',
      '| Feature | Alignment | Status |',
      '| :--- | :---: | ---: |',
      '| Table Support | Center | **Ready** |',
      '| ~~Legacy~~ | `code` | <kbd>Ctrl</kbd> |',
      '',
      '<details>',
      '<summary>Advanced Configuration</summary>',
      '',
      '> [!TIP]',
      '> Use `vein dev` for hot reload.',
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

    // Details / summary
    const details = container.querySelector('details');
    expect(details).not.toBeNull();
    expect(screen.getByText('Advanced Configuration')).toBeInTheDocument();

    // Callout & task list
    expect(screen.getByText('Tip')).toBeInTheDocument();
    expect(screen.getByText('Compiled pack')).toBeInTheDocument();
    expect(screen.getByText('Optional shader')).toBeInTheDocument();

    // Enhanced code block header & copy button
    expect(screen.getByText('JSON')).toBeInTheDocument();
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
