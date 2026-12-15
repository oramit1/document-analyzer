export const PDF_CONTENT_TYPE = 'application/pdf';

export function fileS3Key(fileId: string): string {
  return `files/${fileId}.pdf`;
}
