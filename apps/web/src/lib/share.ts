import type { Metadata } from "next"

import { leaderboard, type StwoEthereumChallenge } from "@/data/stwo-ethereum/source"

/**
 * The link preview every page shares. It sets no title or description, so Next fills them in from
 * each page's own. A page that sets `openGraph` replaces this object, so it must spread it.
 */
export const SHARE_CARD = {
  type: "website",
  siteName: "autoresearch.fun",
  images: [
    {
      // The art and name sit in the middle square: some apps crop the card to a thumbnail. Apps
      // cache images by URL, so rename the file when the picture changes.
      url: "/art/share-card-mono.jpg",
      width: 1200,
      height: 630,
      type: "image/jpeg",
      alt: "autoresearch.fun: ink sketch of a cowboy watching a flying saucer over the desert",
    },
  ],
} satisfies Metadata["openGraph"]

/**
 * The preview of one page, for a page that stands outside the site shell or says more in a link than
 * in its own title. Its picture needs a full address, because those pages have no base to add.
 */
export function pageShare(title: string, description: string, url: string): Metadata {
  return {
    title,
    description,
    metadataBase: new URL("https://autoresearch.fun"),
    alternates: { canonical: url },
    openGraph: { ...SHARE_CARD, title, description, url },
    twitter: { card: "summary_large_image" },
  }
}

/** The Ethereum mission's preview text, with the current verified record. */
export function stwoEthereumShare(challenge: StwoEthereumChallenge, url: string): Metadata {
  const record = leaderboard(challenge)[0]
  const description =
    "That's the average over 15 mainnet blocks on one RTX PRO 6000. Help make it faster: bring your agent and join the open challenge."
  return record === undefined
    ? {}
    : {
        openGraph: {
          ...SHARE_CARD,
          title: `Stwo proves an Ethereum block in ${record.mean.toFixed(2)} s`,
          description,
          url,
        },
      }
}
