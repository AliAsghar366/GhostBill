import Image from "next/image";
import { cx } from "@/lib/cx";

export type PhotoName = "card-laptop" | "statement-review" | "phone-payment" | "analytics-laptop" | "signing-papers" | "savings-growth";

/** Decorative stock photo (Unsplash License, see public/images/CREDITS.md). */
export function Photo({ name, className, priority, sizes = "(min-width: 1024px) 50vw, 100vw", children }: { name: PhotoName; className?: string; priority?: boolean; sizes?: string; children?: React.ReactNode }) {
  return (
    <div className={cx("relative overflow-hidden rounded-xl border border-line bg-surface", className)}>
      <Image src={`/images/${name}.jpg`} alt="" fill sizes={sizes} priority={priority} className="object-cover" />
      <div className="absolute inset-0 bg-gradient-to-t from-[#0b1020] via-[#0b1020]/55 to-[#0b1020]/10" aria-hidden />
      {children && <div className="relative z-10 flex h-full flex-col justify-end p-5 sm:p-6">{children}</div>}
    </div>
  );
}

export function Logo({ size = 24 }: { size?: number }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src="/logo.svg" alt="" width={size} height={size} className="rounded-md" />;
}
