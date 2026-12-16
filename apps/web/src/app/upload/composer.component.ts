import {
  ChangeDetectionStrategy,
  Component,
  type ElementRef,
  computed,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { PDF_CONTENT_TYPE } from '@app/shared';
import { formatBytes } from '../shared/format-bytes';
import { IconComponent } from '../shared/icon.component';
import { BYTES_PER_MB, MAX_UPLOAD_SIZE_MB } from './upload-limits';

export interface ComposerSubmit {
  file: File;
  question: string;
}

const MAX_TEXTAREA_HEIGHT_PX = 200;
const NOT_PDF_MESSAGE = 'Only PDF files are supported.';
const TOO_LARGE_MESSAGE = `The file is larger than the ${MAX_UPLOAD_SIZE_MB} MB limit`;

@Component({
  selector: 'app-composer',
  imports: [ReactiveFormsModule, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './composer.component.html',
  styleUrl: './composer.component.css',
})
export class ComposerComponent {
  /** When false the composer is read-only (e.g. a chat that already has its file). */
  readonly enabled = input(true);
  readonly busy = input(false);
  readonly progress = input<number | null>(null);
  readonly error = input<string | null>(null);
  readonly placeholder = input('Ask a question about your PDF');
  /** False in a chat that already has its file: the composer then sends questions only. */
  readonly attachments = input(true);

  /** A PDF + question (attachments on). */
  readonly submitted = output<ComposerSubmit>();
  /** A question alone (attachments off). */
  readonly asked = output<string>();
  readonly changed = output<void>();

  protected readonly form = new FormGroup({
    question: new FormControl('', { nonNullable: true }),
  });
  protected readonly file = signal<File | null>(null);
  protected readonly localError = signal<string | null>(null);
  protected readonly shownError = computed(() => this.localError() ?? this.error());
  protected readonly formatBytes = formatBytes;

  private readonly question = toSignal(this.form.controls.question.valueChanges, {
    initialValue: '',
  });
  protected readonly canSend = computed(
    () =>
      this.enabled() &&
      !this.busy() &&
      (!this.attachments() || this.file() !== null) &&
      this.question().trim() !== '',
  );

  private readonly textarea = viewChild<ElementRef<HTMLTextAreaElement>>('textarea');
  private readonly fileInput = viewChild<ElementRef<HTMLInputElement>>('fileInput');

  protected openFilePicker(): void {
    this.fileInput()?.nativeElement.click();
  }

  protected onFileSelected(event: Event): void {
    const inputElement = event.target as HTMLInputElement;
    const selected = inputElement.files?.item(0) ?? null;
    // Reset so picking the same file again still fires `change`.
    inputElement.value = '';
    if (!selected) return;
    this.changed.emit();
    const problem = validateFile(selected);
    if (problem) {
      this.file.set(null);
      this.localError.set(problem);
      return;
    }
    this.localError.set(null);
    this.file.set(selected);
  }

  protected removeFile(): void {
    this.file.set(null);
    this.changed.emit();
  }

  protected onKeydown(event: KeyboardEvent): void {
    if (event.key !== 'Enter' || event.shiftKey || event.isComposing) return;
    event.preventDefault();
    this.send();
  }

  protected autoGrow(): void {
    const element = this.textarea()?.nativeElement;
    if (!element) return;
    element.style.height = 'auto';
    element.style.height = `${Math.min(element.scrollHeight, MAX_TEXTAREA_HEIGHT_PX)}px`;
  }

  protected send(): void {
    if (!this.canSend()) return;
    const question = this.question().trim();
    if (!this.attachments()) {
      this.asked.emit(question);
      this.form.reset();
      this.autoGrow();
      return;
    }
    const file = this.file();
    if (file) this.submitted.emit({ file, question });
  }
}

const PDF_EXTENSION = '.pdf';

function validateFile(file: File): string | null {
  if (!isPdf(file)) return NOT_PDF_MESSAGE;
  if (file.size > MAX_UPLOAD_SIZE_MB * BYTES_PER_MB) return TOO_LARGE_MESSAGE;
  return null;
}

// Some systems report no MIME type for PDFs, so fall back to the extension.
function isPdf(file: File): boolean {
  if (file.type) return file.type === PDF_CONTENT_TYPE;
  return file.name.toLowerCase().endsWith(PDF_EXTENSION);
}
