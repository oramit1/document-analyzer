import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import type {
  AskRequest,
  ChatDetail,
  ChatSummary,
  ConfirmUploadRequest,
  MessageDto,
  UploadUrlRequest,
  UploadUrlResponse,
} from '@app/shared';
import type { Observable } from 'rxjs';

const API_BASE = '/api';

@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);

  createChat(): Observable<ChatSummary> {
    return this.http.post<ChatSummary>(`${API_BASE}/chats`, {});
  }

  listChats(): Observable<ChatSummary[]> {
    return this.http.get<ChatSummary[]>(`${API_BASE}/chats`);
  }

  getChat(chatId: string): Observable<ChatDetail> {
    return this.http.get<ChatDetail>(`${API_BASE}/chats/${chatId}`);
  }

  getMessages(chatId: string): Observable<MessageDto[]> {
    return this.http.get<MessageDto[]>(`${API_BASE}/chats/${chatId}/messages`);
  }

  createUploadUrl(chatId: string, request: UploadUrlRequest): Observable<UploadUrlResponse> {
    return this.http.post<UploadUrlResponse>(
      `${API_BASE}/chats/${chatId}/file/upload-url`,
      request,
    );
  }

  /** 202 + the saved question; the answer arrives over the chat's event stream. */
  ask(chatId: string, request: AskRequest): Observable<MessageDto> {
    return this.http.post<MessageDto>(`${API_BASE}/chats/${chatId}/ask`, request);
  }

  confirmUpload(chatId: string, request: ConfirmUploadRequest): Observable<ChatDetail> {
    return this.http.post<ChatDetail>(`${API_BASE}/chats/${chatId}/file/confirm`, request);
  }
}
