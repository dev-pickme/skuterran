import { createClient } from "@/lib/supabase/client";

/** Upload processed JPEGs before creating a parking record; never silently omit a photo. */
export async function uploadParkingPhotos(userId: string, photos: Blob[]) {
  if (!userId || photos.length < 1 || photos.length > 3) throw new Error("Choose between 1 and 3 parking photos.");
  if (photos.some(photo => (photo.type && photo.type !== "image/jpeg") || photo.size === 0 || photo.size > 10 * 1024 * 1024)) {
    throw new Error("Parking photos must be valid JPEG files under 10 MB.");
  }
  const bucket = createClient().storage.from("parking-photos");
  const paths: string[] = [], urls: string[] = [];
  try {
    for (const rawPhoto of photos) {
      const photo = rawPhoto.type === "image/jpeg" ? rawPhoto : new Blob([rawPhoto], { type: "image/jpeg" });
      const path = `${userId}/spark-${crypto.randomUUID()}.jpg`;
      const { error } = await bucket.upload(path, photo, { contentType: "image/jpeg", upsert: false });
      if (error) throw new Error(`Parking photo upload failed: ${error.message}`);
      paths.push(path);
      urls.push(bucket.getPublicUrl(path).data.publicUrl);
    }
    return { paths, urls };
  } catch (error) {
    if (paths.length) await bucket.remove(paths).catch(() => {});
    throw error;
  }
}
