import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { ComposerComponent, type ComposerSubmit } from './composer.component';

describe('ComposerComponent', () => {
  let fixture: ComponentFixture<ComposerComponent>;
  let element: HTMLElement;
  let submitted: ComposerSubmit[];

  beforeEach(async () => {
    fixture = TestBed.createComponent(ComposerComponent);
    submitted = [];
    fixture.componentInstance.submitted.subscribe((value) => submitted.push(value));
    element = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
  });

  function selectFile(file: File): void {
    const input = element.querySelector<HTMLInputElement>('input[type=file]');
    if (!input) throw new Error('file input not found');
    // jsdom has no DataTransfer, so attach a minimal FileList.
    const files = { 0: file, length: 1, item: (index: number) => (index === 0 ? file : null) };
    Object.defineProperty(input, 'files', { value: files, configurable: true });
    input.dispatchEvent(new Event('change'));
  }

  function typeQuestion(text: string): HTMLTextAreaElement {
    const textarea = element.querySelector<HTMLTextAreaElement>('textarea');
    if (!textarea) throw new Error('textarea not found');
    textarea.value = text;
    textarea.dispatchEvent(new Event('input'));
    return textarea;
  }

  function sendButton(): HTMLButtonElement {
    const button = element.querySelector<HTMLButtonElement>('button[type=submit]');
    if (!button) throw new Error('send button not found');
    return button;
  }

  const pdf = new File(['%PDF-1.4'], 'report.pdf', { type: 'application/pdf' });

  it('keeps send disabled until there is a PDF and a question', async () => {
    expect(sendButton().disabled).toBe(true);

    selectFile(pdf);
    await fixture.whenStable();
    expect(sendButton().disabled).toBe(true);

    typeQuestion('What is it about?');
    await fixture.whenStable();
    expect(sendButton().disabled).toBe(false);
  });

  it('shows the attached PDF as a chip', async () => {
    selectFile(pdf);
    await fixture.whenStable();

    expect(element.querySelector('.chip__name')?.textContent).toContain('report.pdf');
  });

  it('rejects files that are not PDFs', async () => {
    selectFile(new File(['hello'], 'notes.txt', { type: 'text/plain' }));
    await fixture.whenStable();

    expect(element.querySelector('.chip')).toBeNull();
    expect(element.querySelector('[role=alert]')?.textContent).toContain('Only PDF files');
  });

  it('rejects PDFs over the size limit', async () => {
    const big = new File(['x'], 'big.pdf', { type: 'application/pdf' });
    Object.defineProperty(big, 'size', { value: 20 * 1024 * 1024 + 1 });
    selectFile(big);
    await fixture.whenStable();

    expect(element.querySelector('.chip')).toBeNull();
    expect(element.querySelector('[role=alert]')?.textContent).toContain('20 MB limit');
  });

  it('sends on Enter and adds a line on Shift+Enter', async () => {
    selectFile(pdf);
    const textarea = typeQuestion('  What is it about?  ');
    await fixture.whenStable();

    const shiftEnter = new KeyboardEvent('keydown', {
      key: 'Enter',
      shiftKey: true,
      cancelable: true,
    });
    textarea.dispatchEvent(shiftEnter);
    expect(submitted).toHaveLength(0);
    expect(shiftEnter.defaultPrevented).toBe(false);

    textarea.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', cancelable: true }));
    expect(submitted).toEqual([{ file: pdf, question: 'What is it about?' }]);
  });

  it('shows an error passed in by the page', async () => {
    fixture.componentRef.setInput('error', 'The file is larger than the 20 MB limit');
    await fixture.whenStable();

    expect(element.querySelector('[role=alert]')?.textContent).toContain('20 MB limit');
  });

  it('is read-only when disabled', async () => {
    fixture.componentRef.setInput('enabled', false);
    await fixture.whenStable();

    expect(element.querySelector<HTMLButtonElement>('[aria-label="Attach a PDF"]')?.disabled).toBe(
      true,
    );
    expect(element.querySelector('textarea')?.readOnly).toBe(true);
  });
});

describe('ComposerComponent without attachments', () => {
  it('sends a question alone and clears the input', async () => {
    const fixture = TestBed.createComponent(ComposerComponent);
    fixture.componentRef.setInput('attachments', false);
    const asked: string[] = [];
    fixture.componentInstance.asked.subscribe((question) => asked.push(question));
    const element = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();

    expect(element.querySelector('[aria-label="Attach a PDF"]')).toBeNull();
    const textarea = element.querySelector<HTMLTextAreaElement>('textarea');
    if (!textarea) throw new Error('textarea not found');
    textarea.value = '  Is there a warranty?  ';
    textarea.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    element.querySelector<HTMLButtonElement>('button[type=submit]')?.click();
    await fixture.whenStable();

    expect(asked).toEqual(['Is there a warranty?']);
    expect(textarea.value).toBe('');
  });
});
