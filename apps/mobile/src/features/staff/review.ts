import type { ApiOutputs, api } from "@/lib/api";

type QueueOutput = ApiOutputs["moderation"]["queue"];
export type Queue = keyof ApiOutputs["moderation"]["counts"];
type Publication = "pending" | "published" | "hidden";
type Verdict = "approve" | "reject" | "remove";

type ReviewCardFields = {
  id: string;
  createdAt: string;
  municipalityName: string;
  title: string;
  snippet?: string | null;
  photos?: string[];
};

export type ReviewItem = ReviewCardFields &
  (
    | { queue: Exclude<Queue, "consultations" | "traffic"> }
    | {
        queue: "consultations";
        publication: Publication;
        slug: string;
        awaitingAnswer: boolean;
      }
    | { queue: "traffic"; publication: Publication }
  );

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
  const common = ({
    id,
    createdAt,
    municipalityName,
  }:
    | ReviewCardFields
    | Pick<ReviewCardFields, "id" | "createdAt" | "municipalityName">) => ({
    id,
    createdAt,
    municipalityName,
  });
  return [
    ...data.places.map(
      (item): ReviewItem => ({
        ...common(item),
        queue: "places",
        title: item.name,
        snippet: item.description ?? item.address,
      }),
    ),
    ...data.reports.map(
      (item): ReviewItem => ({
        ...common(item),
        queue: "reports",
        title: item.placeName,
        snippet: item.details,
      }),
    ),
    ...data.photos.map(
      (item): ReviewItem => ({
        ...common(item),
        queue: "photos",
        title: item.placeName,
        photos: [item.url],
      }),
    ),
    ...data.claims.map(
      (item): ReviewItem => ({
        ...common(item),
        queue: "claims",
        title: item.placeName,
        snippet: item.evidence,
        photos: item.placeImage ? [item.placeImage] : [],
      }),
    ),
    ...data.traffic.map(
      (item): ReviewItem => ({
        ...common(item),
        queue: "traffic",
        title: item.categoryName,
        snippet: item.description,
        publication: item.descriptionModerationStatus,
      }),
    ),
    ...data.contentReports.map(
      (item): ReviewItem => ({
        ...common(item),
        queue: "contentReports",
        title: item.subjectTitle ?? item.subject.ref,
        snippet: item.details,
      }),
    ),
    ...data.consultations.map(
      (item): ReviewItem => ({
        ...common(item),
        queue: "consultations",
        title: item.title,
        snippet: item.body,
        photos: item.photos.map((photo) => photo.url),
        slug: item.slug,
        publication: item.publicationStatus,
        awaitingAnswer: item.status === "open" || item.status === "in_review",
      }),
    ),
  ];
}

export function reviewStatus(item: ReviewItem) {
  if (item.queue === "traffic" && item.snippet) {
    const labels = {
      pending: "textPending",
      published: "textPublished",
      hidden: "textHidden",
    } as const;
    return labels[item.publication];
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
      if (verdict === "remove")
        return client.moderation.removeTraffic({
          requestId,
          reportId: id,
          note: note ?? "",
        });
      return client.moderation.decidePublication({
        requestId,
        target: { kind: "traffic", ref: id },
        status: approve ? "published" : "hidden",
        reason: note,
      });
    case "consultations":
      return client.moderation.decidePublication({
        requestId,
        target: { kind: "consultation", ref: id },
        status: approve ? "published" : "hidden",
        reason: note,
      });
  }
}

export function reviewKey(item: ReviewItem) {
  return `${item.queue}:${item.id}`;
}
