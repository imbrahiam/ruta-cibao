"use client";

import { Download } from "lucide-react";
import { useEffect, useState } from "react";
import { buttonStyles } from "@/components/site/button";
import { cx } from "@/lib/web/cx";
import { StoreLogo } from "./store-logo";

type Platform = "ios" | "android" | "other";

function detect(): Platform {
  const agent = navigator.userAgent;
  if (/iPhone|iPad|iPod/i.test(agent)) return "ios";
  if (/Android/i.test(agent)) return "android";
  return "other";
}

export function StoreButtons({
  iosUrl,
  androidUrl,
  labels,
}: {
  iosUrl: string | null;
  androidUrl: string | null;
  labels: {
    ios: string;
    android: string;
    iosSoon: string;
    androidSoon: string;
    androidDirect: string;
    androidDirectNote: string;
  };
}) {
  const [platform, setPlatform] = useState<Platform>("other");
  useEffect(() => setPlatform(detect()), []);

  // An installer served from our own release page is not a store listing, and must not look
  // like one.
  const direct = Boolean(androidUrl && /\.apk(\?|$)/i.test(androidUrl));
  const items = [
    { key: "ios", url: iosUrl, label: labels.ios, soon: labels.iosSoon },
    {
      key: "android",
      url: androidUrl,
      label: direct ? labels.androidDirect : labels.android,
      soon: labels.androidSoon,
    },
  ] as const;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-col gap-x-6 gap-y-1 sm:flex-row sm:flex-wrap">
        {items.map(({ key, url, label, soon }) =>
          url ? (
            <a
              key={key}
              href={url}
              rel="noopener"
              className={cx(
                buttonStyles({ variant: "accent", size: "lg" }),
                platform === key && "order-first",
              )}
            >
              {key === "android" && direct ? (
                <Download aria-hidden="true" />
              ) : (
                <StoreLogo platform={key} />
              )}
              {label}
            </a>
          ) : (
            // Not out yet: said in plain words, with nothing that looks pressable.
            <span
              key={key}
              className={cx(
                "inline-flex h-12 items-center gap-2 text-[16px] text-ink-2 [&_svg]:size-[18px] [&_svg]:shrink-0",
                platform === key && "order-first",
              )}
            >
              <StoreLogo platform={key} />
              {soon}
            </span>
          ),
        )}
      </div>
      {direct ? (
        <p className="t-small text-ink-2">{labels.androidDirectNote}</p>
      ) : null}
    </div>
  );
}
