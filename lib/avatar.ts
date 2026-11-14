/** The student's uploaded photo, or null (the Avatar component then shows their initial). */
export function avatarSrc(_slug: string, avatar?: string | null): string | null {
  return avatar ?? null;
}
