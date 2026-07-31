import { supabase } from "@/integrations/supabase/client";

/**
 * Uploads an image to the shared "avatars" bucket under the current user's folder
 * and returns a long-lived signed URL. Used for profile, group and organization art.
 */
export async function uploadImage(file: File, folder: string): Promise<string> {
  const { data: u } = await supabase.auth.getUser();
  if (!u.user) throw new Error("Not signed in");
  const ext = file.name.split(".").pop()?.toLowerCase() || "jpg";
  const path = `${u.user.id}/${folder}/${crypto.randomUUID()}.${ext}`;
  const { error } = await supabase.storage.from("avatars").upload(path, file, { upsert: true });
  if (error) throw error;
  const { data: signed } = await supabase.storage
    .from("avatars")
    .createSignedUrl(path, 60 * 60 * 24 * 365);
  if (!signed?.signedUrl) throw new Error("Could not create image link");
  return signed.signedUrl;
}
