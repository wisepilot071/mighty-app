/** Uploaded photo if there is one, otherwise the bundled default for that profile. */
export function avatarSrc(slug: string, avatar?: string | null): string | null {
  if (avatar) return avatar;
  if (slug === "mighty") return "/avatars/mighty.jpg";
  if (slug === "sagar") return "/avatars/sagar.svg";
  return null;
}
