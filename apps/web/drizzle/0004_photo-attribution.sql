ALTER TABLE "photo_uploads" ALTER COLUMN "place_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "photo_uploads" ADD COLUMN "suggestion_id" uuid;--> statement-breakpoint
ALTER TABLE "photo_uploads" ADD COLUMN "route_id" uuid;--> statement-breakpoint
ALTER TABLE "place_photos" ADD COLUMN "attribution" jsonb;--> statement-breakpoint
ALTER TABLE "place_photos" ADD COLUMN "is_suggestion_photo" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "places" ADD COLUMN "image_attribution" jsonb;--> statement-breakpoint
ALTER TABLE "eco_routes" ADD COLUMN "image_url" text;--> statement-breakpoint
ALTER TABLE "eco_routes" ADD COLUMN "image_attribution" jsonb;--> statement-breakpoint
ALTER TABLE "photo_uploads" ADD CONSTRAINT "photo_uploads_route_id_eco_routes_id_fk" FOREIGN KEY ("route_id") REFERENCES "public"."eco_routes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "photo_uploads" ADD CONSTRAINT "photo_uploads_target_check" CHECK (num_nonnulls("photo_uploads"."place_id", "photo_uploads"."suggestion_id", "photo_uploads"."route_id") = 1);
--> statement-breakpoint
-- Backfill: the four Commons photographs (CC BY-SA 4.0, Albertduraan). Seeded
-- copies are matched by file name; production copies by the Commons page id in
-- their object key (`places/commons/<pageid>/<hash>.webp`).
UPDATE "places" SET "image_attribution" = jsonb_build_object('source', 'commons', 'author', 'Albertduraan', 'license', 'CC BY-SA 4.0', 'sourceUrl', v.url)
FROM (VALUES
  ('/places/presa-moncion.webp', 'https://commons.wikimedia.org/wiki/File:Presa_de_Monci%C3%B3n.jpg'),
  ('/places/parque-moncion.webp', 'https://commons.wikimedia.org/wiki/File:Parque_moncion.jpg'),
  ('/places/iglesia-moncion.webp', 'https://commons.wikimedia.org/wiki/File:Iglesia_moncion_san_antonio.jpg'),
  ('/places/play-moncion.webp', 'https://commons.wikimedia.org/wiki/File:Estadiomoncion.jpg')
) AS v(path, url)
WHERE "places"."image_url" = v.path AND "places"."image_attribution" IS NULL;--> statement-breakpoint
UPDATE "places" SET "image_attribution" = jsonb_build_object('source', 'commons', 'author', 'Albertduraan', 'license', 'CC BY-SA 4.0', 'sourceUrl', 'https://commons.wikimedia.org/?curid=' || substring("image_url" from '^places/commons/([0-9]+)/'))
WHERE "image_url" ~ '^places/commons/[0-9]+/' AND "image_attribution" IS NULL;--> statement-breakpoint
UPDATE "place_photos" SET "attribution" = jsonb_build_object('source', 'commons', 'author', 'Albertduraan', 'license', 'CC BY-SA 4.0', 'sourceUrl', 'https://commons.wikimedia.org/?curid=' || substring("storage_key" from '^places/commons/([0-9]+)/'))
WHERE "storage_key" ~ '^places/commons/[0-9]+/' AND "attribution" IS NULL;
