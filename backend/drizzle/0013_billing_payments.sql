CREATE TABLE "billing_payments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"student_id" uuid NOT NULL,
	"period" varchar(7) NOT NULL,
	"paid_amount" numeric(12, 2) NOT NULL,
	"paid_on" date NOT NULL,
	"recorded_by" uuid NOT NULL,
	"recorded_at" timestamp with time zone DEFAULT now() NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" uuid,
	CONSTRAINT "billing_payments_period_check" CHECK ("billing_payments"."period" ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
	CONSTRAINT "billing_payments_paid_amount_check" CHECK ("billing_payments"."paid_amount" >= 0),
	CONSTRAINT "billing_payments_cancel_pair_check" CHECK (("billing_payments"."cancelled_at" IS NULL) = ("billing_payments"."cancelled_by" IS NULL))
);
--> statement-breakpoint
ALTER TABLE "billing_payments" ADD CONSTRAINT "billing_payments_student_id_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "billing_payments" ADD CONSTRAINT "billing_payments_recorded_by_users_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "billing_payments" ADD CONSTRAINT "billing_payments_cancelled_by_users_id_fk" FOREIGN KEY ("cancelled_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "billing_payments_active_key" ON "billing_payments" USING btree ("student_id","period") WHERE "billing_payments"."cancelled_at" IS NULL;--> statement-breakpoint
CREATE INDEX "billing_payments_period_idx" ON "billing_payments" USING btree ("period");