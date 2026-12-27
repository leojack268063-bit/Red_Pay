import type { createClient } from "@/lib/supabase/client";

type BrowserSupabaseClient = NonNullable<ReturnType<typeof createClient>>;

export async function uploadWithProgress(
  client: BrowserSupabaseClient,
  bucket: string,
  path: string,
  file: File,
  onProgress: (percentage: number) => void,
) {
  const { data: signedUpload, error: signedUploadError } = await client.storage
    .from(bucket)
    .createSignedUploadUrl(path);

  if (signedUploadError) throw signedUploadError;
  const { data: sessionData, error: sessionError } = await client.auth.getSession();
  if (sessionError) throw sessionError;
  const apiKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!apiKey) throw new Error("Supabase publishable key is not configured.");

  return new Promise<void>((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("PUT", signedUpload.signedUrl);
    request.setRequestHeader("apikey", apiKey);
    if (sessionData.session?.access_token) {
      request.setRequestHeader("Authorization", `Bearer ${sessionData.session.access_token}`);
    }
    request.setRequestHeader("content-type", file.type || "application/octet-stream");
    request.setRequestHeader("cache-control", "max-age=3600");
    request.setRequestHeader("x-upsert", "false");

    request.upload.addEventListener("progress", (event) => {
      const total = event.lengthComputable ? event.total : file.size;
      if (total > 0) onProgress(Math.min(99, Math.round((event.loaded / total) * 100)));
    });

    request.addEventListener("load", () => {
      if (request.status >= 200 && request.status < 300) {
        onProgress(100);
        resolve();
        return;
      }

      reject(new Error(`Storage upload failed (${request.status}): ${request.responseText || request.statusText}`));
    });

    request.addEventListener("error", () => reject(new Error("Storage upload failed because of a network error.")));
    request.addEventListener("abort", () => reject(new Error("Storage upload was cancelled.")));
    request.send(file);
  });
}
