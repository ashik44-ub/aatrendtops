import Link from "next/link";

export interface SocialLinks {
  facebook?: string;
  instagram?: string;
  youtube?: string;
}

/**
 * Small social-media logo row (Facebook / Instagram / YouTube). The links
 * come from Admin → Footer; a platform with no link saved is not shown.
 * Used in the footer (above the copyright) and on the product page
 * (below the Delivery line). Renders nothing when no link is set.
 */
export default function SocialIcons({ links, center }: { links?: SocialLinks; center?: boolean }) {
  const items = [
    {
      key: "facebook",
      href: links?.facebook?.trim() || "",
      label: "Facebook",
      icon: (
        <path
          fill="currentColor"
          d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"
        />
      ),
    },
    {
      key: "instagram",
      href: links?.instagram?.trim() || "",
      label: "Instagram",
      icon: (
        <>
          <rect x="2.5" y="2.5" width="19" height="19" rx="5.5" fill="none" stroke="currentColor" strokeWidth="2" />
          <circle cx="12" cy="12" r="4.5" fill="none" stroke="currentColor" strokeWidth="2" />
          <circle cx="17.3" cy="6.7" r="1.3" fill="currentColor" stroke="none" />
        </>
      ),
    },
    {
      key: "youtube",
      href: links?.youtube?.trim() || "",
      label: "YouTube",
      icon: (
        <path
          fill="currentColor"
          d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"
        />
      ),
    },
  ].filter((i) => i.href);

  if (items.length === 0) return null;

  return (
    <div className={`flex items-center gap-2.5 ${center ? "justify-center" : ""}`}>
      {items.map((i) => (
        <Link
          key={i.key}
          href={i.href}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={i.label}
          title={i.label}
          className="flex h-9 w-9 items-center justify-center rounded-full border border-zinc-700 bg-zinc-800 text-zinc-300 transition hover:border-orange-500 hover:bg-orange-600 hover:text-white"
        >
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
            {i.icon}
          </svg>
        </Link>
      ))}
    </div>
  );
}
