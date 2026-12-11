import type { ApiOutputs, api } from "@/lib/api";

type QueueOutput = ApiOutputs["moderation"]["queue"];
export type Queue = keyof ApiOutputs["moderation"]["counts"];
type Publication = "pending" | "published" | "hidden";
type Verdict = "approve" | "reject" | "remove";

type ReviewSource = {
  id: string;
  createdAt: string;
  municipalityName: string;
};

type ReviewDetails = {
  title: string;
  snippet?: string | null;
  photos?: string[];
  /** Who asked: the name and photo the row leads with. */
  requester?: string | null;
  requesterImage?: string | null;
  /** The category's colour, for the tile of a request without a face. */
  tone?: string;
} & (
  | { queue: Exclude<Queue, "consultations" | "traffic"> }
  | {
      queue: "consultations";
      publication: Publication;
      slug: string;
      awaitingAnswer: boolean;
    }
  | { queue: "traffic"; publication: Publication }
);

export type ReviewItem = ReviewSource & ReviewDetails;

export const MIN_NOTE_LENGTH = 10;
export const QUEUE_LIMIT = 20;

export const queues = {
  places: {
    label: "place",
    approve: "publish",
    reject: "reject",
    requiresNote: ["reject"],
  },
  reports: {
    label: "placeReport",
    approve: "resolve",
    reject: "dismiss",
    requiresNote: [],
  },
  photos: {
    label: "photo",
    approve: "publish",
    reject: "reject",
    requiresNote: [],
  },
  claims: {
    label: "claim",
    approve: "approve",
    reject: "reject",
    requiresNote: ["reject"],
  },
  traffic: {
    label: "traffic",
    approve: "publish",
    reject: "hide",
    requiresNote: ["reject", "remove"],
  },
  contentReports: {
    label: "contentReport",
    approve: "remove",
    reject: "dismiss",
    requiresNote: ["approve", "reject"],
  },
  consultations: {
    label: "consultation",
    approve: "publish",
    reject: "hide",
    requiresNote: ["reject"],
  },
} as const satisfies Record<
  Queue,
  {
    label: string;
    approve: string;
    reject: string;
    requiresNote: readonly Verdict[];
  }
>;

export const queueOrder = Object.keys(queues) as Queue[];

type ActionLabel =
  | "publish"
  | "reject"
  | "resolve"
  | "dismiss"
  | "approve"
  | "hide"
  | "remove"
  | "removeTraffic"
  | "publishText"
  | "hideText"
  | "hideCase";

/** The toast names the button pressed: one `gestion.done.*` key per label. */
export const doneKeys = {
  publish: "done.publish",
  reject: "done.reject",
  approve: "done.approve",
  resolve: "done.resolve",
  dismiss: "done.dismiss",
  hide: "done.hide",
  remove: "done.remove",
  removeTraffic: "done.removeTraffic",
  publishText: "done.publishText",
  hideText: "done.hideText",
  hideCase: "done.hideCase",
} as const satisfies Record<ActionLabel, `done.${ActionLabel}`>;

export type Decision = {
  verdict: Verdict;
  label: ActionLabel;
  primary: boolean;
  needsNote: boolean;
};

type ReviewAction =
  | Decision
  | { slug: string; label: "respond"; primary: true };

export function sortNewest(items: ReviewItem[]): ReviewItem[] {
  return items.sort(
    (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt),
  );
}

export function reviewItems(data: QueueOutput): ReviewItem[] {
  function cards<T extends ReviewSource>(
    items: readonly T[],
    details: (item: T) => ReviewDetails,
  ): ReviewItem[] {
    return items.map((item) => ({
      id: item.id,
      createdAt: item.createdAt,
      municipalityName: item.municipalityName,
      ...details(item),
    }));
  }

  return [
    ...cards(data.places, (item) => ({
      queue: "places",
      title: item.name,
      snippet: item.description ?? item.address,
      requester: item.submittedBy,
      tone: item.categoryColor,
    })),
    ...cards(data.reports, (item) => ({
      queue: "reports",
      title: item.placeName,
      snippet: item.details,
      requester: item.reportedBy,
      requesterImage: item.reportedByImage,
    })),
    ...cards(data.photos, (item) => ({
      queue: "photos",
      title: item.placeName,
      photos: [item.url],
      requester: item.uploadedBy,
    })),
    ...cards(data.claims, (item) => ({
      queue: "claims",
      title: item.placeName,
      snippet: item.evidence,
      photos: item.placeImage ? [item.placeImage] : [],
      requester: item.claimedBy,
      requesterImage: item.claimedByImage,
    })),
    ...cards(data.traffic, (item) => ({
      queue: "traffic",
      title: item.categoryName,
      snippet: item.description,
      publication: item.descriptionModerationStatus,
      requester: item.reportedBy,
      requesterImage: item.reportedByImage,
      tone: item.categoryColor,
    })),
    ...cards(data.contentReports, (item) => ({
      queue: "contentReports",
      title: item.subjectTitle ?? item.subject.ref,
      snippet: item.details,
      requester: item.reportedBy,
    })),
    ...cards(data.consultations, (item) => ({
      queue: "consultations",
      title: item.title,
      snippet: item.body,
      photos: item.photos.map((photo) => photo.url),
      slug: item.slug,
      publication: item.publicationStatus,
      awaitingAnswer: item.status === "open" || item.status === "in_review",
      requester: item.openedBy,
      tone: item.categoryColor,
    })),
  ];
}

