import { MEDIA_BUCKET, supabase } from './supabase';

export async function uploadMediaFile(
  file: File,
  folder: 'avatars' | 'posts',
  userId: string,
  options?: { allowVideo?: boolean; allowAudio?: boolean }
): Promise<{ url: string | null; error: string | null }> {
  const isImage = file.type.startsWith('image/');
  const isVideo = Boolean(options?.allowVideo && file.type.startsWith('video/'));
  const isAudio = Boolean(options?.allowAudio && file.type.startsWith('audio/'));

  if (!isImage && !isVideo && !isAudio) {
    return {
      url: null,
      error:
        options?.allowVideo || options?.allowAudio
          ? 'Solo se permiten imágenes, GIF, videos cortos o notas de voz.'
          : 'Solo se permiten archivos de imagen o GIF (JPG, PNG, WEBP, GIF).',
    };
  }

  const maxSize = isVideo ? 18 * 1024 * 1024 : isAudio ? 8 * 1024 * 1024 : 6 * 1024 * 1024;
  if (file.size > maxSize) {
    return {
      url: null,
      error: isVideo
        ? 'El video supera el límite de 18 MB.'
        : isAudio
          ? 'La nota de voz supera el límite de 8 MB.'
          : 'El archivo supera el límite de 6 MB.',
    };
  }

  const fallbackExt = isVideo ? 'mp4' : isAudio ? 'webm' : 'jpg';
  const ext = file.name.split('.').pop()?.toLowerCase() || fallbackExt;
  const allowedExts = isVideo
    ? ['mp4', 'webm', 'mov', 'm4v']
    : isAudio
      ? ['webm', 'ogg', 'mp3', 'm4a', 'wav', 'mp4']
      : ['jpg', 'jpeg', 'png', 'webp', 'gif'];
  const safeExt = allowedExts.includes(ext) ? ext : fallbackExt;
  const filePath = `${folder}/${userId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${safeExt}`;

  const { error: uploadError } = await supabase.storage
    .from(MEDIA_BUCKET)
    .upload(filePath, file, { cacheControl: '3600', upsert: false });

  if (uploadError) {
    return { url: null, error: uploadError.message };
  }

  const { data } = supabase.storage.from(MEDIA_BUCKET).getPublicUrl(filePath);
  return { url: data.publicUrl, error: null };
}
