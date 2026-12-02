/** What other modules may know about a file they have just verified: never the raw entity. */
export interface OwnedFileInfo {
  readonly fileName: string;
  readonly fileType: string; // content type, e.g. application/pdf
}