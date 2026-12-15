import { HttpClient, HttpEventType, HttpHeaders } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { PDF_CONTENT_TYPE } from '@app/shared';
import { filter, map, type Observable } from 'rxjs';

const PERCENT = 100;

@Injectable({ providedIn: 'root' })
export class UploadService {
  private readonly http = inject(HttpClient);

  /** PUTs a PDF straight to a presigned S3 URL; emits upload progress in percent. */
  putPdf(uploadUrl: string, file: Blob): Observable<number> {
    return this.http
      .put(uploadUrl, file, {
        headers: new HttpHeaders({ 'Content-Type': PDF_CONTENT_TYPE }),
        reportProgress: true,
        observe: 'events',
        responseType: 'text',
      })
      .pipe(
        filter(
          (event) =>
            event.type === HttpEventType.UploadProgress || event.type === HttpEventType.Response,
        ),
        map((event) => {
          if (event.type === HttpEventType.Response) return PERCENT;
          const total = event.total ?? file.size;
          return total > 0 ? Math.round((event.loaded / total) * PERCENT) : 0;
        }),
      );
  }
}
