import { ChangeDetectionStrategy, Component, OnInit, inject, output } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { IconComponent } from '../shared/icon.component';
import { ChatsStore } from './chats.store';

const SKELETON_ROWS = [1, 2, 3, 4, 5];

@Component({
  selector: 'app-sidebar',
  imports: [RouterLink, RouterLinkActive, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './sidebar.component.html',
  styleUrl: './sidebar.component.css',
})
export class SidebarComponent implements OnInit {
  protected readonly store = inject(ChatsStore);
  protected readonly skeletonRows = SKELETON_ROWS;

  /** Emitted when a link is followed, so the mobile drawer can close. */
  readonly navigated = output<void>();
  readonly closeRequested = output<void>();

  ngOnInit(): void {
    void this.store.load();
  }
}
