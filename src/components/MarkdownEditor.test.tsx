import { useState } from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { MarkdownEditor } from './MarkdownEditor';

function ControlledEditor({ initial = '' }: { initial?: string }) {
  const [val, setVal] = useState(initial);
  return (
    <MarkdownEditor
      id="md-test"
      label="Description"
      value={val}
      onChange={setVal}
    />
  );
}

describe('MarkdownEditor Toolbar', () => {
  it('inserts headings, callouts, code blocks with language, interactive table dimensions, citations, details, and supports undo & shortcuts', () => {
    render(<ControlledEditor />);
    const textarea = screen.getByLabelText('Description') as HTMLTextAreaElement;

    // Heading dropdown -> Heading 1
    fireEvent.click(screen.getByRole('button', { name: 'Heading' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Heading 1' }));
    expect(textarea.value).toBe('# Heading 1');

    // Keyboard shortcut Ctrl+B on selected text
    fireEvent.change(textarea, { target: { value: 'hello world' } });
    textarea.setSelectionRange(0, 5);
    fireEvent.keyDown(textarea, { key: 'b', ctrlKey: true });
    expect(textarea.value).toBe('**hello** world');

    // Undo button restores pre-shortcut value
    fireEvent.click(screen.getByRole('button', { name: 'Undo formatting' }));
    expect(textarea.value).toBe('hello world');

    // Citation inserts numbered [^1] + definition
    textarea.setSelectionRange(11, 11);
    fireEvent.click(screen.getByRole('button', { name: 'Citation' }));
    expect(textarea.value).toContain('[^1]');
    expect(textarea.value).toContain('[^1]: Citation source');

    // Code block dropdown -> mcfunction
    fireEvent.click(screen.getByRole('button', { name: 'Code block' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'mcfunction' }));
    expect(textarea.value).toContain('```mcfunction');

    // Callout dropdown -> Warning
    fireEvent.click(screen.getByRole('button', { name: 'Callout' }));
    fireEvent.click(screen.getByRole('menuitem', { name: /Warning/i }));
    expect(textarea.value).toContain('> [!WARNING]');

    // Table grid picker -> 4 by 2 table
    fireEvent.click(screen.getByRole('button', { name: 'Table' }));
    const dialog = screen.getByRole('dialog', { name: 'Table dimensions' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Insert 4 by 2 table' }));
    expect(textarea.value).toContain('| Column 1 | Column 2 | Column 3 | Column 4 |');
    expect(textarea.value).toContain('| Cell 2-1 | Cell 2-2 | Cell 2-3 | Cell 2-4 |');

    // Details accordion & Preview tab
    fireEvent.click(screen.getByRole('button', { name: 'Details' }));
    expect(textarea.value).toContain('<details>');
    expect(textarea.value).toContain('<summary><strong>More details</strong></summary>');

    fireEvent.click(screen.getByRole('button', { name: 'Preview' }));
    expect(screen.getByRole('table')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Citations' })).toBeInTheDocument();
  });
});
