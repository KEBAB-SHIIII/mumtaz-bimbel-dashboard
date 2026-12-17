DROP TABLE IF EXISTS "billing_payments";--> statement-breakpoint
CREATE TABLE "session_payments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"lesson_session_id" uuid NOT NULL,
	"paid_amount" numeric(12, 2) NOT NULL,
	"paid_on" date NOT NULL,
	"recorded_by" uuid NOT NULL,
	"recorded_at" timestamp with time zone DEFAULT now() NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" uuid,
	CONSTRAINT "session_payments_paid_amount_check" CHECK ("session_payments"."paid_amount" >= 0),
	CONSTRAINT "session_payments_cancel_pair_check" CHECK (("session_payments"."cancelled_at" IS NULL) = ("session_payments"."cancelled_by" IS NULL))
);
--> statement-breakpoint
ALTER TABLE "session_payments" ADD CONSTRAINT "session_payments_lesson_session_id_lesson_sessions_id_fk" FOREIGN KEY ("lesson_session_id") REFERENCES "public"."lesson_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session_payments" ADD CONSTRAINT "session_payments_recorded_by_users_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session_payments" ADD CONSTRAINT "session_payments_cancelled_by_users_id_fk" FOREIGN KEY ("cancelled_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "session_payments_active_key" ON "session_payments" USING btree ("lesson_session_id") WHERE "session_payments"."cancelled_at" IS NULL;--> statement-breakpoint
CREATE INDEX "session_payments_session_idx" ON "session_payments" USING btree ("lesson_session_id");
