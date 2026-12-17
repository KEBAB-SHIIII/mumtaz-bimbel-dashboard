/** Ekstrak nama file dari header Content-Disposition, dengan nilai cadangan bila absen. */
export function fileNameFromDisposition(disposition: unknown, fallback: string): string {
  const match = /filename="([^"]+)"/.exec(String(disposition ?? ''));
  return match?.[1] ?? fallback;
}

/** Simpan blob sebagai file lewat tautan sementara (unduhan dipicu tombol, bukan navigasi). */
export function saveBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
