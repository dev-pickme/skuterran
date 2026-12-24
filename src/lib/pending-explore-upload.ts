let pendingFeedFiles: File[] = [];

export function setPendingFeedFiles(files: File[]) {
  pendingFeedFiles = files.slice(0, 10);
}

export function consumePendingFeedFiles(): File[] {
  const files = pendingFeedFiles;
  pendingFeedFiles = [];
  return files;
}
