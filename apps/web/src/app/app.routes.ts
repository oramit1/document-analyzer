import type { Routes } from '@angular/router';
import { ChatPageComponent } from './chat/chat-page.component';
import { NewChatPageComponent } from './upload/new-chat-page.component';

export const routes: Routes = [
  { path: '', component: NewChatPageComponent, title: 'New chat · Document Analyzer' },
  { path: 'chats/:id', component: ChatPageComponent, title: 'Chat · Document Analyzer' },
  { path: '**', redirectTo: '' },
];