/** The first `max` letters of a request's text, cut on a word, for a one-line meta. */
/**
 * A card's second line: who asked and what they wrote, quoted; only the name
 * when nothing was written (a photo), so the line never reads «»; without a
 * requester the excerpt or the town.
 */
export function requestLine(
  item: Pick<ReviewItem, "requester" | "snippet" | "municipalityName">,
): { name: string; text: string } | string {
  const text = preview(item.snippet);
  if (item.requester && text) return { name: item.requester, text };
  return item.requester || text || item.municipalityName;
}

export function preview(text: string | null | undefined, max = 60): string {
  const flat = (text ?? "").replace(/\s+/g, " ").trim();
  if (flat.length <= max) return flat;
  const cut = flat.slice(0, max);
  const space = cut.lastIndexOf(" ");
  return `${(space > max / 2 ? cut.slice(0, space) : cut).trimEnd()}…`;
}

export function reviewStatus(item: ReviewItem) {
  if (item.queue === "traffic" && item.snippet) {
    return (
      {
        pending: "textPending",
        published: "textPublished",
        hidden: "textHidden",
      } as const
    )[item.publication];
  }
  if (item.queue === "consultations") {
    if (item.publication === "pending") return "casePending";
    if (item.publication === "published") return "casePublished";
  }
  return null;
}

export function reviewActions(item: ReviewItem): ReviewAction[] {
  const { approve, reject, requiresNote } = queues[item.queue];
  const decide = (
    verdict: Verdict,
    label: Decision["label"],
    primary: boolean,
  ): Decision => ({
    verdict,
    label,
    primary,
    needsNote: requiresNote.some((required) => required === verdict),
  });
  if (item.queue === "traffic") {
    const textActions =
      item.snippet && item.publication === "pending"
        ? [
            decide("reject", "hideText", false),
            decide("approve", "publishText", false),
          ]
        : [];
    return [...textActions, decide("remove", "removeTraffic", true)];
  }
  if (item.queue === "consultations" && item.publication !== "pending") {
    return [
      decide("reject", "hideCase", false),
      { slug: item.slug, label: "respond", primary: true },
    ];
  }
  return [decide("reject", reject, false), decide("approve", approve, true)];
}

export function afterDecision(
  item: ReviewItem,
  verdict: Verdict,
): ReviewItem | null {
  if (item.queue === "traffic" && verdict !== "remove") {
    return {
      ...item,
      publication: verdict === "approve" ? "published" : "hidden",
    };
  }
  if (
    item.queue === "consultations" &&
    verdict === "approve" &&
    item.awaitingAnswer
  ) {
    return { ...item, publication: "published" };
  }
  return null;
}

export function sendDecision(
  client: typeof api,
  { queue, id }: ReviewItem,
  { verdict }: Decision,
  requestId: string,
  note?: string,
) {
  const approve = verdict === "approve";
  switch (queue) {
    case "places":
      return client.moderation.decidePlace({
        requestId,
        placeId: id,
        decision: approve ? "publish" : "reject",
        note,
      });
    case "reports":
      return client.moderation.decideReport({
        requestId,
        reportId: id,
        decision: approve ? "resolved" : "dismissed",
        note,
      });
    case "photos":
      return client.moderation.decidePhoto({
        requestId,
        photoId: id,
        decision: approve ? "publish" : "reject",
      });
    case "claims":
      return client.moderation.decideClaim({
        requestId,
        claimId: id,
        decision: approve ? "approve" : "reject",
        note,
      });
    case "contentReports":
      return client.moderation.decideContentReport({
        requestId,
        reportId: id,
        decision: approve ? "actioned" : "dismissed",
        reason: note ?? "",
      });
    case "traffic":
    case "consultations":
      if (queue === "traffic" && verdict === "remove") {
        return client.moderation.removeTraffic({
          requestId,
          reportId: id,
          note: note ?? "",
        });
      }
      return client.moderation.decidePublication({
        requestId,
        target: {
          kind: queue === "traffic" ? "traffic" : "consultation",
          ref: id,
        },
        status: approve ? "published" : "hidden",
        reason: note,
      });
  }
}

export function reviewKey(item: ReviewItem) {
  return `${item.queue}:${item.id}`;
}
