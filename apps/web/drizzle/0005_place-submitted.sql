ALTER TABLE "places" ADD COLUMN "submitted" boolean DEFAULT false NOT NULL;--> statement-breakpoint
-- Backfill: a place with an author, or one whose submission is in the audit
-- trail (its author has since deleted their account), was submitted by a person.
UPDATE "places" SET "submitted" = true
WHERE "created_by_user_id" IS NOT NULL
   OR "id"::text IN (SELECT "subject_id" FROM "audit_events" WHERE "action" = 'place.submitted' AND "subject_type" = 'place');
