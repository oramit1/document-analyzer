import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { FileStatus, type FileSummary } from '@app/shared';
import { formatBytes } from '../shared/format-bytes';
import { IconComponent } from '../shared/icon.component';

const STATUS_LABELS: Record<FileStatus, string> = {
  [FileStatus.Uploading]: 'Uploading',
  [FileStatus.Processing]: 'Processing',
  [FileStatus.Ready]: 'Ready',
  [FileStatus.Failed]: 'Failed',
};

@Component({
  selector: 'app-file-card',
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <article class="file-card">
      <span class="file-card__icon"><app-icon name="pdf" [size]="22" /></span>
      <div class="file-card__text">
        <span class="file-card__name" [title]="file().originalName">{{ file().originalName }}</span>
        <span class="file-card__meta">PDF · {{ size() }}</span>
      </div>
      <span class="badge" [attr.data-status]="file().status">{{ statusLabel() }}</span>
    </article>
    @if (file().error; as error) {
      <p class="file-card__error" role="alert">{{ error }}</p>
    }
  `,
  styles: `
    .file-card {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 12px 14px;
      border: 1px solid var(--border);
      border-radius: 16px;
      background: var(--surface);
    }

    .file-card__icon {
      display: inline-flex;
      padding: 9px;
      color: #fff;
      background: var(--pdf);
      border-radius: 10px;
    }

    .file-card__text {
      display: flex;
      flex: 1;
      flex-direction: column;
      min-width: 0;
    }

    .file-card__name {
      overflow: hidden;
      font-weight: 600;
      white-space: nowrap;
      text-overflow: ellipsis;
    }

    .file-card__meta {
      font-size: 13px;
      color: var(--text-muted);
    }

    .badge {
      flex-shrink: 0;
      padding: 3px 10px;
      font-size: 12px;
      font-weight: 600;
      border-radius: 999px;
      background: var(--surface-muted);
      color: var(--text-muted);
    }

    .badge[data-status='processing'] {
      background: #fff4e0;
      color: #8a5a00;
    }

    .badge[data-status='ready'] {
      background: #e6f4ea;
      color: #1e6b34;
    }

    .badge[data-status='failed'] {
      background: #fdecea;
      color: var(--danger);
    }

    .file-card__error {
      margin: 8px 4px 0;
      font-size: 14px;
      color: var(--danger);
    }
  `,
})
export class FileCardComponent {
  readonly file = input.required<FileSummary>();

  protected readonly statusLabel = computed(() => STATUS_LABELS[this.file().status]);
  protected readonly size = computed(() => formatBytes(this.file().sizeBytes));
}
