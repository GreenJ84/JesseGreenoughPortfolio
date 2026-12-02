// GitHub's /raw/ links redirect to its raw-content host. Give the image
// optimizer the final URL so a cold request does not depend on that redirect.
export function projectImageUrl(image: string): string {
  try {
    const url = new URL(image);
    if (url.protocol !== 'https:' || url.hostname !== 'github.com' || url.username || url.password) return image;
    const match = url.pathname.match(/^\/([^/]+)\/([^/]+)\/raw\/(.+)$/);
    if (!match) return image;
    return `https://raw.githubusercontent.com/${match[1]}/${match[2]}/${match[3]}${url.search}`;
  } catch {
    return image;
  }
}
