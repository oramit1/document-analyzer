import { TestBed } from '@angular/core/testing';
import type { ChatDetail, ChatSummary } from '@app/shared';
import { ErrorCode } from '@app/shared';
import { HttpErrorResponse } from '@angular/common/http';
import { of, throwError } from 'rxjs';
import { ApiService } from '../shared/api.service';
import { UploadService } from '../shared/upload.service';
import { UploadFlowService } from './upload-flow.service';

const CHAT: ChatSummary = { id: 'c1', title: 'New chat', createdAt: '', updatedAt: '' };

function setup(createUploadUrlError?: HttpErrorResponse, failingUploads = 0) {
  let uploadFailuresLeft = failingUploads;
  const api = {
    createChat: vi.fn(() => of(CHAT)),
    createUploadUrl: vi.fn(() =>
      createUploadUrlError
        ? throwError(() => createUploadUrlError)
        : of({ fileId: 'f1', uploadUrl: 'http://s3/put' }),
    ),
    confirmUpload: vi.fn(() => of({ ...CHAT, file: null } as ChatDetail)),
  };
  const uploads = {
    putPdf: vi.fn(() => {
      if (uploadFailuresLeft === 0) return of(40, 100);
      uploadFailuresLeft -= 1;
      return throwError(() => new HttpErrorResponse({ status: 0 }));
    }),
  };
  TestBed.configureTestingModule({
    providers: [
      UploadFlowService,
      { provide: ApiService, useValue: api },
      { provide: UploadService, useValue: uploads },
    ],
  });
  return { flow: TestBed.inject(UploadFlowService), api, uploads };
}

describe('UploadFlowService', () => {
  const pdf = new File(['%PDF-1.4'], 'report.pdf', { type: 'application/pdf' });

  it('creates the chat, uploads the PDF, confirms with the question and returns the chat id', async () => {
    const { flow, api, uploads } = setup();

    const chatId = await flow.send(pdf, 'What is it about?');

    expect(chatId).toBe('c1');
    expect(api.createUploadUrl).toHaveBeenCalledWith('c1', {
      originalName: 'report.pdf',
      sizeBytes: pdf.size,
      contentType: 'application/pdf',
    });
    expect(uploads.putPdf).toHaveBeenCalledWith('http://s3/put', pdf);
    expect(api.confirmUpload).toHaveBeenCalledWith('c1', {
      fileId: 'f1',
      question: 'What is it about?',
    });
    expect(flow.progress()).toBe(100);
    expect(flow.busy()).toBe(false);
  });

  it('stops and exposes the API error message when a step fails', async () => {
    const { flow, api, uploads } = setup(
      new HttpErrorResponse({
        status: 400,
        error: { code: ErrorCode.FileTooLarge, message: 'The file is larger than the 20 MB limit' },
      }),
    );

    const chatId = await flow.send(pdf, 'Question');

    expect(chatId).toBeNull();
    expect(flow.error()).toBe('The file is larger than the 20 MB limit');
    expect(uploads.putPdf).not.toHaveBeenCalled();
    expect(api.confirmUpload).not.toHaveBeenCalled();
  });

  it('reuses the chat of a failed attempt instead of creating another one', async () => {
    const { flow, api } = setup(undefined, 1);

    expect(await flow.send(pdf, 'Question')).toBeNull();
    expect(flow.error()).toContain('Cannot reach the server');

    expect(await flow.send(pdf, 'Question')).toBe('c1');
    expect(api.createChat).toHaveBeenCalledTimes(1);
    expect(api.createUploadUrl).toHaveBeenCalledTimes(2);
  });
});
