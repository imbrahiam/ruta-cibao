"use client";

import {
  type EcoRoute,
  MAX_PHOTO_BYTES,
  photoContentType,
} from "@ruta/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ImagePlus, Signpost } from "lucide-react";
import { useId, useState } from "react";
import { useTranslations } from "use-intl";
import { errorMessageKey } from "@/components/admin/error-panel";
import { FormField } from "@/components/admin/form-field";
import { useOutcome } from "@/components/admin/outcome";
import {
  AdminEmpty,
  AdminPageHeader,
  InboxList,
} from "@/components/admin/page-frame";
import { QueryState } from "@/components/admin/query-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { api, orpc } from "@/lib/web/api";

/** Reserve, upload the bytes, then attach: the same three steps the app takes. */
async function replaceRouteImage(input: {
  route: EcoRoute;
  file: File;
  contentType: "image/jpeg" | "image/png" | "image/webp";
  credit: { author: string; license: string; sourceUrl: string } | null;
}) {
  const reservation = await api.routes.photoUpload({
    requestId: crypto.randomUUID(),
    routeId: input.route.id,
    contentType: input.contentType,
    sizeBytes: input.file.size,
  });
  if (reservation.status === "upload") {
    const response = await fetch(reservation.uploadUrl, {
      method: "PUT",
      headers: { "Content-Type": input.contentType },
      body: input.file,
    });
    if (!response.ok) throw new Error("upload_failed");
  }
  return api.routes.setPhoto({
    requestId: crypto.randomUUID(),
    routeId: input.route.id,
    storageKey: reservation.storageKey,
    ...(input.credit
      ? { imageAttribution: { source: "commons" as const, ...input.credit } }
      : {}),
  });
}

function RouteImageForm({ route }: { route: EcoRoute }) {
  const t = useTranslations("admin");
  const r = useTranslations("admin.routeImage");
  const announce = useOutcome();
  const queryClient = useQueryClient();
  const id = useId();
  const [file, setFile] = useState<File | null>(null);
  const [author, setAuthor] = useState("");
  const [license, setLicense] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [problem, setProblem] = useState<string | null>(null);

  const save = useMutation({
    mutationFn: replaceRouteImage,
    onSuccess: () => {
      announce(r("saved"));
      setFile(null);
      void queryClient.invalidateQueries({ queryKey: orpc.routes.key() });
    },
    onError: (error) => {
      const key = errorMessageKey(error);
      announce(`${r("failed")}. ${t(key)}`, "error");
    },
  });

  function submit() {
    const contentType = photoContentType.safeParse(file?.type);
    if (!file || !contentType.success || file.size > MAX_PHOTO_BYTES) {
      setProblem(r("unsupported"));
      return;
    }
    const filled = [author, license, sourceUrl].filter((v) => v.trim());
    if (filled.length !== 0 && filled.length !== 3) {
      setProblem(r("creditIncomplete"));
      return;
    }
    setProblem(null);
    save.mutate({
      route,
      file,
      contentType: contentType.data,
      credit:
        filled.length === 3
          ? {
              author: author.trim(),
              license: license.trim(),
              sourceUrl: sourceUrl.trim(),
            }
          : null,
    });
  }

  return (
    <form
      className="grid gap-3 md:grid-cols-2"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <FormField label={r("file")} htmlFor={`${id}-file`} error={problem}>
        <Input
          id={`${id}-file`}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          aria-invalid={!!problem}
          aria-describedby={problem ? `${id}-file-error` : undefined}
          onChange={(event) => setFile(event.target.files?.[0] ?? null)}
        />
      </FormField>
      <FormField label={r("author")} htmlFor={`${id}-author`} optional>
        <Input
          id={`${id}-author`}
          value={author}
          maxLength={200}
          onChange={(event) => setAuthor(event.target.value)}
        />
      </FormField>
      <FormField label={r("license")} htmlFor={`${id}-license`} optional>
        <Input
          id={`${id}-license`}
          value={license}
          maxLength={100}
          onChange={(event) => setLicense(event.target.value)}
        />
      </FormField>
      <FormField
        label={r("sourceUrl")}
        htmlFor={`${id}-source`}
        hint={r("creditHint")}
        optional
      >
        <Input
          id={`${id}-source`}
          type="url"
          inputMode="url"
          value={sourceUrl}
          onChange={(event) => setSourceUrl(event.target.value)}
        />
      </FormField>
      <div className="md:col-span-2">
        <Button type="submit" disabled={save.isPending || !file}>
          <ImagePlus aria-hidden />
          {r("save")}
        </Button>
      </div>
    </form>
  );
}

function RouteImageCard({ route }: { route: EcoRoute }) {
  const r = useTranslations("admin.routeImage");
  return (
    <li className="flex flex-col gap-3 rounded-xl border p-4">
      <div className="flex items-center gap-3">
        {route.imageUrl ? (
          // biome-ignore lint/performance/noImgElement: signed storage URL, sized by CSS
          <img
            src={route.imageUrl}
            alt=""
            className="h-16 w-24 rounded-lg object-cover"
          />
        ) : (
          <div className="flex h-16 w-24 items-center justify-center rounded-lg bg-muted text-muted-foreground">
            <Signpost aria-hidden />
          </div>
        )}
        <div className="min-w-0">
          <p className="truncate font-medium">{route.name}</p>
          <p className="text-sm text-muted-foreground">
            {route.municipalityName}
            {route.imageUrl ? "" : ` - ${r("none")}`}
          </p>
        </div>
      </div>
      <RouteImageForm route={route} />
    </li>
  );
}

function RouteImageSkeleton() {
  return (
    <ul className="flex flex-col gap-3">
      {Array.from({ length: 3 }, (_, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: static placeholders
        <li key={index}>
          <Skeleton className="h-40 w-full rounded-xl" />
        </li>
      ))}
    </ul>
  );
}

/** Routes in the staff's scope, pending or published, each with its cover image. */
export function RouteImageManager() {
  const t = useTranslations("admin");
  const r = useTranslations("admin.routeImage");
  const list = useQuery(
    orpc.routes.browse.queryOptions({
      input: { scope: "managed", limit: 100, offset: 0 },
    }),
  );
  return (
    <div className="flex flex-col gap-5">
      <AdminPageHeader title={t("routeImages")} />
      <QueryState query={list} skeleton={<RouteImageSkeleton />}>
        {(data) =>
          data.items.length === 0 ? (
            <AdminEmpty icon={Signpost} title={r("empty")} />
          ) : (
            <InboxList label={t("routeImages")} className="gap-3 border-0 p-0">
              {data.items.map((route) => (
                <RouteImageCard key={route.id} route={route} />
              ))}
            </InboxList>
          )
        }
      </QueryState>
    </div>
  );
}
